# VivuGo local manual test checklist

Run each item manually after starting the local services. Every item intentionally starts as `NOT TESTED`; automated tests do not change these statuses.

| Area                | Action                                                              | Expected result                                                              | Status     |
| ------------------- | ------------------------------------------------------------------- | ---------------------------------------------------------------------------- | ---------- |
| A. Backend          | Open `/health/live` and `/health/ready`                             | Live endpoint is healthy; ready reports its database/provider state clearly  | NOT TESTED |
| A. Backend          | Open `/docs`                                                        | Swagger loads and lists `/v1` routes                                         | NOT TESTED |
| B. Traveler Web     | Open home, Explore, planner, itinerary, trips, community            | Pages load without a blank/error screen                                      | NOT TESTED |
| B. Traveler Web     | Search Explore for `Sơn Trà`; change type filter                    | Results come from backend catalog and preserve query state                   | NOT TESTED |
| B. Traveler Web     | Open a place and an accommodation detail                            | Correct detail and bookability/provenance state is shown                     | NOT TESTED |
| B. Traveler Web     | Disconnect backend and reload Explore                               | Actionable error state identifies the local API dependency                   | NOT TESTED |
| C. Admin            | Open admin dashboard, claims, bookings, AI control                  | Navigation and screens render; placeholder data is visibly identified        | NOT TESTED |
| C. Admin            | Attempt an admin action without auth                                | Access is not treated as authenticated production access                     | NOT TESTED |
| D. Partner          | Open partner dashboard, claim, listings, booking inbox              | Screens render and no navigation target is dead                              | NOT TESTED |
| D. Partner          | Submit a claim with an invalid file type/short reason               | Inline validation prevents submission                                        | NOT TESTED |
| E. Android Emulator | Start Flutter with `API_BASE_URL=http://10.0.2.2:<BACKEND_PORT>`    | App reaches the local backend without using localhost inside Android         | NOT TESTED |
| E. Android Emulator | Open Explore and toggle list/map                                    | Content and empty/error states are usable                                    | NOT TESTED |
| F. Physical Android | Start Flutter with `API_BASE_URL=http://<PC-LAN-IP>:<BACKEND_PORT>` | Device reaches the LAN-bound backend; no personal IP is hardcoded            | NOT TESTED |
| G. AI               | Fill planner destination/dates/travelers/budget/preferences         | Validation prevents invalid dates and traveler counts                        | NOT TESTED |
| G. AI               | Generate itinerary with backend running                             | Generated days/items show catalog source/freshness                           | NOT TESTED |
| G. AI               | Remove an itinerary item, reload itinerary                          | Removal persists in session draft                                            | NOT TESTED |
| G. AI               | Save itinerary                                                      | Backend trip-create request succeeds and confirmation is shown               | NOT TESTED |
| H. Maps             | Open Explore marker surface                                         | Catalog positions are represented and provider limitation is clear           | NOT TESTED |
| H. Maps             | Test location permission/GPS-off path where available               | Permission/timeout recovery is understandable                                | NOT TESTED |
| I. Weather          | Call weather endpoint for a valid date/coordinate                   | Response includes cache/freshness/source state                               | NOT TESTED |
| I. Weather          | Remove provider key or force provider failure                       | Demo/stale/error behavior is explicit and not presented as live data         | NOT TESTED |
| I. Weather          | Open Admin Weather Provider settings with an authorized Admin       | Current config and provider status load without exposing credentials         | NOT TESTED |
| I. Weather          | Switch active provider and save                                     | Selection persists after backend restart; traveler response stays normalized | NOT TESTED |
| I. Weather          | Enable fallback and make the active provider unavailable            | Backend uses fallback and reports `fallbackUsed` without fake success        | NOT TESTED |
| J. Accommodation    | Check a bookable room date range                                    | Availability returns nights, units, price, and availability                  | NOT TESTED |
| J. Accommodation    | Try an over-capacity range                                          | Booking is rejected without reducing inventory incorrectly                   | NOT TESTED |
| K. Booking          | Create with an Idempotency-Key, repeat same request                 | Same booking is replayed; no duplicate is created                            | NOT TESTED |
| K. Booking          | Use mock payment success then confirm                               | Booking transitions only through backend state transitions                   | NOT TESTED |
| K. Booking          | Cancel pending/confirmed booking                                    | Correct cancellation state and hold release are shown                        | NOT TESTED |
| L. Community        | Load feed, like, follow, comment, report                            | Backend-backed actions return a result when API integration is wired         | NOT TESTED |
| L. Community        | Refresh the feed                                                    | State persistence matches the documented persistence boundary                | NOT TESTED |
| M. Authentication   | Configure Firebase client/Admin credentials in ignored files        | Login/session provisioning succeeds without logging tokens                   | NOT TESTED |
| M. Authentication   | Refresh after login and logout                                      | Session persistence and logout behavior are correct                          | NOT TESTED |
| M. Authentication   | Call a protected endpoint without a token                           | Request is rejected and no private data is returned                          | NOT TESTED |

## Mobile API configuration

- Android emulator: use the default `API_BASE_URL=http://10.0.2.2:3000`.
- Physical Android device: run with `--dart-define=API_BASE_URL=http://<PC-LAN-IP>:3000`; do not commit a machine-specific IP.
- Mobile Explore should show loading, backend catalog data, an empty state, or a retryable error; it must not silently fall back to fake data.
