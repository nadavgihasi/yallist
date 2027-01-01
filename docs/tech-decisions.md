# Tech decisions

Decisions made so far for the group-trip app. Where this file and [SPEC.md](SPEC.md) disagree, this file wins (see [Resolved conflicts with SPEC](#resolved-conflicts-with-spec-2026-10-24)).

## Product context

- Group trips, Israel-first: shared bring list, shared buy list, cost split. Later: help choosing a place.
- Anyone in a trip can add and delete items. Each member is one person, not a household.
- Design should look very modern. UI is Hebrew and right-to-left first.
- App name not final. Shortlist: Yallist, Mi Mevi, Packmates. Earlier prototypes used the placeholder "עליי".
- Code license: people must not be able to use or fork the code, but should be able to open pull requests. So no MIT/Apache; this needs a source-available license.

## Resolved conflicts with SPEC (2026-10-24)

| Topic      | SPEC.md said                                                | Decision                                                                                                                                                                                                                                                                                                                                                 |
| ---------- | ----------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Backend    | Supabase (RLS, triggers, pg_cron, Realtime, Edge Functions) | **Hono on Lambda + Aurora DSQL + SST.** RLS and `SECURITY DEFINER` RPCs become authorization checks and transactional handlers in the API. Activity rows are written in the same transaction as the change. Scheduled jobs (day-before reminder) will run on EventBridge Scheduler; none are built yet ([notifications](specs/notifications/README.md)). |
| Cost split | Equal among each expense's participants, with exclusions    | **Same as SPEC.** The earlier "organizer picks equal or by shares" idea is dropped. A setting per trip, off by default, weighs each person by who comes with them.                                                                                                                                                                                       |
| Sign-in    | Anonymous join by link + Google + Apple                     | **Anonymous + Google now; Apple added when iOS ships** (App Store rules require it then).                                                                                                                                                                                                                                                                |
| Realtime   | Realtime sync on the trip screen                            | **Same as SPEC: realtime in v1.** Transport: AppSync Events, see below.                                                                                                                                                                                                                                                                                  |
| Platforms  | iOS, Android and web from Phase 0                           | **Android + web first, iOS later.** iPhone users use the web version until then.                                                                                                                                                                                                                                                                         |

## Language

- TypeScript only, everywhere: app, backend and infrastructure.

## Client

- Expo (React Native) with Expo Router: one codebase for Android, iOS and web. Expo SDK 58, React Native 0.88, web via react-native-web.
- The web version matters: people open invite links from WhatsApp without the app installed.
- Data fetching: TanStack Query with a persisted cache and optimistic updates, so the app works with weak reception at campsites.
- The `expo-router` plugin is set to `asyncRoutes: false` so the web export is a single bundle.

## No paid Expo services (EAS)

- Builds: local (Gradle for Android; a Mac for iOS later) or GitHub Actions.
- Store upload: Play Console by hand, or Fastlane.
- Over-the-air updates: Hot Updater, self-hosted on S3 + CloudFront / Lambda@Edge.
- Push notifications: straight to Firebase Cloud Messaging (FCM HTTP v1) from our Lambda, with the device's own FCM token. Expo's push service needs an Expo project ID and only passes messages on to FCM, so it's skipped. `expo-notifications` (a local library, no Expo account) still asks for permission, gets the token and handles taps. AppSync Events only reaches an open app, so it keeps the bell live but can't wake a closed one.

## Maps

- The meetup point is picked on a Leaflet map with OpenStreetMap tiles, and found by name with OpenStreetMap's Nominatim. Neither needs an API key or billing, unlike Google Maps.
- "המיקום שלי" uses `expo-location`: the browser's geolocation on web; on Android, the location permission while the app is in use (never in the background), asked for on the first press.
- One map page (`apps/mobile/src/features/trip/map/mapHtml.ts`) runs in a sandboxed iframe on web and in `react-native-webview` on Android. Leaflet loads from unpkg, pinned by its integrity hash.
- OpenStreetMap's usage policies apply: credit on the map, the app named in the user agent on Android, and searches only when the user asks (no search-as-you-type). Heavy use would need a paid tile and search provider.
- Navigation stays in Waze and Google Maps: the trip's buttons open the picked point there.

## Backend

- API: Hono on AWS Lambda.
- Zod validates requests in the API routes (`apps/api/src/routes`); the app gets request and response types from them through Hono's typed RPC client (`hc`). Domain rules shared by the API and the app (coverage, claim caps, money, phone numbers) live in `@yallist/domain`.
- Web hosting: static Expo web export on S3 + CloudFront.
- Infrastructure as code: SST, in [infra/](../infra) ([deploy.md](deploy.md)). Production in eu-central-1 (Frankfurt), dev in us-east-2.

## Database

- Aurora DSQL: Postgres-compatible, billed per request, $0 when idle. Free tier is 100K DPUs + 1 GB per month, permanently.
- ORM: Drizzle over `postgres` (postgres.js), through `drizzle-orm/postgres-js` ([client.ts](../apps/api/src/db/client.ts)). On DSQL the password is a short-lived IAM auth token from `@aws-sdk/dsql-signer`; with `DATABASE_URL` set it is plain Postgres.
- Write conflicts are retried by our own code: `transact` runs a handler's transaction and `withRetry` runs it again with backoff on a conflict, a few times at most ([tx.ts](../apps/api/src/db/tx.ts)).
- Lambda runs outside a VPC, so no NAT gateway is needed.
- Constraints:
  - DSQL rejects conflicting concurrent writes, so writes need retries.
  - No triggers or extensions.
  - Max 3,000 rows changed per transaction (cascading foreign-key actions count too). One DDL statement per transaction, never mixed with DML.
  - Foreign keys, JSONB, identity columns and sequences are supported. Enum types are not (no `CREATE TYPE`); use text with a `CHECK`.
  - No local emulator: tests run against Postgres in Docker, staying within DSQL's subset.
- Store money as integer agorot.
- Rejected:
  - Aurora Serverless v2: slow cold resumes; no Data API in the Tel Aviv region, which forces a VPC and a NAT gateway.
  - DynamoDB: kept only as a fallback.

## Observability

- **Sentry**: errors and traces from the app (web and Android) and the API, on the free plan. Built in #101 (2026-10-26), full tracing in #160. Chosen for its Expo crash debugging (source maps for Hermes, no EAS needed). New Relic was the alternative; its React Native agent on Expo SDK 58 was never verified.
- CloudWatch alarms cover the AWS side. Both reach one Telegram chat ([deploy.md](deploy.md#monitoring)).
- Code: [apps/api/src/sentry.ts](../apps/api/src/sentry.ts), [apps/mobile/src/lib/sentry.ts](../apps/mobile/src/lib/sentry.ts) and `sentry.web.ts`.

## Cost targets

- Android + web launch: Google Play $25 once, then about $1–3/month at 100 users.
- 10K users: about $2–3/month typical, $15–20/month in a heavy month.
- Using Lambda Function URLs behind CloudFront instead of API Gateway lowers this further.

## Decided 2026-10-24 (Phase 1)

- **Realtime transport:** AppSync Events. The API publishes a "trip changed" event to a per-trip channel after each write. Clients refetch that trip, mark the home list stale, and skip events their own writes caused (#229; details in [deploy.md](deploy.md#realtime)).
- **Auth library:** Better Auth, with the anonymous plugin and Google. Users live in our own database. It uses bearer tokens, because the API and the web app are on different domains.
- **API entry point:** API Gateway HTTP API in front of the Hono Lambda.

## Decided 2026-10-25 (UI tests)

- **UI tests:** Maestro, one set of YAML flows for web, Android and iOS, finding elements by testID. Web runs on every PR against the local API on a fresh database; native runs are planned. Chosen over Playwright + a native tool (every flow written twice), Detox (no web) and Appium (slow, flaky). Maestro's web support is beta. See [plans/ui-tests.md](plans/ui-tests.md).

## Decided 2026-12-28 (creating once)

- **Sending a create again adds nothing.** With a weak signal the app can lose the answer after the API saved. The app gives each new expense, payment and trip a random id, which becomes the row's primary key. A repeat by the same person gets the stored row, even if its body differs; a deleted expense or payment isn't added back (410), but a deleted trip leaves no trace, so it is; anyone else's id is refused (409). A finish of a shopping run repeated by the same person with the same amount gets its expense. Requests without an id (older builds) work as before; new items and categories have none yet.

## Open decisions

- **License:** which source-available license.
- **App name and domain**, and when to add iOS.
- Plus the open questions in [SPEC §12](SPEC.md#12-open-questions).
