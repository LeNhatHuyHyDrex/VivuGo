import { NotificationController } from './notification.controller';
import { NotificationService } from './notification.service';

describe('NotificationController', () => {
  it('returns the contract page shape, enforces ownership, and paginates', () => {
    const service = new NotificationService();
    const controller = new NotificationController(service);
    const created = service.add('user-a', 'Booking update', 'Your booking is pending payment.');

    expect(controller.list('user-a', 20)).toEqual(expect.objectContaining({ data: [created], page: expect.objectContaining({ has_more: false }) }));
    expect(controller.markRead('user-a', created.id).data.readAt).toEqual(expect.any(String));
    expect(() => controller.markRead('user-b', created.id)).toThrow('Notification not found');

    for (let index = 0; index < 21; index += 1) service.add('user-a', `Notification ${index}`, 'Body');
    const page = controller.list('user-a', 20);
    expect(page.page).toEqual({ limit: 20, next_cursor: expect.any(String), has_more: true });
    expect(controller.list('user-a', 20, page.page.next_cursor ?? undefined).data).toHaveLength(2);
  });
});