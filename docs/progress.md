# Giftfold build status

This checklist tracks the three team specs in `awh/` (written under the original name FrostSwap). It describes what is implemented in the repository today, how it works, and what remains. Local checks and deployed acceptance are separate milestones: a block is only done when its acceptance criteria pass on the deployed stage.

Snapshot: `main` at `9c9a8fc`, audited 2026-12-20.

Status labels:

- **Done (code)** — implemented and covered by local source checks as noted; deployed acceptance still required.
- **Partial** — the main path exists but a listed gap or acceptance check remains.
- **Alternative** — implemented in a different way than the optional block described.
- **Not started** — no code yet.

## Status overview

| Block | Tier | Status | Implemented | Remaining |
| --- | --- | --- | --- | --- |
| B0 Foundations and verification | P0 | Done (code) | SAM stack, Node 24 Lambda, DynamoDB and GSI1, S3, Cognito, JWT HTTP API, health route, CI deploy workflow | Deploy SAM in Mumbai, connect Amplify HTTPS, confirm credits, set OpenRouter and demo parameters, verify deployed health and 401 |
| B1 Auth and campus gate | P0 | Done (code) | Campus suffix gate, demo whitelist auto-confirm, Cognito signup/verify/reset UI, verified JWT claims | Verify email delivery, judge login and deployed 401 |
| B2 Profile, wishlist and tagging | P0 | Done (code) | 18+ gate, category presets, 3-4 gifts, OpenRouter tagging with checked JSON and deterministic fallback, sparse GSI1 keys | Verify real OpenRouter output and failure handling on the deployed stage |
| B3 Deck, swipe and match | P0 | Done (code) | Campus/budget filtering, similarity-first ordering, swipe gestures and buttons, transactional mutual match, match pointers, icebreaker | Verify two signed-in browsers on the deployed stage |
| B4 Private chat | P0 | Done (code) | Participant authorization, plain-text messages, 2-second message polling, OpenRouter icebreaker and fallback | Verify cross-browser delivery on Amplify HTTPS |
| B5 Meetup lock | P0 | Partial | Preset venues, revisioned draft, mutual confirmation, immutable lock venue, HMAC lock, retryable workflow start | Add safety banner to the picker; rehearse two accounts on the deployed stage |
| B6 Judge access | P0 | Partial | Re-runnable six-account seed, three index tiers, two pre-made matches, demo stage flags | Seed profiles need `vibe`; pass demo/OpenRouter params in CI; document judge logins |
| B7 Submission | P0 | Partial | README, architecture, deployment guides, submission run sheet, progress report | Live link, under-3-minute video, student verification, submit once per team |
| B8 Trust engine | P1 | Done (code) | Standard Step Functions workflow, evaluate/apply/finalize, idempotent transactions, reputation and GSI1 updates, 15-second demo | Verify execution graph and 15-second demo on the deployed stage |
| B9 Presence check-in | P1 | Done (code) | One-shot geolocation, Haversine radius, 15-minute opening window, distance feedback, env-guarded demo bypass, no coordinate storage | Verify within and outside radius on real phones |
| B10 QR handoff | P1 | Done (code) | Rotating HMAC with current/previous bucket, single-scan default, `timingSafeEqual`, QR display, camera scanner and pasted-code fallback | Verify two real phones over HTTPS and configure verify-route throttling |
| B11 Safety | P1 | Done (code) | Block, report, unmatch, private reports, lock cancellation, privacy copy, hidden public age | Verify workflow cancellation and private reports on the deployed stage |
| B12 Budget confirmation | P1 | Done (code) | Inferred tier in onboarding, authenticated `PATCH /profile/budget`, GSI1 update, six labels mapped to three index tiers | Verify discovery updates after a tier change against the live GSI |
| B13 Live map and search | P2 | Done (code) | Places search, MapLibre map with draggable pin, OpenStreetMap fallback link, preset spots | Verify Places availability/storage terms and two-account flow on the deployed stage |
| B14 Wishlist images | P2 | Alternative | Private selfie and meetup keepsakes use presigned S3 uploads; public wishlist item images not built | Decide whether public wishlist photos and moderation are needed |
| B15 Titan similarity | P2 | Alternative | Deterministic weighted similarity derived from private vibe and wishlist categories, used in deck ordering | Evaluate ranking with a larger same-tier pool; Titan embeddings are not used |
| B16 Reminders | P2 | Not started | None | Team must choose reminder timing and channel |
| B17 Appeals | P2 | Not started | None | Team must define appeal and score-reversal rules |
| B18 Moderation view | P2 | Not started | None | Team must define administrator access to stored reports |

## Shared implementation

