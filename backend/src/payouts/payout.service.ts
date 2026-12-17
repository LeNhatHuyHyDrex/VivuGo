import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Payout, Prisma } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { recordAuditLog } from '../common/audit-log';
import { PrismaService } from '../database/prisma.service';
import { NotificationService } from '../notifications/notification.service';
import { PayoutAccountDto } from './payout.dto';
import { BANKS, vietQrPayload } from './vietqr';

const COMMISSION_KEY = 'payout.commissionBps';
const COMMISSION_AUDIT_TARGET = '00000000-0000-4000-8000-00000000c0de';
const DEFAULT_COMMISSION_BPS = 1000;

const ELIGIBLE_INCLUDE = {
  accommodation: { select: { name: true, partnerId: true } },
} satisfies Prisma.BookingInclude;
type EligibleBooking = Prisma.BookingGetPayload<{ include: typeof ELIGIBLE_INCLUDE }>;

/** Today in Vietnam, as the date-only value Prisma stores for check-out. */
const today = () => new Date(`${new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10)}T00:00:00Z`);

export function split(gross: bigint, bps: number): { gross: bigint; commission: bigint; net: bigint } {
  const commission = (gross * BigInt(bps)) / 10_000n;
  return { gross, commission, net: gross - commission };
}

const totals = (rows: EligibleBooking[], bps: number) => {
  const sum = rows.reduce(
    (acc, row) => {
      const part = split(row.totalMinor, bps);
      return { gross: acc.gross + part.gross, commission: acc.commission + part.commission, net: acc.net + part.net };
    },
    { gross: 0n, commission: 0n, net: 0n },
  );
  return { count: rows.length, gross: Number(sum.gross), commission: Number(sum.commission), net: Number(sum.net) };
};

/**
 * VivuGo collects what guests pay, keeps a commission and owes partners the rest. Money is moved by
 * a person with a banking app; this service only records what is owed, requested and paid.
 */
