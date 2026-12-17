# Giftfold web app

A React 18 and Vite app with Cognito sign-in, private age confirmation, wishlist tagging and budget selection, blind swipes, matches, polling chat, structured meetup proposals, location check-in, rotating QR handoff, and Block/Report.

## Connect the app

Copy the keys from `.env.example` into a local `.env.local` or the Amplify Hosting build environment:

| Variable | SAM output |
| --- | --- |
| `VITE_API_URL` | `ApiUrl` |
| `VITE_USER_POOL_ID` | `UserPoolId` |
| `VITE_USER_POOL_CLIENT_ID` | `UserPoolClientId` |

Run `npm ci` and `npm run dev` in this directory. Without the three AWS values, the app opens the guided sample deck. The sample deck uses fictional wishlists and runs in the browser. The root Amplify build file builds this app. Configure an SPA rewrite for deep links when hosting it.

For the judge stage only, set `VITE_DEMO_MODE_ENABLED=true` and optionally `VITE_ALLOW_DEMO_BYPASS=true` in tandem with the backend parameters. The lock screen shows the outcome countdown and the final reputation once resolved. Camera scanning and geolocation require a secure browser context.

## Walkthrough

1. Sign up with a campus email and confirm it. Practice Pass and Like and follow the tutorials for chat, meetups, and QR verification. Use two approved accounts on the same domain to test the pair flow.
2. Add three or four wishlist gifts, confirm you are 18+, and review the inferred budget tier. Upload a private selfie if you want, or continue to the deck.
3. Swipe right from both accounts, then open the match chat to see the winter icebreaker.
4. Choose BIT Canteen, Nescafé or the café on Airport Road and propose a future time. Review the venue and date in IST from the other account, then confirm the lock. A newer proposal supersedes the previous one.
5. When check-in opens, tap **I’m Here**. Display a QR from one phone and scan it from the other. The copy-and-paste code works as a fallback.
6. After evaluation, view the outcome and your current reputation. **Block** and **Report** are available from Matches and Chat.

The venue picker uses the same JSON catalog as the backend. See the [backend guide](../backend/README.md) for deployment and judge seeding.

## Interaction design

The wishlist is the focus of discovery. Horizontal drags update card transform and direction feedback on animation frames. Short drags settle back. A committed swipe animates the card away and advances after the server confirms the action. Buttons and arrow keys are alternatives to dragging. Reduced-motion preferences skip the card movement.

References for interaction ideas: [Hinge prompts](https://help.hinge.co/hc/en-us/articles/36311352171539-How-do-I-edit-my-Prompts) and [Kim Berry’s card swipe study](https://dribbble.com/shots/6076102-Card-Swipe).