- **Backend** (`backend/src`): TypeScript bundled with esbuild into `dist/`. `api.ts` handles all HTTP routes; `signup.ts` is the Cognito Pre-SignUp trigger; `workflow.ts` is the Step Functions task handler. `store.ts` owns DynamoDB keys and transactions, `validation.ts` holds zod schemas, `contracts.ts` holds shared types, and `trust.ts` owns distance, QR and reputation rules. Supporting modules are `ai.ts`, `vibe.ts`, `selfie.ts`, `keepsakes.ts` and `places.ts`.
- **Frontend** (`frontend/src`): React 18, Vite, TypeScript, React Router, Amplify Auth v6, MapLibre GL, `html5-qrcode`, `lucide-react` and `zod`. The active app talks to the API with a Cognito JWT; when `VITE_API_URL` is not configured it falls back to a localStorage preview store.
- **Infrastructure** (`backend/template.yaml`): SAM template deploying the DynamoDB table and GSI1, the private S3 bucket, the Cognito pool and pre-signup trigger, the JWT-protected HTTP API, the route Lambda, the trust task Lambda and the Standard state machine with CloudWatch logging.
- **Deploy** (`.github/workflows/deploy-backend.yml`): manual workflow that runs backend checks, tests and build, then `sam deploy` to `frostswap` in `ap-south-1` and checks `/health`. It currently overrides only `FrontendOrigin`.

## Block details

### B0 Foundations and verification — Done (code)

**Implemented:** SAM stack in `backend/template.yaml`:

- `Table` (`FrostSwapTable`): on-demand DynamoDB with `PK`/`SK` and `GSI1` (`GSI1PK`/`GSI1SK`, projection ALL), retained on delete.
- `Selfies`: S3 bucket with AES256 encryption, all public access blocked, bucket-owner ownership and CORS for the frontend origin/localhost.
- `Pool` and `PoolClient`: email login, auto-verified email, Pre-SignUp trigger, SRP and refresh auth flows.
- `Api`: HTTP API with CORS and a default Cognito JWT authorizer; `/health` is public.
- `Routes`: Node.js 24 Lambda with table, bucket, AI, demo and workflow environment variables and scoped DynamoDB, S3, Step Functions and Places permissions.
- `TrustTasks`: Node.js 24 Lambda with read/update access to the table.
- `SwapLogs` and `SwapWorkflow`: Standard state machine with `workflow.asl.json`, all-level logging and execution data excluded.
- Outputs: `ApiUrl`, `UserPoolId`, `UserPoolClientId`.

**How it works:** `api.ts` rejects missing/invalid `sub` claims and unverified emails with 401 before routing. Body size is limited to 8 KB and JSON parsing errors return 400. The health route returns `{ "status": "ok" }` without a JWT. Local tests in `foundation.test.ts` cover public health, protected profile requests, verified claims and under-18 rejection.

**Remaining:** Deploy the stack and Amplify app, confirm AWS credits, configure `OpenRouterApiKey`, `OpenRouterModel`, `DemoModeEnabled`, `AllowDemoBypass`, `DemoEmailWhitelist` and `RequireBothQrDirections` as needed, and verify the real deployed `ApiUrl/health` plus a 401 on a protected route. Update the deploy workflow or document manual parameters for the values it does not pass today.

### B1 Auth and campus gate — Done (code)

**Implemented:** `signup.ts` exports `emailDomain`, `campusIdentity` and the Pre-SignUp handler. It lowercases the email, accepts only domains ending with an entry in `ALLOWED_EMAIL_SUFFIXES` (default `.ac.in,.edu`) at a dot boundary, and auto-confirms/auto-verifies emails or domains listed in `DEMO_EMAIL_WHITELIST`. Invalid domains throw a clear error. `frontend/src/auth.tsx` uses Amplify Auth v6 for sign-up, confirmation code resend/confirm, sign-in (including `CONFIRM_SIGN_UP` and `RESET_PASSWORD` next steps), password reset and password confirmation. When no API is configured, `auth.tsx` uses the local preview sign-in.

**How it works:** Cognito enforces the campus gate at sign-up. API Gateway validates the Cognito JWT, and `api.ts` additionally checks that `sub` is a GUID, the email has an accepted campus domain and `email_verified` is true. The profile campus is derived server-side from the JWT email domain, never from client input.

**Remaining:** Verify real email delivery, the whitelisted judge login and the deployed 401 response.

### B2 Profile, wishlist and tagging — Done (code)

**Implemented:** `PUT /profile`, `GET /profile`, `GET /profile/vibe` and `PUT /profile/vibe` in `api.ts`; zod schemas in `validation.ts`.

- `profileInput`: 3-4 wishlist items; each item has a 1-60 character name and a category from `BOOKS, STATIONERY, SNACKS, TECH, WINTERWEAR, BEAUTY, GAMES, DECOR, OTHER`. Optional age, optional private vibe, optional public tags (3-5 unique tags).
- Age must be an integer 18-100; under 18 returns `403 UNDER_AGE`. New profiles require a complete vibe (`version: 1`, five integer answers 1-5, 1-8 unique hobbies) or return `400 VIBE_REQUIRED`.
- Saves write the profile at `PK=USER#<sub>, SK=PROFILE` with an optimistic `updatedAt` condition, `onboardingComplete: true`, and sparse GSI1 keys: `GSI1PK=CAMPUS#<campus>#TIER#<budgetGroup>`, `GSI1SK=REP#<4-digit score>#<userId>`.
- `GET /profile` and the write response use `publicProfile`: wishlist, vibe tags, budget tier, surprise ideas, reputation, verified swap count, fallback flag and `vibeComplete`. Age, email, campus, raw vibe answers/hobbies and features are omitted.
- `GET /profile/vibe` returns only the caller's stored `vibe` and `vibeTags`. `PUT /profile/vibe` validates edits, regenerates features/tags when answers, hobbies or wishlist changed, and preserves an explicit budget tier.

