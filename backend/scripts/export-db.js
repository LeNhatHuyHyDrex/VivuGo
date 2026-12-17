/**
 * Sao lưu dữ liệu: xuất mọi bảng public ra JSON trên stdout (khóa API trong cấu hình bị che).
 * Chạy trên server, trong thư mục backend, rồi nén về máy mình:
 *   ssh heli "cd /opt/vivugo/backend && node --env-file=.env scripts/export-db.js" | gzip > backups/vivugo.json.gz
 * Gói Supabase free không tự sao lưu. File này chứa dữ liệu người dùng: không commit, không gửi đi.
 */
'use strict';

const { PrismaClient } = require('@prisma/client');

async function main() {
  const prisma = new PrismaClient();
  const tables = await prisma.$queryRawUnsafe(
    "select tablename from pg_tables where schemaname = 'public' and tablename <> 'spatial_ref_sys' order by tablename"
  );
  const dump = { exportedAt: new Date().toISOString(), tables: {} };
  let total = 0;
  for (const { tablename } of tables) {
    const rows = await prisma.$queryRawUnsafe(`select row_to_json(t) as row from public."${tablename}" t`);
    dump.tables[tablename] = rows.map((r) => r.row);
    total += rows.length;
  }
  await prisma.$disconnect();
  process.stdout.write(JSON.stringify(dump, (key, value) => (key === 'apiKey' && value ? '***' : value)));
  console.error(`Đã xuất ${tables.length} bảng, ${total} dòng.`);
}

main().catch((error) => {
  console.error(error && error.message ? error.message.slice(0, 200) : 'export failed');
  process.exit(1);
});
