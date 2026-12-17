/**
 * Kiểm tra các dịch vụ bên thứ ba mà VivuGo phụ thuộc và hạn mức còn lại.
 * Chạy trên server, trong thư mục backend:  node --env-file=.env scripts/check-services.js
 * Chỉ in trạng thái/số dư, không bao giờ in khóa. Không tốn lượt SerpApi (dùng API xem tài khoản).
 */
'use strict';

const env = process.env;
const TIMEOUT = 15_000;
const results = [];
const secrets = new Set();

for (const [name, value] of Object.entries(env)) {
  if (value && /KEY|SECRET|TOKEN|PASSWORD|DATABASE_URL|DIRECT_URL/.test(name)) secrets.add(value);
}

/** Lỗi mạng đôi khi kèm URL chứa khóa: che mọi giá trị bí mật trước khi in. */
function clean(text) {
  let out = String(text).slice(0, 160);
  for (const secret of secrets) out = out.split(secret).join('***');
  return out.replace(/(key|token)=[^&\s]+/gi, '$1=***');
}

async function call(url, init = {}) {
  const res = await fetch(url, { ...init, signal: AbortSignal.timeout(TIMEOUT) });
  const json = await res.json().catch(() => null);
  return { status: res.status, ok: res.ok, json };
}

async function check(name, run) {
  try {
    const { state, note } = await run();
    results.push([state, name, note]);
  } catch (error) {
    results.push(['LỖI', name, clean(error && error.message ? error.message : error)]);
  }
}