**How it works:** `ai.ts` sends a chat completion request to OpenRouter (`https://openrouter.ai/api/v1/chat/completions`) with `OPENROUTER_API_KEY`, model `OPENROUTER_MODEL` (default `openrouter/free`), a 6-second timeout and `response_format: { type: "json_object" }` for JSON prompts. `generateVibe` asks for `hobbyCategories` and `wishlistCategories` from a fixed taxonomy, 3-5 vibe tags, a budget tier and three surprise gift ideas; the response is parsed as strict zod JSON. On missing key, timeout, HTTP error or invalid JSON it falls back to deterministic keyword classification (`vibe.ts`), tags from the derived categories plus `thoughtful`, `cozy`, `curious`, budget `300_700`, fixed surprise ideas and `aiFallback: true`. The older `tagWishlist` helper remains exported and tested for the original contract but the profile routes use `generateVibe`.

**Budget model:** `contracts.ts` defines six labels (`UNDER_300`, `300_700`, `700_1000`, `1000_1500`, `1500_PLUS`, `700_PLUS`). `budgetGroup` folds them to three index tiers (`UNDER_300`, `300_700`, `700_PLUS`) used for GSI1 and compatibility; `compatibleBudgets` accepts the same tier or the same group.

**Remaining:** Verify a real OpenRouter response and a forced failure/fallback on the deployed stage. Confirm the privacy wording for the owner-only age field in `/profile/details` (see "Added beyond the awh plan").

### B3 Deck, swipe and match — Done (code)

**Implemented:** `GET /deck?limit=1..10` (default 10), `POST /swipes` and `GET /matches`.

- Deck queries GSI1 for the caller's campus and budget group, excludes self, swiped users (`SWIPE#`), existing matches (`MATCH#` pointers), blocked users in either direction (`BLOCK#` and `BLOCKEDBY#`), and requires the candidate to have a complete vibe and compatible budget.
- Candidates are sorted by `compare`: similarity score first, then `priorityBoost`, then `repScore` descending, then `userId`. Cards include wishlist, vibe tags, reputation, `verifiedSwapper` and up to two `sharedInterests` explanations derived from shared vibe tags or wishlist categories. Age, email and private vibe answers are never included.
- `POST /swipes` gates both deck and swipe routes with `complete(profile)` (`403 VIBE_REQUIRED` until vibe onboarding is complete). A swipe is stored with `PK=USER#<actor>, SK=SWIPE#<target>` using a conditional put so repeating the same direction is idempotent and a conflicting direction returns `409 ALREADY_SWIPED`.
- On a right swipe with a reciprocal right swipe, `createMatch` runs a transaction that clears `priorityBoost` on both profiles, condition-checks that neither user has blocked the other, creates `MATCH#<sortedIds>/META` only if absent, and creates the two per-user match pointers. The match ID is the two sorted user IDs joined by `_`, preventing duplicates. The icebreaker is generated after the transaction and stored on the match; failures use the static fallback. Closed matches (`BLOCKED`, `UNMATCHED`) are not returned as new matches.

**How it works:** `store.deck` filters and sorts in code after querying GSI1 in descending index order; `store.saveSwipe` and `store.reciprocal` implement the mutual-like check; `store.createMatch` retries transaction conflicts and uses condition expressions for idempotency. `vibe.ts` computes similarity: `0.4` from the five answer scales (normalized), `0.35` from hobby-category overlap and `0.25` from wishlist-category overlap.

**Remaining:** Verify the two-browser deck → match flow on the deployed stage. Make sure seeded demo accounts have `vibe` so they can swipe (see B6).

### B4 Private chat — Done (code)

**Implemented:** `GET /matches`, `GET /matches/{id}/messages?after=<cursor>` and `POST /matches/{id}/messages`. The chat routes verify the caller is `userA` or `userB` and the match is not closed. Message sends accept only `{ type: "TEXT", body }` with 1-1000 characters; messages are appended transactionally with a condition that the match is still open, using `MSG#<isoTimestamp>#<uuid>` keys. `GET /matches` reads the caller's match pointers, returns the peer's public card, status, icebreaker and active lock, excludes closed matches and sorts newest first. The frontend `chat.tsx` polls messages every 2 seconds and partner details every 5 seconds while the thread is open, and renders message text as plain text.

**How it works:** match pointers keep the match list cheap; the thread query is `PK=MATCH#<id>` with an `MSG#` prefix and optional exclusive start key. Icebreakers come from `ai.ts` with a 240-character limit and static fallback.

**Remaining:** Verify cross-browser delivery on Amplify HTTPS. The spec suggested 3-second polling; the implementation uses 2 seconds for messages.

### B5 Meetup lock — Partial

