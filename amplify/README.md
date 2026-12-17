# Backend

The campus swap API uses Amplify Gen 2, Cognito, AppSync, Lambda, and DynamoDB. The React demo and the Lambda resolver share rules from `packages/core`.

| Component | Responsibility |
| --- | --- |
| `auth/` | Restricts Cognito signup to the configured campus domain and requires email confirmation. |
| `data/` | Exposes the authenticated dashboard, thread, and command operations through AppSync. |
| `functions/` | Validates verified campus claims, calls shared rules, and persists campus-scoped records in DynamoDB. |
| `backend.ts` | Wires resources, environment variables, and function permissions. |

## Swap lifecycle

1. A verified participant saves three or four gifts and an INR budget tier.
2. Discovery returns eligible wishlist cards within the campus and budget tier, ordered by shared interest tags.
3. Mutual likes create one match and pin both wishlists and the common budget. Pair membership gates chat, locks, and check-ins.
4. The second lock commits the swap. After 24 hours, the API exposes a reminder to each participant who still needs to check in.
5. Check-in answers stay private. Two exchange confirmations award both participants reliability credit once. A no-show or other problem keeps the swap unresolved once both answer. A report on its own never changes a reliability score.

## Verification and AWS handoff

Run these commands from the repository root:

```sh
pnpm test
pnpm typecheck
pnpm verify:infra
```

Infrastructure verification synthesizes the stack locally and checks its Cognito, AppSync, Lambda IAM, and DynamoDB configuration.

When the team is ready to deploy, choose the AWS account and region, set `CAMPUS_DOMAIN` to the exact student email domain, and connect the public repository to Amplify Hosting. The root `amplify.yml` deploys the backend and builds the web app. Use two authorized campus inboxes to verify Cognito confirmation email, reciprocal swipes, private chat, and shared DynamoDB state in the deployed app.