async function main() {
  const { PrismaClient } = require('@prisma/client');
  const prisma = new PrismaClient();

  await check('Supabase (CSDL)', async () => {
    const [row] = await prisma.$queryRaw`select pg_database_size(current_database())::bigint as bytes`;
    const mb = Number(row.bytes) / 1024 / 1024;
    return { state: mb < 450 ? 'OK' : 'CHÚ Ý', note: `dùng ${mb.toFixed(0)} MB / 500 MB (gói free)` };
  });

  const registry = await prisma.systemSetting
    .findUnique({ where: { key: 'ai.provider.registry' } })
    .catch(() => null);
  const providers = (registry && registry.value && registry.value.providers) || [];
  const seen = new Set();
  for (const provider of providers) {
    if (!provider.apiKey) continue;
    secrets.add(provider.apiKey);
    const base = provider.baseUrl || (provider.provider === 'DEEPSEEK' ? 'https://api.deepseek.com/v1' : '');
    if (!/deepseek\.com/.test(base) || seen.has(provider.apiKey)) continue;
    seen.add(provider.apiKey);
    await check('DeepSeek (AI)', async () => {
      const { ok, status, json } = await call('https://api.deepseek.com/user/balance', {
        headers: { Authorization: `Bearer ${provider.apiKey}` },
      });
      if (!ok) return { state: 'LỖI', note: `HTTP ${status}` };
      const money = (json.balance_infos || []).map((b) => `${b.total_balance} ${b.currency}`).join(', ');
      return { state: json.is_available ? 'OK' : 'HẾT TIỀN', note: `số dư ${money || 'không rõ'} (trả trước theo lượt dùng)` };
    });
  }
  if (seen.size === 0) results.push(['CHÚ Ý', 'DeepSeek (AI)', 'không thấy khóa DeepSeek trong AI Hub']);

  if (env.SERPAPI_API_KEY) {
    await check('SerpApi (tìm địa điểm ngoài CSDL)', async () => {
      const { ok, status, json } = await call(`https://serpapi.com/account.json?api_key=${env.SERPAPI_API_KEY}`);
      if (!ok) return { state: 'LỖI', note: `HTTP ${status}` };
      const left = json.total_searches_left;
      return {
        state: left > 10 ? 'OK' : 'CHÚ Ý',
        note: `còn ${left} lượt, gói ${json.searches_per_month}/tháng. Hết lượt thì app vẫn hiện dữ liệu trong CSDL`,
      };
    });
  }

  await check('Open-Meteo (thời tiết chính)', async () => {
    const { ok, status } = await call(
      'https://api.open-meteo.com/v1/forecast?latitude=16.05&longitude=108.2&current=temperature_2m'
    );
    return { state: ok ? 'OK' : 'LỖI', note: ok ? 'không cần khóa, 10.000 lượt/ngày' : `HTTP ${status}` };
  });

  if (env.WEATHER_API_KEY) {
    await check('WeatherAPI (thời tiết dự phòng)', async () => {
      const { ok, status, json } = await call(
        `https://api.weatherapi.com/v1/current.json?key=${env.WEATHER_API_KEY}&q=Da Nang`
      );
      return { state: ok ? 'OK' : 'LỖI', note: ok ? 'khóa dùng được' : `HTTP ${status} ${clean(json?.error?.message || '')}` };
    });
  }

  if (env.CLOUDINARY_CLOUD_NAME && env.CLOUDINARY_API_KEY && env.CLOUDINARY_API_SECRET) {
    await check('Cloudinary (ảnh)', async () => {
      const auth = Buffer.from(`${env.CLOUDINARY_API_KEY}:${env.CLOUDINARY_API_SECRET}`).toString('base64');
      const { ok, status, json } = await call(
        `https://api.cloudinary.com/v1_1/${env.CLOUDINARY_CLOUD_NAME}/usage`,
        { headers: { Authorization: `Basic ${auth}` } }
      );
      if (!ok) return { state: 'LỖI', note: `HTTP ${status}` };
      const credits = json.credits || {};
      return {
        state: (credits.used_percent ?? 0) < 80 ? 'OK' : 'CHÚ Ý',
        note: `đã dùng ${credits.used_percent ?? '?'}% hạn mức tháng`,
      };
    });
  }

  if (env.PAYOS_CLIENT_ID && env.PAYOS_API_KEY) {
    await check('PayOS (thanh toán thật)', async () => {
      const { json, status } = await call('https://api-merchant.payos.vn/v2/payment-requests/1', {
        headers: { 'x-client-id': env.PAYOS_CLIENT_ID, 'x-api-key': env.PAYOS_API_KEY },
      });
      // 101 = "không tìm thấy đơn": khóa hợp lệ, chỉ là đơn số 1 không tồn tại.
      const good = json && (json.code === '101' || json.code === '00');
      return { state: good ? 'OK' : 'LỖI', note: good ? 'khóa hợp lệ' : `HTTP ${status} ${clean(json?.desc || '')}` };
    });
  }

  if (env.FIREBASE_PRIVATE_KEY_PATH) {
    await check('Firebase (đăng nhập)', async () => {
      const fs = require('node:fs');
      const path = require('node:path');
      const admin = require('firebase-admin');
      const { getAuth } = require('firebase-admin/auth');
      const account = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), env.FIREBASE_PRIVATE_KEY_PATH), 'utf8'));
      if (admin.getApps().length === 0) admin.initializeApp({ credential: admin.cert(account) });
      await getAuth().listUsers(1);
      return { state: 'OK', note: 'đăng nhập email/Google miễn phí' };
    });
  }

  await check('Bản đồ OpenStreetMap', async () => {
    const res = await fetch('https://tile.openstreetmap.org/12/3280/1847.png', {
      headers: { 'User-Agent': 'VivuGo-healthcheck/1.0' },
      signal: AbortSignal.timeout(TIMEOUT),
    });
    return { state: res.ok ? 'OK' : 'LỖI', note: res.ok ? 'miễn phí, không cần khóa' : `HTTP ${res.status}` };
  });

  await prisma.$disconnect();

  for (const [state, name, note] of results) console.log(`[${state}] ${name}: ${note}`);
  if (results.some(([state]) => state !== 'OK')) process.exitCode = 1;
}

main().catch((error) => {
  console.error(clean(error && error.message ? error.message : error));
  process.exit(2);
});