**Implemented:** `spots.json` preset venues (including BIT Canteen, Nescafé and the Airport Road café; the first entry also supplies the campus reference point). Routes: `GET/PATCH /matches/{id}/meetup`, `POST /matches/{id}/meetup/reject` and `POST /matches/{id}/meetup/confirm`.

- The draft lives on the match as `meetup` with spot, future `meetupTime`, `revision`, `userAConfirmed`, `userBConfirmed` and `demoMode`.
- `PATCH` checks the revision, rejects past times, only honors `demoMode` when `DEMO_MODE_ENABLED=true`, increments the revision, clears both confirmations and writes a system `MEETUP` event message.
- `reject` resets the draft to the campus reference with a new revision and writes a `REJECTED` event.
- `confirm` marks the caller's side. When both sides have confirmed the same revision and a future time exists, a transaction creates the lock (`LOCK#<uuid>/META`) with copied venue fields, a random 32-byte `hmacSecret`, `evaluateAt`, demo mode, a 150 m radius and `status=LOCKED`; the match and both match pointers become `LOCKED` with `activeLockId`.
- After the lock is created, `startWorkflow` starts a Standard execution named `swap-<lockId>` (idempotent on repeated calls), stores `executionArn` conditionally and stops the execution if the lock was cancelled in the meantime.
- Venue fields are immutable after lock creation.

**How it works:** `store.ts` uses conditional updates on revision and the peer's confirmation flag, plus transactions for lock creation. `trust.ts` computes evaluation time: meetup time plus 30 minutes normally, or now plus 15 seconds in demo mode. The frontend exposes the meetup editor through matches and chat, with a MapLibre/OpenStreetMap picker and time input.

**Remaining:** The spec's safety banner ("Meet safely: pick a well-lit public spot...") is not rendered in the proposal picker; general safety copy exists only in legal/guide and shared meetup text. Add the banner. Rehearse two accounts with the approved venue and exact meeting point on the deployed stage. Verify retry behavior and the StartExecution result on AWS.

### B6 Judge access and seed data — Partial

**Implemented:** `backend/scripts/seed.ts` requires `FROSTSWAP_SEED_DEMO=true`, `DEMO_USER_POOL_ID`, `DEMO_EMAIL_DOMAIN` and `DEMO_ACCOUNT_PASSWORD`. It is re-runnable: it looks up each of six accounts (`frostswap-demo-1..6@<domain>`), creates missing Cognito users with suppressed messages and a permanent password, builds six wishlist sets across categories and budgets, seeds `vibeTags`, reputation (`100 + 5 * index`), verified swaps for later accounts and tiers, and creates two pre-made `CHATTING` matches (accounts 3-4 and 5-6) with an icebreaker. Existing profile records are reused rather than overwritten.

**Gap:** Seeded profiles do not set `vibe`. Since deck and swipe require `complete(profile)`, seeded demo users currently receive `403 VIBE_REQUIRED` on `GET /deck` and `POST /swipes` until they complete vibe onboarding through the UI or API. Pre-made matches, chat, meetup and lock flows remain usable. The seed also does not populate AI `features`.

**Remaining:** Add a complete `vibe` object (and sensible `features`/`vibeTags`) to seed profiles before calling `saveProfile`, re-run the seed and verify a fresh judge account can complete the core loop unaided. Pass `DemoModeEnabled`, `AllowDemoBypass`, `DemoEmailWhitelist` and the OpenRouter parameters in the deploy workflow or document the manual override. Confirm the README documents demo logins and labels these as demo accounts.

### B7 Submission package — Partial

**Implemented:** root `README.md` (product summary, flows, architecture, build/verify commands, AWS deployment checks), `backend/README.md`, `frontend/README.md`, `docs/submission.md` run sheet and this progress report. The progress report is being updated to match the current code.

**Remaining:** Record and publish an under-three-minute demo video, add the live link, make sure all teammates complete student verification on AWS Builder Center, and submit once per team before the deadline. Update the root README lines that were stale and correct the remaining doc references (see "Yet to do"). Re-check the README command list after the seed/vibe fix.

### B8 Trust engine — Done (code)

**Implemented:** `backend/workflow.asl.json` defines a Standard Step Functions workflow:

1. `WaitUntilEvaluate` waits until `$.evaluateAt`.
2. `EvaluateLock` calls the `TrustTasks` Lambda with `action: evaluate`.
3. `ChooseOutcome` branches on `$.evaluation.outcome`: `VERIFIED_SWAP`, `ONE_SIDED_GHOST`, `MUTUAL_FLAKE`, `BOTH_PRESENT_NO_QR`, `CANCELLED` to `Done`, or `InvalidOutcome` to `Fail`.
4. Each outcome branch calls `action: apply`, then `FinalizeLock` calls `action: finalize`, then `Done`. Tasks retry on `States.TaskFailed` with backoff.
5. `workflow.ts` returns `CANCELLED` for missing/cancelled locks, `lockOutcome(lock)` for evaluate, and `resolveLock(lockId)` for apply.

`trust.ts` implements the outcome and reputation matrix:

