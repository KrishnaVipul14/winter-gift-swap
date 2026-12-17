# Between Bells

Between Bells is a blind, platonic holiday gift exchange for students on the same campus. Participants set an INR gift budget, share interests, and browse photo-free wishlist cards ordered by shared interest tags within their budget tier. A mutual like opens a private conversation and pins both wishlists and the agreed budget.

Inspired by **Secret Santa, Sorted** in the [Winter Hacks brief](https://www.wemakedevs.org/aws/winter). City discovery and AI badges are follow-on ideas. The campus exchange is the scope of this build.

## Workspace

- [Frontend](apps/web/README.md) covers the React app, demo walkthrough, and production configuration.
- [Backend](amplify/README.md) covers the AWS resources, authorization, state transitions, and deployment handoff.
- `packages/core` contains shared rules and the demo store.

## Run locally

Use Node.js 22 or newer and pnpm 10.30.0. From the repository root:

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Open the URL printed by Vite and select **Open the local demo**. The demo runs the same swap rules against an in-browser store seeded with fictional students. Data lives in the current tab’s session and survives a reload in that tab. Selecting a different demo participant lets you test the other side of a swap.

### Demo walkthrough

1. Start as Ari and open **Wishlist**. Edit interest tags and try adding a fourth gift with a description. Keep the ₹500 tier and save.
2. In **Discover**, like Mira. Switch to Mira using the header, then like Ari. The mutual like opens a private chat.
3. Open the pinned wishlists, read the pinned ₹500 budget, and send a message to agree on the meetup.
4. Choose a wishlist gift, a gift agreed in chat, or a surprise, then select **Lock gift choice**. Switch to Ari, open the swap, and lock the other gift. The commitment appears once both have locked.
5. Use **Private check-in** from each account. Two exchange confirmations increase both reliability counts. A no-show or other problem leaves the swap unresolved once both people respond. An in-app reminder appears after 24 hours for participants who still need to check in.

## AWS architecture

| Component | Responsibility |
| --- | --- |
| Amplify Gen 2 Hosting | Builds and serves the responsive React application. The root build spec generates Amplify outputs at build time. |
| Amazon Cognito | Email signup, confirmation codes, sign-in, and password recovery. A pre-signup Lambda accepts only the exact configured campus domain. |
| Amplify Gen 2 Data / AWS AppSync | Exposes Cognito-authenticated dashboard, command, and chat operations. The web client supplies its Cognito ID token. |
| AWS Lambda | Requires a verified email in the configured domain, identifies the caller by Cognito subject, and checks swap membership on every private operation. |
| Amazon DynamoDB | Holds campus profiles and reliability totals, versioned pair state, participant inbox links, and paginated chat messages. Conditional transactions serialize pair changes, verify the current wishlist snapshots at match creation, and award reliability once. |

`packages/core` holds the validation and swap rules shared by the AWS resolver and demo. The match pins the profile snapshots and INR tier. Each gift choice and individual check-in answer is visible only to its author. The pair sees commitment and check-in outcomes. The web client polls for incoming messages and state changes.

### Connect AWS when the account is ready

Set `CAMPUS_DOMAIN` to the exact suffix of student email addresses, for example `students.example.edu`. For a future hosted deployment, connect this repository’s root to an Amplify Gen 2 Hosting branch and set that variable in its build environment. The included `amplify.yml` invokes the Gen 2 pipeline and builds the frontend using its generated configuration.

For local development against a future AWS backend, place its generated `amplify_outputs.json` in the repository root. The frontend picks up the Cognito and AppSync configuration and displays campus sign-in. Keep generated outputs and credentials out of version control.

## Verification

```sh
pnpm test
pnpm typecheck
pnpm build
pnpm verify:infra
```

Local tests exercise Cognito signup and AppSync claim guards, domain validation, wishlist rules, budget filtering, participant access, concurrent swipes and locks, a budget edit racing a match, private results, confirmed reliability, and unresolved disputes. The browser walkthrough covered wishlist editing, a gesture-based mutual match, pinned wishlists, chat, both locks, both check-ins, and reliability. The desktop and mobile layouts were checked at 1240 and 360 pixels. The Gen 2 backend was synthesized locally with a placeholder campus domain, including both Lambda bundles. Live Cognito email delivery, deployed AppSync, and DynamoDB execution remain for AWS-side verification.

## Codex usage

OpenAI Codex helped implement the TypeScript workspace, AWS integration and infrastructure, responsive UI, and local verification. See the [official Winter Hacks rules](https://www.wemakedevs.org/aws/winter/rules) for event requirements.
