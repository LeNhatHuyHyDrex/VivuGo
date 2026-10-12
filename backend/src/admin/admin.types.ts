/** Entity counts for the Admin dashboard (`GET /v1/admin/overview`). */
export interface AdminOverview {
  users: { total: number; active: number };
  places: { total: number };
  partners: { total: number; active: number };
  accommodations: { total: number; active: number };
  bookings: { total: number; pendingPayment: number; confirmed: number };
  claims: { total: number; pendingReview: number };
  generatedAt: string;
}

export interface AdminPulse {
  queues: {
    tripsPending: number;
    reviewsPending: number;
    mediaPending: number;
    reportsOpen: number;
    claimsPending: number;
    listingsPending: number;
    newsPending: number;
  };
  /** Daily counts for the last 14 UTC days, aligned with `days`. */
  trends: { days: string[]; users: number[]; trips: number[]; bookings: number[] };
  topDestinations: Array<{ name: string; trips: number }>;
  /** Confirmed + completed bookings, whole VND. */
  revenueMinor: number;
  activity: Array<{ kind: 'USER' | 'TRIP' | 'BOOKING'; id: string; title: string; detail: string; at: string; amountMinor?: number }>;
  generatedAt: string;
}