- `VERIFIED_SWAP`: both +10 and `verifiedSwaps +1`.
- `ONE_SIDED_GHOST`: the non-present user gets -25; the checked-in user gets +5 and `priorityBoost = true`.
- `MUTUAL_FLAKE`: both -5.
- `BOTH_PRESENT_NO_QR`: no change.
- Reputation floor is `0`; QR verification takes precedence over presence checks.

`store.resolveLock` performs one transaction: condition-checks the lock snapshot, updates both profiles' `repScore`, `verifiedSwaps`, `priorityBoost` and `GSI1SK` only when the old score/update timestamp match, sets the lock status/outcome, and updates the match and both match pointers (`COMPLETED` for verified/both-present, `GHOSTED` for ghost/flake). Repeating resolution is safe because the lock is no longer `LOCKED`.

**How it works:** evaluation time is stored when the lock is created (`meetupTime + 30 minutes`, or `now + 15 seconds` in demo mode). `SwapWorkflow` has ALL logging with execution data excluded. `TrustTasks` has least-privilege `GetItem`/`UpdateItem` access to the table.

**Remaining:** Verify the green execution graph and the 15-second demo on the deployed stage, and confirm retries cannot double-apply. The local integration test that exercises resolution is skipped unless a DynamoDB endpoint is supplied.

### B9 Presence check-in — Done (code)

**Implemented:** `POST /locks/{id}/checkin` with body `{ lat, lng, demoBypassLocation? }` and `GET /locks/{id}`. The caller must be a participant and the lock must be `LOCKED`. Check-in opens 15 minutes before `meetupTime` and closes at `evaluateAt`; in demo mode the opening check is skipped. Distance uses the Haversine formula with the lock's venue coordinates and the lock's 150 m radius. Out-of-range returns `403 OUT_OF_RANGE` with rounded distance and venue name. `demoBypassLocation` works only when the lock is a demo lock and `ALLOW_DEMO_BYPASS=true`. Check-in writes only the boolean checked-in flag and timestamp (via `if_not_exists`), is idempotent, and returns the lock view. Coordinates are never persisted, logged or returned.

**How it works:** `trust.ts` holds `checkInOpen`, `distanceMeters` and `evaluate`; `store.recordCheckIn` uses a conditional update bounded by the evaluation time. The lock view omits `hmacSecret` and coordinates.

**Remaining:** Test actual within/outside radius on real phones at the venue, inspect stage logs and table items for coordinate leakage, and verify the bypass is rejected when the env flag is false. Update the old progress wording (it previously said the radius default is 150 m, which still matches).

### B10 QR handoff — Done (code)

**Implemented:** `GET /locks/{id}/qr` and `POST /locks/{id}/verify-qr` (body `presenterId`, 64-hex `token`). QR tokens are HMAC-SHA256 over `<lockId>.<presenterId>.<bucket>` using the lock's secret; the bucket is `floor(seconds / 60)` and the response includes remaining seconds. Verification checks the caller and lock, requires `presenterId` to be the other participant, recomputes the current and previous bucket and compares with `timingSafeEqual` after a length check. Scans set the directional scan flag and set `qrVerified` on the first valid single scan by default, or only after both directions when `QR_REQUIRES_BOTH_DIRECTIONS=true`. Invalid tokens return `403 INVALID_QR`. The lock must be inside the check-in window (except demo mode).

**How it works:** the frontend `meetup.tsx` displays a QR generated by the vendored encoder, refreshes before expiry, scans with `html5-qrcode` (dynamic import) and accepts a pasted JSON payload as a fallback. The 60-second bucket, previous-bucket tolerance and timing-safe comparison cover clock skew and replay windows.

**Remaining:** Verify two real phones over HTTPS, confirm scanning your own QR fails and that an older bucket is rejected, configure throttling on the verify route on the judge stage, and verify the scanner import works in the production Vite build (it uses a relative `node_modules` import).

### B11 Safety — Done (code)

**Implemented:** `POST /blocks`, `POST /reports`, `POST /matches/{id}/unmatch` and the `SafetyActions` UI in `frontend/src/safety.tsx`.

- Block checks same campus and not self, writes `BLOCK#<target>` and the mirrored `BLOCKEDBY#<actor>` items, and closes any shared match as `BLOCKED`. If the match has an active lock, the transaction sets it `CANCELLED`; the caller stops the Step Functions execution. No reputation change is applied.
- Reports validate the reported user, optional match ownership and reason (`HARASSMENT`, `ROMANTIC_PRESSURE`, `UNSAFE_MEETUP`, `FAKE_PROFILE`, `OTHER`) plus optional details up to 500 characters. Reports are stored privately at `REPORT#<uuid>/META` with `status=OPEN`; the reported user sees nothing and no penalty is applied.
- Unmatch records `UNMATCH#<actor>` idempotently, updates the match and pointers to `UNMATCHED`, cancels an active lock and stops its workflow, with optional block/report and no score change. Chat and match access are rejected for closed matches.
- Public profile/card responses omit age, email and campus. `GET/PATCH /profile/details` is owner-only and exposes the owner's display name, age and interests (see the adopted-changes section).
- Legal/guide and shared meetup UI contain privacy/safety copy.