@Injectable()
export class PayoutService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationService,
  ) {}

  async commissionBps(): Promise<number> {
    const row = await this.prisma.systemSetting.findUnique({ where: { key: COMMISSION_KEY } });
    const bps = (row?.value as { bps?: number } | null)?.bps;
    return typeof bps === 'number' && bps >= 0 && bps <= 5000 ? bps : DEFAULT_COMMISSION_BPS;
  }

  private async isDemo(): Promise<boolean> {
    const row = await this.prisma.systemSetting.findUnique({ where: { key: 'payment.mode' } });
    return (row?.value as { mode?: string } | null)?.mode !== 'REAL';
  }

  /**
   * Money owed and not yet in a payout. Real money is released once the guest has checked out;
   * practice (demo) bookings are released at once so the flow can be shown.
   */
  private eligible(demo: boolean, partnerId?: string, checkedOut = true): Promise<EligibleBooking[]> {
    if (demo && !checkedOut) return Promise.resolve([]);
    return this.prisma.booking.findMany({
      where: {
        accommodation: { partnerId: partnerId ?? { not: null } },
        status: { in: ['CONFIRMED', 'COMPLETED'] },
        payments: { some: { status: 'SUCCESS', provider: demo ? 'MOCK' : { in: ['PAYOS', 'VIETQR'] } } },
        payoutItem: { is: null },
        ...(demo ? {} : { checkOutDate: checkedOut ? { lte: today() } : { gt: today() } }),
      },
      include: ELIGIBLE_INCLUDE,
      orderBy: { checkOutDate: 'asc' },
    });
  }

  private async partnerOf(userId: string) {
    const partner = await this.prisma.partnerProfile.findUnique({ where: { userId } });
    if (!partner) throw new NotFoundException('Tài khoản này chưa là đối tác.');
    return partner;
  }

  private view(row: Payout) {
    return {
      id: row.id,
      code: row.code,
      status: row.status,
      isDemo: row.isDemo,
      commissionPercent: row.commissionBps / 100,
      gross: Number(row.grossMinor),
      commission: Number(row.commissionMinor),
      net: Number(row.netMinor),
      bankName: row.bankName,
      accountNumber: row.accountNumber,
      accountHolder: row.accountHolder,
      qrImageUrl: row.qrImageUrl,
      transferRef: row.transferRef,
      note: row.note,
      requestedAt: row.requestedAt.toISOString(),
      processedAt: row.processedAt?.toISOString() ?? null,
    };
  }

  async summary(userId: string) {
    const partner = await this.partnerOf(userId);
    const [demo, bps] = await Promise.all([this.isDemo(), this.commissionBps()]);
    const [ready, waiting, account, payouts] = await Promise.all([
      this.eligible(demo, partner.id),
      this.eligible(demo, partner.id, false),
      this.prisma.partnerPayoutAccount.findUnique({ where: { partnerId: partner.id } }),
      this.prisma.payout.findMany({ where: { partnerId: partner.id }, orderBy: { requestedAt: 'desc' } }),
    ]);
    return {
      demo,
      commissionPercent: bps / 100,
      available: totals(ready, bps),
      waiting: totals(waiting, bps),
      paidTotal: Number(payouts.filter((p) => p.status === 'PAID' && p.isDemo === demo).reduce((s, p) => s + p.netMinor, 0n)),
      bookings: ready.map((row) => {
        const part = split(row.totalMinor, bps);
        return {
          bookingCode: row.bookingCode,
          accommodation: row.accommodation.name,
          checkOutDate: row.checkOutDate.toISOString().slice(0, 10),
          gross: Number(part.gross),
          commission: Number(part.commission),
          net: Number(part.net),
        };
      }),
      account: account && {
        bankBin: account.bankBin,
        bankName: account.bankName,
        accountNumber: account.accountNumber,
        accountHolder: account.accountHolder,
        qrImageUrl: account.qrImageUrl,
      },
      banks: BANKS,
      payouts: payouts.map((row) => this.view(row)),
    };
  }

  async saveAccount(userId: string, dto: PayoutAccountDto) {
    const partner = await this.partnerOf(userId);
    const bank = BANKS.find((item) => item.bin === dto.bankBin);
    if (!bank) throw new BadRequestException('Ngân hàng không có trong danh sách.');
    const data = {
      bankBin: bank.bin,
      bankName: bank.name,
      accountNumber: dto.accountNumber,
      accountHolder: dto.accountHolder.trim().toUpperCase(),
      qrImageUrl: dto.qrImageUrl || null,
    };
    await this.prisma.partnerPayoutAccount.upsert({
      where: { partnerId: partner.id },
      create: { partnerId: partner.id, ...data },
      update: data,
    });
    await recordAuditLog(this.prisma, {
      actorId: userId,
      action: 'payout.account.update.own',
      targetType: 'PartnerProfile',
      targetId: partner.id,
      after: { bankName: bank.name, accountLast4: dto.accountNumber.slice(-4) },
    });
    return this.summary(userId);
  }

  async request(userId: string) {
    const partner = await this.partnerOf(userId);
    const [demo, bps] = await Promise.all([this.isDemo(), this.commissionBps()]);
    const account = await this.prisma.partnerPayoutAccount.findUnique({ where: { partnerId: partner.id } });
    if (!account) throw new BadRequestException('Hãy lưu tài khoản ngân hàng nhận tiền trước.');
    if (await this.prisma.payout.findFirst({ where: { partnerId: partner.id, status: 'REQUESTED' } }))
      throw new ConflictException('Bạn đang có một yêu cầu chờ xử lý.');
    const rows = await this.eligible(demo, partner.id);
    const sum = totals(rows, bps);
    if (sum.net <= 0) throw new BadRequestException('Chưa có số dư để rút.');
    try {
      await this.prisma.payout.create({
        data: {
          code: `PO${randomUUID().replace(/-/g, '').slice(0, 8).toUpperCase()}`,
          partnerId: partner.id,
          isDemo: demo,
          commissionBps: bps,
          grossMinor: BigInt(sum.gross),
          commissionMinor: BigInt(sum.commission),
          netMinor: BigInt(sum.net),
          bankBin: account.bankBin,
          bankName: account.bankName,
          accountNumber: account.accountNumber,
          accountHolder: account.accountHolder,
          qrImageUrl: account.qrImageUrl,
          items: {
            create: rows.map((row) => {
              const part = split(row.totalMinor, bps);
              return { bookingId: row.id, grossMinor: part.gross, commissionMinor: part.commission, netMinor: part.net };
            }),
          },
        },
      });
    } catch (error) {
      // payout_items.booking_id is unique: a second click cannot claim the same bookings.
      if ((error as { code?: string }).code === 'P2002') throw new ConflictException('Các đơn này đã nằm trong một yêu cầu khác.');
      throw error;
    }
    return this.summary(userId);
  }

  async adminOverview() {
    const [demo, bps] = await Promise.all([this.isDemo(), this.commissionBps()]);
    const [payouts, ready, partners] = await Promise.all([
      this.prisma.payout.findMany({
        include: {
          partner: { select: { businessName: true, contactEmail: true, contactPhone: true } },
          _count: { select: { items: true } },
        },
        orderBy: { requestedAt: 'desc' },
        take: 200,
      }),
      this.eligible(demo),
      this.prisma.partnerProfile.findMany({
        where: { accommodations: { some: {} } },
        include: { payoutAccount: true },
        orderBy: { businessName: 'asc' },
      }),
    ]);
    return {
      demo,
      commissionPercent: bps / 100,
      payouts: payouts.map((row) => ({
        ...this.view(row),
        partnerName: row.partner.businessName,
        partnerEmail: row.partner.contactEmail,
        partnerPhone: row.partner.contactPhone,
        bookingCount: row._count.items,
        transferQr:
          row.status === 'REQUESTED'
            ? vietQrPayload({
                bankBin: row.bankBin,
                accountNumber: row.accountNumber,
                amount: Number(row.netMinor),
                content: `VIVUGO ${row.code}`,
              })
            : null,
      })),
      partners: partners.map((partner) => ({
        id: partner.id,
        name: partner.businessName,
        email: partner.contactEmail,
        phone: partner.contactPhone,
        account: partner.payoutAccount && {
          bankName: partner.payoutAccount.bankName,
          accountNumber: partner.payoutAccount.accountNumber,
          accountHolder: partner.payoutAccount.accountHolder,
          qrImageUrl: partner.payoutAccount.qrImageUrl,
        },
        available: totals(ready.filter((row) => row.accommodation.partnerId === partner.id), bps),
        paidTotal: Number(
          payouts
            .filter((p) => p.partnerId === partner.id && p.status === 'PAID' && p.isDemo === demo)
            .reduce((s, p) => s + p.netMinor, 0n),
        ),
      })),
    };
  }

  async markPaid(id: string, adminUserId: string, transferRef: string) {
    await this.settle(id, adminUserId, { status: 'PAID', transferRef: transferRef.trim() });
    return this.adminOverview();
  }

  async reject(id: string, adminUserId: string, reason: string) {
    await this.settle(id, adminUserId, { status: 'REJECTED', note: reason.trim() });
    return this.adminOverview();
  }

  private async settle(id: string, adminUserId: string, data: { status: 'PAID' | 'REJECTED'; transferRef?: string; note?: string }) {
    const row = await this.prisma.payout.findUnique({ where: { id }, include: { partner: { select: { userId: true } } } });
    if (!row) throw new NotFoundException('Không tìm thấy yêu cầu.');
    await this.prisma.$transaction(async (tx) => {
      // Only one admin can move a request out of REQUESTED.
      const claimed = await tx.payout.updateMany({
        where: { id, status: 'REQUESTED' },
        data: { ...data, processedAt: new Date(), processedBy: adminUserId },
      });
      if (claimed.count === 0) throw new ConflictException('Yêu cầu này đã được xử lý.');
      // A rejected request gives its bookings back to the partner's balance.
      if (data.status === 'REJECTED') await tx.payoutItem.deleteMany({ where: { payoutId: id } });
    });
    await recordAuditLog(this.prisma, {
      actorId: adminUserId,
      action: data.status === 'PAID' ? 'payout.pay.global' : 'payout.reject.global',
      targetType: 'Payout',
      targetId: id,
      before: { status: 'REQUESTED' },
      after: { status: data.status, netMinor: Number(row.netMinor) },
    });
    const money = `${Number(row.netMinor).toLocaleString('vi-VN')}đ`;
    await this.notifications.notify(row.partner.userId, {
      type: 'PAYOUT',
      title: data.status === 'PAID' ? 'VivuGo đã chuyển tiền cho bạn' : 'Yêu cầu nhận tiền bị từ chối',
      body:
        data.status === 'PAID'
          ? `${row.code}: ${money} vào ${row.bankName}. Mã giao dịch ${data.transferRef}.`
          : `${row.code}: ${data.note}`,
      payload: { payoutId: id },
    });
  }

  async setCommission(percent: number, adminUserId: string) {
    const bps = Math.round(percent * 100);
    if (!(bps >= 0 && bps <= 5000)) throw new BadRequestException('Hoa hồng từ 0 đến 50%.');
    const before = await this.commissionBps();
    const data = { value: { bps }, updatedBy: adminUserId };
    await this.prisma.systemSetting.upsert({
      where: { key: COMMISSION_KEY },
      create: { key: COMMISSION_KEY, description: 'VivuGo commission kept from partner payouts, in basis points.', ...data },
      update: data,
    });
    await recordAuditLog(this.prisma, {
      actorId: adminUserId,
      action: 'payout.commission.update.global',
      targetType: 'SystemSetting',
      targetId: COMMISSION_AUDIT_TARGET,
      before: { bps: before },
      after: { bps },
    });
    return this.adminOverview();
  }
}
