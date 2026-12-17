import { GUARDS_METADATA } from '@nestjs/common/constants';
import { AdminBookingController } from '../admin/admin-booking.controller';
import { AdminClaimController } from '../admin/admin-claim.controller';
import { AdminOverviewController } from '../admin/admin-overview.controller';
import { AdminPaymentController } from '../admin/admin-payment.controller';
import { AdminReviewController } from '../admin/admin-review.controller';
import { PartnerBookingController } from '../booking/partner-booking.controller';
import { AdminPayoutController, PartnerPayoutController } from '../payouts/payout.controller';
import { ClaimController } from '../claims/claim.controller';
import { ListingController } from '../listings/listing.controller';
import { MediaController } from '../media/media.controller';
import { NotificationController } from '../notifications/notification.controller';
import { ProfileController } from '../profile/profile.controller';
import { ReviewController } from '../reviews/review.controller';
import { PERMISSIONS_METADATA_KEY } from './auth.types';
import { FirebaseAuthGuard } from './firebase-auth.guard';

type ControllerClass = new (...args: never[]) => unknown;

interface RouteCase {
  route: string;
  controller: ControllerClass;
  handler: string;
  permission: string;
}

const ADMIN_ROUTES: RouteCase[] = [
  {
    route: 'GET /v1/admin/payouts',
    controller: AdminPayoutController,
    handler: 'overview',
    permission: 'payment.read.global',
  },
  {
    route: 'PUT /v1/admin/payouts/commission',
    controller: AdminPayoutController,
    handler: 'commission',
    permission: 'payment.reconcile.global',
  },
  {
    route: 'POST /v1/admin/payouts/:id/pay',
    controller: AdminPayoutController,
    handler: 'pay',
    permission: 'payment.reconcile.global',
  },
  {
    route: 'POST /v1/admin/payouts/:id/reject',
    controller: AdminPayoutController,
    handler: 'reject',
    permission: 'payment.reconcile.global',
  },
  {
    route: 'PUT /v1/admin/payments/mode',
    controller: AdminPaymentController,
    handler: 'setMode',
    permission: 'payment.reconcile.global',
  },
  {
    route: 'GET /v1/admin/overview',
    controller: AdminOverviewController,
    handler: 'overview',
    permission: 'analytics.read.global',
  },
  {
    route: 'GET /v1/admin/claims',
    controller: AdminClaimController,
    handler: 'list',
    permission: 'claim.approve.global',
  },
  {
    route: 'POST /v1/admin/claims/:id/approve',
    controller: AdminClaimController,
    handler: 'approve',
    permission: 'claim.approve.global',
  },
  {
    route: 'POST /v1/admin/claims/:id/reject',
    controller: AdminClaimController,
    handler: 'reject',
    permission: 'claim.reject.global',
  },
  {
    route: 'POST /v1/admin/claims/:id/request-info',
    controller: AdminClaimController,
    handler: 'requestInfo',
    permission: 'claim.request_info.global',
  },
  {
    route: 'GET /v1/admin/bookings',
    controller: AdminBookingController,
    handler: 'list',
    permission: 'booking.read.global',
  },
  {
    route: 'GET /v1/admin/bookings/:id',
    controller: AdminBookingController,
    handler: 'get',
    permission: 'booking.read.global',
  },
  {
    route: 'GET /v1/admin/payments',
    controller: AdminPaymentController,
    handler: 'list',
    permission: 'payment.read.global',
  },
  {
    route: 'GET /v1/admin/payments/:id',
    controller: AdminPaymentController,
    handler: 'get',
    permission: 'payment.read.global',
  },
  {
    route: 'POST /v1/admin/payments/:id/reconcile',
    controller: AdminPaymentController,
    handler: 'reconcile',
    permission: 'payment.reconcile.global',
  },
];