**Remaining:** Verify workflow cancellation and private reports on the deployed stage; confirm the privacy statement is visible where the spec expects it; review whether the owner-only age field should be described in the privacy copy. Confirm the safety banner gap in B5 is closed.

### B12 Budget confirmation — Done (code)

**Implemented:** `PATCH /profile/budget` with `budgetSchema` (six tier labels). `store.setBudget` updates `budgetTier` and `GSI1PK = CAMPUS#<campus>#TIER#<budgetGroup(tier)>` with an optimistic `updatedAt` condition and returns the public profile. The onboarding flow displays the inferred tier and allows choosing a tier; `budget.tsx` (`WishlistBudget`, `budgetLabels`) handles the profile UI. Compatibility folds the six labels into the three index tiers.

**How it works:** the budget override only changes the caller's profile and GSI1 partition, so the next deck query uses the new tier group. The AI-inferred value is `300_700` when fallback occurs, and existing user overrides are preserved by `PUT /profile` and `PUT /profile/vibe`.

**Remaining:** Verify on the deployed stage that changing the tier updates discovery results against the live GSI.

### B13 Live map and search — Done (code, shipped early)

**Implemented:** `GET /matches/{id}/places?q=` (participant, match in `CHATTING`) validates a 1-200 character query and calls AWS Geo Places `SearchTextCommand` through `places.ts`: region `ap-south-1`, `BiasPosition` at the campus, `IntendedUse: "Storage"`, `MaxResults: 8`, 5-second abort timeout, results validated with `spotSchema` and summarized as `{ spotName, spotAddress, spotLat, spotLng }`. Errors return `503 PLACES_UNAVAILABLE` so the client can fall back. IAM grants `geo-places:SearchText` on the default provider. The frontend `meetup-map.tsx` uses MapLibre GL with a draggable pin plus an OpenStreetMap embed/link fallback. The picker accepts the selected/typed spot and time; the old strict `spots.json` allow-list check is no longer enforced.

**Remaining:** Verify Places API availability and storage terms in the deployment account/region, and test the search/map selection on two accounts over HTTPS. The optional block is implemented ahead of the schedule; keep preset spots as the fallback.

### B14 Wishlist images — Alternative

**Implemented instead:** private profile selfie and meetup keepsakes, both using the private S3 bucket and presigned POST uploads:

- `GET /profile/selfie` returns a 120-second signed preview URL or `null`; `POST /profile/selfie` returns a presigned POST for `selfies/<userId>.jpg`; `DELETE /profile/selfie` removes the object. Limits are JPEG content type and 1-1,048,576 bytes (1 MiB). The client `photo.ts` converts the selected image with `createImageBitmap`, scales the longest side to at most 768 px and encodes JPEG at 0.82, rejecting files over 1 MiB. The selfie is opt-in, visible only to its owner and excluded from discovery/vibe.
- `GET/POST/DELETE /locks/{id}/keepsakes` are participant-only and allow uploads only when the lock is `qrVerified` or has outcome `VERIFIED_SWAP`; otherwise `409 EXCHANGE_UNVERIFIED`. Objects live at `keepsakes/<lockId>/<actor>.jpg` with the same limits. Both participants can view each other's signed URLs (120 seconds). The UI polls every 15 seconds, and retries on URL expiry.

**Not built:** public wishlist item photos, image moderation, and wishlist photo count/size rules. The optional block's original goal (presigned S3 uploads for wishlist items) remains open.

**Remaining:** Decide whether public wishlist images are needed for submission; if built, add moderation and limits. Verify S3 CORS and presigned uploads/keepsakes on the deployed stage. `keepsakes.test.ts` covers membership, verification and ownership.

### B15 Titan similarity — Alternative

**Implemented instead:** deterministic similarity ranking in `vibe.ts`, layered over the OpenRouter feature generation. Each profile can have a private `vibe` (5 answers, hobbies) and derived `features` (`hobbyCategories`, `wishlistCategories`, source and timestamp). `similarity(a, b)` is `0.4 * (1 - sum(abs(answer difference)) / 20) + 0.35 * Jaccard(hobbyCategories) + 0.25 * Jaccard(wishlistCategories)`. The deck's `compare` orders by similarity, then priority boost, then reputation, then user ID. `explanations` returns up to two shared vibe tags or shared wishlist categories for card display. No Titan embeddings or embedding arrays are used.

**Remaining:** Evaluate ranking quality once there are enough same-tier users; no Titan integration is planned in the current code. The spec's optional B15 approach is superseded by this adopted implementation.

### B16 Reminders — Not started

No code. The team still needs to choose reminder timing and channel (the spec suggests EventBridge or SNS before the meetup).

### B17 Appeals — Not started

No code. The team still needs to define appeal and score-reversal rules for ghost penalties.

### B18 Moderation view — Not started

No code. Reports are stored as `OPEN` items but there is no admin read-only view; the team still needs to define administrator access.

## Added beyond the awh plan (adopted in this codebase)

These are present in the code and treated as adopted behavior:

