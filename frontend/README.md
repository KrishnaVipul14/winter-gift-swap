# FrostSwap web app

A React 18 and Vite app with Cognito sign-in, private age confirmation, wishlist tagging and budget selection, blind swipes, matches, polling chat, structured meetup proposals, location check-in, rotating QR handoff, and Block/Report.

## Connect the app

Copy the keys from `.env.example` into a local `.env.local` or the Amplify Hosting build environment:

| Variable | SAM output |
| --- | --- |
| `VITE_API_URL` | `ApiUrl` |
| `VITE_USER_POOL_ID` | `UserPoolId` |
| `VITE_USER_POOL_CLIENT_ID` | `UserPoolClientId` |

Run `npm ci` and `npm run dev` in this directory. The app displays a connection message until the three values are configured. The root Amplify build file builds this app. Configure an SPA rewrite for deep links when hosting it.

For the judge stage only, set `VITE_DEMO_MODE_ENABLED=true` and optionally `VITE_ALLOW_DEMO_BYPASS=true` in tandem with the backend parameters. The lock screen shows the outcome countdown and the final reputation once resolved. Camera scanning and geolocation require a secure browser context.

## Walkthrough

1. Sign up with a campus email and confirm it. Use two approved accounts on the same domain to test the pair flow.
2. Add three or four wishlist gifts, confirm you are 18+, and review the inferred budget tier.
3. Swipe right from both accounts, then open the match chat to see the winter icebreaker.
4. Choose BIT Canteen or the café on Airport Road and propose a future time. Accept from the other account to see the locked venue and time. A newer proposal supersedes the previous one.
5. When check-in opens, tap **I’m Here**. Display a QR from one phone and scan it from the other. The copy-and-paste code works as a fallback.
6. After evaluation, view the outcome and your current reputation. **Block** and **Report** are available from Matches and Chat.

The venue picker uses the same JSON catalog as the backend. See the [backend guide](../backend/README.md) for deployment and judge seeding.
