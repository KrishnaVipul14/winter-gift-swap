# Giftfold build status

This checklist tracks the three team specs in `awh.zip`. Local checks, deployed acceptance, and event submission are separate milestones.

| Block | Implementation | Remaining acceptance or input |
| --- | --- | --- |
| B0 Foundations | SAM stack, Node 24 Lambda, DynamoDB and GSI, Cognito, JWT HTTP API, health route, Amplify build | Deploy SAM in Mumbai, connect Amplify HTTPS and confirm account credits and a live Bedrock invocation |
| B1 Auth | Campus suffix gate, verified Cognito claims, signup, password recovery and approved demo whitelist | Verify email delivery, judge login, and API Gateway 401 on the AWS stage |
| B2 Wishlist and tagging | 18+ gate, category presets, three or four gifts, Nova Lite inference, checked JSON and fallback | Verify real Nova Lite output and failure handling on AWS |
| B3 Discovery and matches | Blind campus/budget filtering, priority/reputation order, gestures and buttons, transactional mutual matches and pointers | Verify two signed-in browsers on the AWS stage |
| B4 Private chat | Participant authorization, text rendering, 3-second polling, Nova Lite icebreaker and fallback | Verify cross-browser delivery on Amplify HTTPS |
| B5 Meetup lock | BIT Canteen, Nescafé and Airport Road café presets, guided setup, IST date and venue review, counter-proposals, recipient-only acceptance, immutable venue, retryable workflow start | Rehearse two accounts on AWS with the approved venue and exact meeting point |
| B6 Judge access | Re-runnable six-account seed script, three tiers, two pre-made matches, fast-forward and bypass stage settings | Team supplies the demo email domain and enables the judge stage. Seed and verify it from a signed-out browser |
| B7 Submission | README, architecture, deployment instructions and [write-up and demo run sheet](submission.md) | Add live link, record and publish under-three-minute demo, confirm student verification, and submit once per team |
| B8 Trust engine | Standard Step Functions wait, evaluate, outcome branches and finalization. DynamoDB transactions apply score and match status once | Verify CloudWatch/Step Functions execution and the 15-second demo on the AWS stage |
| B9 Presence | One-shot geolocation, Haversine checks, 15-minute opening, distance feedback and guarded demo bypass | Verify within and outside radius on real phones at the venue. Inspect stage logs and storage |
| B10 QR handoff | Rotating HMAC with current/previous bucket verification, camera scanner and pasted-code path | Verify both real phones over HTTPS and configure verify-route throttling on the judge stage |
| B11 Safety | Block/Report from chat and matches, server-private reports, active lock cancellation, privacy copy and hidden age | Verify workflow cancellation and private reports on AWS |
| B12 Budget confirmation | Inferred tier UI and authenticated override endpoint | Verify discovery updates after a tier change against the live GSI |
| B13 Live map and search | Optional after priority acceptance and demo recording | Preset venues cover B5. Places v2 availability and coordinate-storage terms need verification before implementation |
| B14 Wishlist images | Optional after priority acceptance and demo recording | Private, owner-only onboarding selfies are implemented separately. Public wishlist photos still need moderation decisions. |
| B15 Titan similarity | Optional after priority acceptance and demo recording | Needs enough same-tier users to evaluate ranking |
| B16 Reminders | Optional after priority acceptance and demo recording | Team must choose reminder timing and channel |
| B17 Appeals | Optional after priority acceptance and demo recording | Team must define appeal and score-reversal rules |
| B18 Moderation view | Optional after priority acceptance and demo recording | Team must define administrator access to reports |

## Local verification

Eight backend tests passed with DynamoDB Local, including concurrent match creation, recipient-only locking, one-time score updates for all four outcomes, private check-in state, and cancellation on block. Frontend and backend type checks and production builds passed. A mobile-width browser smoke test covered location check-in, QR display, the pasted-code fallback, and outcome and reputation display using mocked AWS responses. SAM lint and Node.js 24 packaging verified the template and bundles.

## Defaults in this branch

Campus is derived from the verified email domain. The deck favors participants with a priority boost until their next match, then orders by reputation. The reputation floor is zero. Meetups evaluate 30 minutes after the scheduled time, or roughly 15 seconds after a demo lock. Check-in starts 15 minutes early and uses a 150 m radius. A single valid partner scan verifies the exchange by default, and verified QR takes precedence over presence checks. A lock with both participants present and no valid QR has no score change. Blocking cancels an active lock without a score change.