1. **Private vibe onboarding and similarity ranking** — a private 5-question scale (1-5) plus 1-8 hobbies, stored on the profile, with `GET/PUT /profile/vibe`, `VibeEditor`, derived AI/deterministic features, `sharedInterests` explanations and `VIBE_REQUIRED` gating for deck/swipes. This adds a step not in the original plan and supplies the similarity ranking described under B15. Tests: `vibe.test.ts`, `vibe-api.test.ts`.
2. **OpenRouter replacing Bedrock Nova Lite** — the AI provider is OpenRouter (`OPENROUTER_API_KEY`, `OPENROUTER_MODEL`, default `openrouter/free`) instead of Amazon Bedrock Nova Lite. The JSON contracts (`generateVibe`/`tagWishlist`) and deterministic fallbacks are preserved; requests time out at 6 seconds, use JSON response mode for JSON prompts, and fall back on any failure. Bedrock SDK/IAM was removed from the template and backend dependencies.
3. **Owner-only profile details** — `GET/PATCH /profile/details` adds `displayName` (1-60 chars), `age` (18-100) and `interests` (up to 200 chars). These are not part of the original API; public profile and cards still omit age, email and private fields.
4. **Private selfie and meetup keepsakes** — presigned S3 uploads described in B14; optional, private/participant-only, not part of the original wishlist-image block.
5. **Unmatch flow** — `POST /matches/{id}/unmatch` with optional block/report, idempotent per-user unmatch record, match/pointer closure, active lock cancellation and workflow stop, no score change. Not listed as a separate route in the spec (which has block and report).
6. **Revision-based mutual meetup confirmation** — `/matches/{id}/meetup`, `/matches/{id}/meetup/reject` and `/matches/{id}/meetup/confirm` with revisioned drafts and system `MEETUP` event messages, replacing the spec's chat `SWAP_PROPOSAL` plus recipient-only `POST /matches/{id}/lock`. Locks are still created transactionally with immutable venues, random secrets and workflow starts.
7. **Six budget tiers** — six labels (`UNDER_300` through `1500_PLUS` plus `700_PLUS`) are folded into the three GSI1/index groups. The spec used three tiers.
8. **Faster chat polling** — message polling every 2 seconds (partner details every 5 seconds) instead of the spec's 3 seconds.
9. **Live map and search shipped early** — B13 routes and map UI are implemented ahead of the optional/P2 schedule; the static `spots.json` allow-list check was removed. The search endpoint is `GET /matches/{id}/places?q=` rather than the spec's `GET /places/search` with separate bias parameters.
10. **Guide, legal pages and offline preview** — `/guide`, `/preview`, `/privacy`, `/terms` and `/disclaimer` pages, plus a localStorage preview store when the API is not configured. None of these were in the original block list.
11. **Vendored QR encoder and scanner fallback** — QR rendering uses `frontend/src/vendor/qr-encoder.mjs`, scanning uses `html5-qrcode` with a pasted-JSON fallback; a single scan direction is the default and both-directions is env-gated.
12. **Build/deploy additions** — a manual backend deploy workflow, `zod` as a frontend dependency and Vite `resolve.dedupe` for shared validators; the product name in code and UI is Giftfold while the spec docs and some resource/env names still use FrostSwap (`FrostSwapTable`, `frostswap`, `FROSTSWAP_SEED_DEMO`).

## Yet to do

### Code and configuration fixes before deployed acceptance

1. **Deploy parameters**: update `.github/workflows/deploy-backend.yml` to pass `OpenRouterApiKey` (secret/variable), `OpenRouterModel`, `DemoModeEnabled`, `AllowDemoBypass`, `DemoEmailWhitelist` and optionally `RequireBothQrDirections`, or document the manual `sam deploy --parameter-overrides` command. Today CI passes only `FrontendOrigin`, so a CI deployment has no AI key, demo mode disabled and an empty whitelist.
2. **Seed vibe (B6)**: add `vibe` (and `features`) to seeded profiles so `complete()` passes and demo accounts can use `GET /deck` and `POST /swipes` immediately. Re-run the seed and verify the six accounts and two matches.
3. **Safety banner (B5)**: add the spec's safety banner text to the meetup proposal picker.
4. **Age/privacy check (B2/B11)**: decide and document the owner-only age field in `/profile/details`; confirm no public response exposes age or email and align the privacy copy/acceptance wording.
5. **Local integration**: run `dynamodb.test.ts` against DynamoDB Local (the default `npm test` skips it when `DYNAMODB_ENDPOINT` is unset) and include the result in the submission evidence.
6. **Scanner build check (B10)**: confirm the `html5-qrcode` dynamic import resolves in the production build and on Amplify.
7. **Docs cleanup**: the root `README.md` stale "planned" and Nova Lite lines are corrected as part of this update; re-check `backend/README.md`, `frontend/README.md` and `docs/submission.md` for any remaining old provider names or demo instructions after the seed fix.

### Deployed acceptance checklist

