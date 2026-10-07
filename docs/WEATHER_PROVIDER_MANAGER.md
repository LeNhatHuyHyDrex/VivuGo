# VivuGo Weather Provider Manager

## Supported providers

- `OPEN_METEO` — default for local development; no API key required.
- `WEATHER_API` — optional secondary provider; requires backend-only `WEATHER_API_KEY`.

Clients call only `GET /v1/weather?lat=...&lng=...&date=YYYY-MM-DD`. They never call provider APIs directly.

## Client panels

Traveler clients render the backend response with explicit states, never as live data when it is not:

- Web: `web/src/components/weather/weather-panel.tsx` (used on the place and accommodation detail pages) shows loading, error + retry, `STALE`, `fallbackUsed`, provider/source, timezone and cache-hit.
- Mobile: `mobile/lib/weather_panel.dart` (opened from the Explore item detail sheet) renders the same states.

## Selection and fallback

Default configuration:

```text
activeProvider=OPEN_METEO
fallbackEnabled=true
fallbackProvider=WEATHER_API
```

The configuration is stored as JSON under `system_settings.key = weather.provider.config`. No new database table or migration is required. If the row or database is unavailable, the backend uses the environment/default configuration; saving still requires a working database.

Fallback is attempted only for provider/network/response failures. Invalid coordinates or dates return a validation error without calling a fallback provider. Cache keys include active provider, fallback state, fallback provider, coordinates, and date.

## Environment variables

```dotenv
WEATHER_PROVIDER=OPEN_METEO
WEATHER_FALLBACK_ENABLED=true
WEATHER_FALLBACK_PROVIDER=WEATHER_API
OPEN_METEO_BASE_URL=https://api.open-meteo.com/v1
WEATHER_API_BASE_URL=https://api.weatherapi.com/v1
WEATHER_API_KEY=
WEATHER_TIMEOUT_MS=8000
```

`WEATHER_API_KEY` is server-only. Never prefix it with `NEXT_PUBLIC_`, put it in Flutter configuration, return it from an API, or display it in Admin.

## Admin

UI: `http://localhost:3002/weather-settings`

Protected backend routes:

- `GET /v1/admin/weather/config`
- `PATCH /v1/admin/weather/config`
- `GET /v1/admin/weather/status?lat=16.0544&lng=108.2022`
- `POST /v1/admin/weather/providers/:provider/test`

Configuration changes require `settings.manage.global`; health/status operations require `integration.read.global`. All routes require a valid Firebase bearer token. The current Admin frontend cannot complete these calls until the existing Firebase Admin login/session blocker is resolved.

## Local tests

```powershell
npm.cmd run backend:test
npm.cmd run backend:build
```

With the backend running:

```powershell
Invoke-RestMethod 'http://localhost:3000/v1/weather?lat=16.0544&lng=108.2022&date=YYYY-MM-DD'
```

The AI tool `POST /v1/ai/tools/weather.get` uses `WeatherService`, so Admin provider changes apply to AI without provider-specific AI code.
