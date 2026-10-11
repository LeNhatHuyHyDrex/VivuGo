import { BadRequestException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import { SiteFeedbackService } from './site-feedback.service';

const USER = '33333333-3333-4333-8333-333333333333';
const row = (over: Record<string, unknown> = {}) => ({
  id: 'f1',
  userId: USER,
  rating: 5,
  body: 'Giao diện dễ dùng, lịch trình hợp lý.',
  status: 'PUBLISHED',
  moderationNote: null,
  createdAt: new Date('2026-10-12T00:00:00Z'),
  updatedAt: new Date('2026-10-12T00:00:00Z'),
  user: { id: USER, displayName: 'Lan', avatarUrl: null },
  ...over,
});

describe('SiteFeedbackService', () => {
  let prisma: { siteFeedback: Record<string, jest.Mock> };
  let service: SiteFeedbackService;

  beforeEach(() => {
    prisma = { siteFeedback: { findMany: jest.fn(), aggregate: jest.fn(), findUnique: jest.fn(), upsert: jest.fn(), update: jest.fn(), groupBy: jest.fn().mockResolvedValue([{ rating: 5, _count: { _all: 2 } }]) } };
    service = new SiteFeedbackService(prisma as unknown as PrismaService);
  });

  it('lists only published feedback with a real average (0 when empty)', async () => {
    prisma.siteFeedback.findMany.mockResolvedValue([row()]);
    prisma.siteFeedback.aggregate.mockResolvedValue({ _avg: { rating: 4.666 }, _count: { _all: 3 } });
    const result = await service.list();
    expect(prisma.siteFeedback.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { status: 'PUBLISHED' } }));
    expect(result.summary).toEqual({ avg: 4.7, count: 3, distribution: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 2 } });
    prisma.siteFeedback.aggregate.mockResolvedValue({ _avg: { rating: null }, _count: { _all: 0 } });
    prisma.siteFeedback.findMany.mockResolvedValue([]);
    expect((await service.list()).summary).toMatchObject({ avg: 0, count: 0 });
  });

  it('validates rating and text length', async () => {
    await expect(service.submit(USER, { rating: 0, body: 'đủ dài để hợp lệ' })).rejects.toThrow(BadRequestException);
    await expect(service.submit(USER, { rating: 5, body: 'ngắn' })).rejects.toThrow(BadRequestException);
    expect(prisma.siteFeedback.upsert).not.toHaveBeenCalled();
  });

  it('upserts one entry per user and publishes it', async () => {
    prisma.siteFeedback.findUnique.mockResolvedValue(null);
    prisma.siteFeedback.upsert.mockResolvedValue(row());
    await service.submit(USER, { rating: 5, body: '  Giao diện dễ dùng, lịch trình hợp lý.  ' });
    expect(prisma.siteFeedback.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { userId: USER },
        create: expect.objectContaining({ status: 'PUBLISHED', body: 'Giao diện dễ dùng, lịch trình hợp lý.' }),
      }),
    );
  });

  it('does not let an edit un-hide feedback an admin hid', async () => {
    prisma.siteFeedback.findUnique.mockResolvedValue({ status: 'HIDDEN' });
    prisma.siteFeedback.upsert.mockResolvedValue(row({ status: 'HIDDEN' }));
    await service.submit(USER, { rating: 4, body: 'Đã sửa lại nội dung đánh giá.' });
    const call = prisma.siteFeedback.upsert.mock.calls[0][0];
    expect(call.update).not.toHaveProperty('status');
  });

  it('requires a note to hide and 404s unknown ids', async () => {
    await expect(service.moderate('f1', 'admin', 'HIDE')).rejects.toThrow(BadRequestException);
    prisma.siteFeedback.findUnique.mockResolvedValue(null);
    await expect(service.moderate('missing', 'admin', 'PUBLISH')).rejects.toThrow(NotFoundException);
  });
});