- B0: SAM deploy from a clean checkout, Amplify HTTPS, credits confirmed, real OpenRouter call, live health and 401 checks.
- B1: campus signup/verify, Gmail rejection, whitelisted demo login, deployed 401.
- B2: real AI tags/budget/surprise ideas and a forced fallback that still completes onboarding.
- B3: two browsers see each other's decks, mutual right swipe creates exactly one match and appears in both match lists.
- B4: two-browser chat with the icebreaker and closed-view polling stop.
- B5: two accounts propose/edit/confirm the same meetup; lock is unique and venue is immutable; safety banner visible.
- B6: fresh whitelisted judge logs in with no inbox, completes the core loop unaided, and re-running the seed creates no duplicates.
- B7: live link, video under 3 minutes, writeup, student verification, form submitted by the deadline.
- B8: all four outcomes change reputation exactly once; demo fast-forward resolves in about 15 seconds with a visible execution graph; reputation and badge update in DynamoDB and UI.
- B9: real-phone within/outside radius; no coordinates in logs or table; bypass rejected without the env flag.
- B10: two phones verify, current/previous bucket accepted, older rejected, own QR rejected, `qrVerified` set.
- B11: block hides both users and disables chat; active lock cancelled without score change; reports private; privacy statement visible; no age/email leakage.
- B12: tier override immediately changes discovery against the live GSI.
- B13: Places search and map selection work on the deployed stage; preset spots remain the fallback.

### Optional / later

- B14: decide and build public wishlist images with moderation if desired.
- B15: evaluate ranking with more same-tier users; Titan embeddings are not planned.
- B16, B17, B18: reminders, appeals and moderation view remain unstarted; each needs product decisions first.

## Local verification

Verified on 2026-12-20 on `main` at `9c9a8fc`:

- `npm --prefix backend run check` — passed (`tsc --noEmit`).
- `npm --prefix backend test` — 17 tests: 16 passed, 1 skipped (`dynamodb.test.ts` skips without `DYNAMODB_ENDPOINT`). The skipped test covers the four atomic outcomes, presence privacy and blocking an active lock against DynamoDB Local.
- `npm --prefix frontend run check` — passed (`tsc --noEmit`). The frontend has no test script; its checks are the TypeScript check and Vite build.
- Test files: `foundation.test.ts` (campus gate, tagging/fallback, profile privacy, health/401, budget compatibility, private details), `trust.test.ts` (distance/window boundaries, QR buckets/binding, four outcomes and reputation deltas), `keepsakes.test.ts` (membership, verification, ownership), `vibe.test.ts` (similarity, validation, fallback, private fields, OpenRouter request), `vibe-api.test.ts` (vibe lifecycle, legacy gating, ranking/limit, concurrency) and `dynamodb.test.ts` (local DynamoDB integration, skipped by default).

Not re-run during this report update: production builds, SAM lint/packaging, DynamoDB Local integration, browser smoke tests and all deployed AWS/real-phone acceptance checks. Earlier notes mentioning "Eight backend tests" are superseded by the counts above.

## Defaults in this branch

- Campus is derived from the lowercased verified email domain; demo whitelist entries match either an exact email or a domain.
- Onboarding requires 18+, three or four wishlist items, and a complete private vibe (five 1-5 answers and 1-8 unique hobbies) before deck/swipes.
- Deck ordering: similarity (0.4 answers, 0.35 hobby categories, 0.25 wishlist categories), then `priorityBoost`, then `repScore` descending, then `userId`.
- Budget tiers: six labels grouped to three GSI1/index tiers (`UNDER_300`, `300_700`, `700_PLUS`); compatibility is same tier or same group.
- AI: OpenRouter with default model `openrouter/free`, 6-second timeout, JSON response mode for JSON prompts. Vibe tagging fallback: deterministic features, `thoughtful/cozy/curious` tags, `300_700` budget, three fixed surprise ideas and `aiFallback=true`; icebreaker fallback is a static sentence. Messages poll every 2 seconds while chat is open.
- Meetup: revisioned draft, both participants must confirm the same revision; a future time is required; lock venue is immutable. Evaluation is 30 minutes after the meetup, or 15 seconds after lock creation in demo mode. Check-in opens 15 minutes before the meetup (unless demo mode) with a 150 m radius. Demo flags are effective only when `DEMO_MODE_ENABLED=true` or `ALLOW_DEMO_BYPASS=true` as appropriate.
- QR: 60-second bucket, current and previous buckets accepted, timing-safe comparison, single valid scan verifies by default (`QR_REQUIRES_BOTH_DIRECTIONS=false`), QR verification takes precedence over presence. Check-in and scan state are not stored with coordinates.
- Reputation floor is 0. Outcomes: verified swap +10 both and verified count +1; one-sided ghost -25 for the non-present user, +5 and priority boost for the waiter; mutual flake -5 both; both present without QR no change. Blocking or unmatching cancels an active lock without a score change.
- Photos: presigned S3 selfie/keepsake uploads expire in 120 seconds and accept JPEG up to 1 MiB; keepsakes require a verified exchange; clients refresh every 15 seconds (selfie previews last 120 seconds). Places search returns up to 8 results with a 5-second timeout and campus bias.
