import { NotificationService } from './notification.service';
import { FcmPushSender } from './push-sender';

const USER_ID = '11111111-1111-4111-8111-111111111111';

function setup(tokens: string[] = ['token-a-xxxxxxxxxxxxxxxxxxxx', 'token-b-xxxxxxxxxxxxxxxxxxxx'], dead: string[] = []) {
  const prisma = {
    notification: { create: jest.fn().mockResolvedValue({ id: 'n-1' }) },
    pushToken: {
      findMany: jest.fn().mockResolvedValue(tokens.map((token) => ({ token }))),
      updateMany: jest.fn().mockResolvedValue({ count: 0 }),
      upsert: jest.fn().mockResolvedValue({}),
    },
  };
  const push = { send: jest.fn().mockResolvedValue(dead) } as unknown as jest.Mocked<FcmPushSender>;
  const service = new NotificationService(prisma as never, push);
  return { prisma, push, service };
}

describe('NotificationService.notify (in-app + push)', () => {
  it('stores an in-app notification and pushes it to every active token of the user', async () => {
    const { prisma, push, service } = setup();
    await service.notify(USER_ID, { type: 'booking.confirmed', title: 'Xác nhận', body: 'Đơn VVG-1', deepLink: '/bookings/b1' });

    expect(prisma.notification.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ userId: USER_ID, channel: 'IN_APP', status: 'SENT', deepLink: '/bookings/b1' }) }),
    );
    expect(prisma.pushToken.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { userId: USER_ID, isActive: true } }));
    expect(push.send).toHaveBeenCalledWith(
      ['token-a-xxxxxxxxxxxxxxxxxxxx', 'token-b-xxxxxxxxxxxxxxxxxxxx'],
      expect.objectContaining({ title: 'Xác nhận', deepLink: '/bookings/b1', data: { notificationId: 'n-1', type: 'booking.confirmed' } }),
    );
  });

  it('deactivates tokens FCM reports as dead', async () => {
    const { prisma, service } = setup(['dead-token-xxxxxxxxxxxxxxxxx', 'ok-token-xxxxxxxxxxxxxxxxxxx'], ['dead-token-xxxxxxxxxxxxxxxxx']);
    await service.notify(USER_ID, { type: 't', title: 'x' });
    expect(prisma.pushToken.updateMany).toHaveBeenCalledWith({ where: { token: { in: ['dead-token-xxxxxxxxxxxxxxxxx'] } }, data: { isActive: false } });
  });

  it('skips the push when the user has no device registered', async () => {
    const { push, service } = setup([]);
    await service.notify(USER_ID, { type: 't', title: 'x' });
    expect(push.send).not.toHaveBeenCalled();
  });

  it('never throws, so a notification failure cannot break the booking flow', async () => {
    const { prisma, service } = setup();
    prisma.notification.create.mockRejectedValue(new Error('db down'));
    await expect(service.notify(USER_ID, { type: 't', title: 'x' })).resolves.toBeUndefined();
  });

  it('moves a device token to the latest signed-in user and can deactivate it', async () => {
    const { prisma, service } = setup();
    await service.registerPushToken(USER_ID, { token: 'token-c-xxxxxxxxxxxxxxxxxxxx', platform: 'android', deviceId: 'dev-1' });
    expect(prisma.pushToken.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { token: 'token-c-xxxxxxxxxxxxxxxxxxxx' },
        update: expect.objectContaining({ userId: USER_ID, isActive: true }),
      }),
    );
    await service.removePushToken(USER_ID, 'token-c-xxxxxxxxxxxxxxxxxxxx');
    expect(prisma.pushToken.updateMany).toHaveBeenCalledWith({ where: { userId: USER_ID, token: 'token-c-xxxxxxxxxxxxxxxxxxxx' }, data: { isActive: false } });
  });
});
