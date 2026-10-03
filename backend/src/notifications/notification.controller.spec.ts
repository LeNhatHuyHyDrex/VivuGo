import { NotificationController } from './notification.controller';
import { NotificationService } from './notification.service';
describe('NotificationController', () => {
  it('preserves authenticated contract and ownership', async () => {
    const service = new NotificationService(); const controller = new NotificationController(service); const user = { id: 'user-a' } as any; const created = service.add('user-a', 'Booking update', 'Pending');
    await expect(controller.list(user, 20)).resolves.toEqual(expect.objectContaining({ data: [created] }));
    await expect(controller.markRead(user, created.id)).resolves.toEqual(expect.objectContaining({ data: expect.objectContaining({ readAt: expect.any(String) }) }));
    await expect(controller.markRead({ id: 'user-b' } as any, created.id)).rejects.toThrow('Notification not found');
  });
});
