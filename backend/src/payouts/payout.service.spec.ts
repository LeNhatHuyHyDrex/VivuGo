import { PayoutService, split } from './payout.service';
import { crc16, vietQrPayload } from './vietqr';

const booking = (id: string, total: bigint) => ({
  id,
  bookingCode: `VG-${id}`,
  totalMinor: total,
  checkOutDate: new Date('2026-01-01T00:00:00Z'),
  accommodation: { name: 'Nhà nghỉ', partnerId: 'p1' },
});

function setup(options: { mode?: string; pending?: boolean; account?: boolean } = {}) {
  const prisma = {
    partnerProfile: { findUnique: jest.fn().mockResolvedValue({ id: 'p1', userId: 'u1' }) },
    systemSetting: {
      findUnique: jest.fn(({ where }) =>
        Promise.resolve(where.key === 'payment.mode' ? { value: { mode: options.mode ?? 'REAL' } } : null),
      ),
    },
    booking: { findMany: jest.fn().mockResolvedValue([booking('a', 1_000_000n), booking('b', 500_000n)]) },
    partnerPayoutAccount: {
      findUnique: jest.fn().mockResolvedValue(
        options.account === false
          ? null
          : { bankBin: '970436', bankName: 'Vietcombank', accountNumber: '0123456789', accountHolder: 'A', qrImageUrl: null },
      ),
    },
    payout: {
      findFirst: jest.fn().mockResolvedValue(options.pending ? { id: 'x' } : null),
      findMany: jest.fn().mockResolvedValue([]),
      create: jest.fn().mockResolvedValue({}),
    },
  };
  return { prisma, service: new PayoutService(prisma as never, { notify: jest.fn() } as never) };
}

describe('partner payouts', () => {
  it('keeps the commission and never loses a dong', () => {
    expect(split(1_000_000n, 1000)).toEqual({ gross: 1_000_000n, commission: 100_000n, net: 900_000n });
    const odd = split(3001n, 1250);
    expect(odd.commission + odd.net).toBe(3001n);
  });

  it('requests every eligible booking once, net of the default 10%', async () => {
    const { prisma, service } = setup();
    await service.request('u1');
    const data = prisma.payout.create.mock.calls[0][0].data;
    expect(data).toMatchObject({
      isDemo: false,
      commissionBps: 1000,
      grossMinor: 1_500_000n,
      commissionMinor: 150_000n,
      netMinor: 1_350_000n,
    });
    expect(data.items.create.map((i: { bookingId: string }) => i.bookingId)).toEqual(['a', 'b']);
  });

  it('counts only real money paid for finished stays when payment is real', async () => {
    const { prisma, service } = setup();
    await service.summary('u1');
    const where = prisma.booking.findMany.mock.calls[0][0].where;
    expect(where.payments.some.provider).toEqual({ in: ['PAYOS', 'VIETQR'] });
    expect(where.checkOutDate.lte).toBeInstanceOf(Date);
    expect(where.payoutItem).toEqual({ is: null });
  });

  it('keeps demo money apart and marks the request as demo', async () => {
    const { prisma, service } = setup({ mode: 'DEMO' });
    await service.request('u1');
    expect(prisma.booking.findMany.mock.calls[0][0].where.payments.some.provider).toBe('MOCK');
    expect(prisma.payout.create.mock.calls[0][0].data.isDemo).toBe(true);
  });

  it('needs a bank account and allows one pending request', async () => {
    await expect(setup({ account: false }).service.request('u1')).rejects.toThrow('tài khoản ngân hàng');
    await expect(setup({ pending: true }).service.request('u1')).rejects.toThrow('chờ xử lý');
  });
});

describe('VietQR payload', () => {
  it('matches the CRC-16/CCITT-FALSE check value', () => {
    expect(crc16('123456789')).toBe('29B1');
  });

  it('carries the bank, account, amount and note', () => {
    const payload = vietQrPayload({ bankBin: '970436', accountNumber: '0123456789', amount: 1350000, content: 'VIVUGO PO12AB' });
    expect(payload).toContain('0006970436' + '01100123456789');
    expect(payload).toContain('54071350000');
    expect(payload).toContain('0813VIVUGO PO12AB');
    expect(payload.slice(-4)).toBe(crc16(payload.slice(0, -4)));
  });
});