const PARTNER_ROUTES: RouteCase[] = [
  {
    route: 'GET /v1/partner/payouts',
    controller: PartnerPayoutController,
    handler: 'summary',
    permission: 'booking.read.property',
  },
  {
    route: 'PUT /v1/partner/payouts/account',
    controller: PartnerPayoutController,
    handler: 'saveAccount',
    permission: 'booking.read.property',
  },
  {
    route: 'POST /v1/partner/payouts',
    controller: PartnerPayoutController,
    handler: 'request',
    permission: 'booking.read.property',
  },
  {
    route: 'POST /v1/partner/claims',
    controller: ClaimController,
    handler: 'create',
    permission: 'claim.create.own',
  },
  {
    route: 'GET /v1/partner/claims/:id',
    controller: ClaimController,
    handler: 'get',
    permission: 'claim.read.own',
  },
  {
    route: 'POST /v1/partner/claims/:id/evidence',
    controller: ClaimController,
    handler: 'attachEvidence',
    permission: 'claim.evidence.manage.own',
  },
  {
    route: 'POST /v1/partner/claims/:id/submit',
    controller: ClaimController,
    handler: 'submit',
    permission: 'claim.submit.own',
  },
  {
    route: 'GET /v1/partner/accommodations',
    controller: ListingController,
    handler: 'list',
    permission: 'accommodation.manage.own_property',
  },
  {
    route: 'POST /v1/partner/accommodations',
    controller: ListingController,
    handler: 'create',
    permission: 'accommodation.manage.own_property',
  },
  {
    route: 'GET /v1/partner/accommodations/:id/readiness',
    controller: ListingController,
    handler: 'readiness',
    permission: 'accommodation.manage.own_property',
  },
  {
    route: 'POST /v1/partner/accommodations/:id/activate',
    controller: ListingController,
    handler: 'activate',
    permission: 'accommodation.activate.own_property',
  },
  {
    route: 'POST /v1/partner/accommodations/:id/suspend',
    controller: ListingController,
    handler: 'suspend',
    permission: 'accommodation.manage.own_property',
  },
  {
    route: 'GET /v1/partner/accommodations/:id/room-types',
    controller: ListingController,
    handler: 'rooms',
    permission: 'room.manage.own_property',
  },
  {
    route: 'POST /v1/partner/accommodations/:id/room-types',
    controller: ListingController,
    handler: 'room',
    permission: 'room.manage.own_property',
  },
  {
    route: 'PATCH /v1/partner/room-types/:id',
    controller: ListingController,
    handler: 'updateRoom',
    permission: 'room.manage.own_property',
  },
  {
    route: 'PUT /v1/partner/room-types/:id/rates',
    controller: ListingController,
    handler: 'rates',
    permission: 'rate.manage.own_property',
  },
  {
    route: 'PUT /v1/partner/room-types/:id/inventory',
    controller: ListingController,
    handler: 'inventory',
    permission: 'inventory.manage.own_property',
  },
  {
    route: 'POST /v1/partner/accommodations/:id/policies',
    controller: ListingController,
    handler: 'policy',
    permission: 'accommodation.manage.own_property',
  },
  {
    route: 'GET /v1/partner/bookings',
    controller: PartnerBookingController,
    handler: 'list',
    permission: 'booking.read.property',
  },
  {
    route: 'GET /v1/partner/bookings/:id',
    controller: PartnerBookingController,
    handler: 'get',
    permission: 'booking.read.property',
  },
];

const ADMIN_REVIEW_ROUTES: RouteCase[] = [
  {
    route: 'GET /v1/admin/reviews',
    controller: AdminReviewController,
    handler: 'list',
    permission: 'review.moderate.global',
  },
  {
    route: 'POST /v1/admin/reviews/:id/moderate',
    controller: AdminReviewController,
    handler: 'moderate',
    permission: 'review.moderate.global',
  },
];

const PROFILE_ROUTES: RouteCase[] = [
  {
    route: 'GET /v1/me',
    controller: ProfileController,
    handler: 'getProfile',
    permission: 'me.read.own',
  },
  {
    route: 'PATCH /v1/me',
    controller: ProfileController,
    handler: 'updateProfile',
    permission: 'me.update.own',
  },
  {
    route: 'GET /v1/me/preferences',
    controller: ProfileController,
    handler: 'getPreferences',
    permission: 'me.read.own',
  },
  {
    route: 'PATCH /v1/me/preferences',
    controller: ProfileController,
    handler: 'updatePreferences',
    permission: 'me.preferences.update.own',
  },
];

const NOTIFICATION_ROUTES: RouteCase[] = [
  {
    route: 'GET /v1/me/notifications',
    controller: NotificationController,
    handler: 'list',
    permission: 'notification.read.own',
  },
  {
    route: 'POST /v1/me/notifications/:id/read',
    controller: NotificationController,
    handler: 'markRead',
    permission: 'notification.read.own',
  },
];

