import { NotFoundException } from '@nestjs/common';
import { NotificationService } from './notification.service';
describe('NotificationService', () => {
  const prisma = {
    notification: { findMany: jest.fn(), updateMany: jest.fn(), findFirstOrThrow: jest.fn() },
  };
  let service: NotificationService;
  beforeEach(() => {
    jest.clearAllMocks();
    service = new NotificationService(prisma as never);
  });
  it('scopes and bounds list', async () => {
    prisma.notification.findMany.mockResolvedValue([{ id: 'n1' }]);
    await expect(service.listForUser('user-1', 2, 100)).resolves.toEqual({
      items: [{ id: 'n1' }],
      meta: { page: 2, limit: 50, hasNextPage: false },
    });
    expect(prisma.notification.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId: 'user-1' }, skip: 50, take: 51 })
    );
  });
  it('scopes read marking', async () => {
    prisma.notification.updateMany.mockResolvedValue({ count: 1 });
    prisma.notification.findFirstOrThrow.mockResolvedValue({ id: 'n1' });
    await service.markRead('user-1', 'n1');
    expect(prisma.notification.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'n1', userId: 'user-1' },
        data: expect.objectContaining({ status: 'READ', readAt: expect.any(Date) }),
      })
    );
  });
  it('hides other users', async () => {
    prisma.notification.updateMany.mockResolvedValue({ count: 0 });
    await expect(service.markRead('user-1', 'other')).rejects.toBeInstanceOf(NotFoundException);
  });
});
