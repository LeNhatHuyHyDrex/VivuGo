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