const MEDIA_ROUTES: RouteCase[] = [
  {
    route: 'POST /v1/media/sign',
    controller: MediaController,
    handler: 'sign',
    permission: 'media.upload.own',
  },
  {
    route: 'POST /v1/media/confirm',
    controller: MediaController,
    handler: 'confirm',
    permission: 'media.upload.own',
  },
  {
    route: 'GET /v1/media/partner/accommodations/:ownerId',
    controller: MediaController,
    handler: 'partnerList',
    permission: 'media.upload.own',
  },
  {
    route: 'DELETE /v1/media/:id',
    controller: MediaController,
    handler: 'archive',
    permission: 'media.upload.own',
  },
  {
    route: 'PATCH /v1/media/:id/cover',
    controller: MediaController,
    handler: 'cover',
    permission: 'media.upload.own',
  },
  {
    route: 'PATCH /v1/media/:id/order',
    controller: MediaController,
    handler: 'order',
    permission: 'media.upload.own',
  },
  {
    route: 'GET /v1/media/admin/moderation',
    controller: MediaController,
    handler: 'moderation',
    permission: 'media.moderate.global',
  },
  {
    route: 'POST /v1/media/admin/:id/moderate',
    controller: MediaController,
    handler: 'moderate',
    permission: 'media.moderate.global',
  },
];

const REVIEW_ROUTES: RouteCase[] = [
  {
    route: 'GET /v1/me/reviews/eligibility',
    controller: ReviewController,
    handler: 'eligibility',
    permission: 'review.create.own',
  },
  {
    route: 'POST /v1/reviews',
    controller: ReviewController,
    handler: 'create',
    permission: 'review.create.own',
  },
  {
    route: 'PATCH /v1/reviews/:id',
    controller: ReviewController,
    handler: 'update',
    permission: 'review.update.own',
  },
];

const ALL_ROUTES = [
  ...ADMIN_ROUTES,
  ...PARTNER_ROUTES,
  ...ADMIN_REVIEW_ROUTES,
  ...PROFILE_ROUTES,
  ...NOTIFICATION_ROUTES,
  ...MEDIA_ROUTES,
  ...REVIEW_ROUTES,
];
const AUTHENTICATED_CONTROLLERS: ControllerClass[] = [
  AdminOverviewController,
  AdminClaimController,
  AdminBookingController,
  AdminPaymentController,
  AdminReviewController,
  ClaimController,
  ListingController,
  MediaController,
  NotificationController,
  PartnerBookingController,
  AdminPayoutController,
  PartnerPayoutController,
  ProfileController,
];

/** `ReviewController` mixes a public read with guarded writes, so guards live per handler. */
const REVIEW_WRITE_ROUTES = ['eligibility', 'create', 'update'] as const;

/** `@RequirePermissions` stores metadata on the handler function itself (Nest SetMetadata). */
function handlerOf(controller: ControllerClass, handler: string): object {
  const prototype = controller.prototype as unknown as Record<string, object>;
  return prototype[handler];
}

describe('RBAC route permissions', () => {
  it.each(ALL_ROUTES)('$route requires $permission', ({ controller, handler, permission }) => {
    expect(Reflect.getMetadata(PERMISSIONS_METADATA_KEY, handlerOf(controller, handler))).toEqual([
      permission,
    ]);
  });

  it('enforces authentication with FirebaseAuthGuard on every admin/partner controller', () => {
    for (const controller of AUTHENTICATED_CONTROLLERS) {
      const guards = (Reflect.getMetadata(GUARDS_METADATA, controller) as unknown[]) ?? [];
      expect(guards).toContain(FirebaseAuthGuard);
    }
  });

  it('does not let any admin/partner route run without a declared permission', () => {
    for (const { controller, handler, route } of ALL_ROUTES) {
      const declared = Reflect.getMetadata(
        PERMISSIONS_METADATA_KEY,
        handlerOf(controller, handler)
      );
      expect(Array.isArray(declared) && declared.length > 0).toBe(true);
      expect(route.length).toBeGreaterThan(0);
    }
  });

  it('guards every review write with FirebaseAuthGuard', () => {
    for (const handler of REVIEW_WRITE_ROUTES) {
      const guards =
        (Reflect.getMetadata(GUARDS_METADATA, handlerOf(ReviewController, handler)) as unknown[]) ??
        [];
      expect(guards).toContain(FirebaseAuthGuard);
    }
  });

  it('keeps the public accommodation review list unauthenticated', () => {
    expect(
      Reflect.getMetadata(
        PERMISSIONS_METADATA_KEY,
        handlerOf(ReviewController, 'listForAccommodation')
      )
    ).toBeUndefined();
    const guards =
      (Reflect.getMetadata(
        GUARDS_METADATA,
        handlerOf(ReviewController, 'listForAccommodation')
      ) as unknown[]) ?? [];
    expect(guards).not.toContain(FirebaseAuthGuard);
  });
});
