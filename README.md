# FrostSwap

FrostSwap is a photo-free, platonic campus winter gift exchange. Students post a wishlist, swipe within a budget tier, and meet after a mutual match and a locked public meetup plan.

## Codebase

- [Frontend](frontend/README.md) contains the active React/Vite app for Amplify Hosting.
- [Backend](backend/README.md) contains the active SAM stack, Lambda endpoints, and judge-seeding instructions.
- `apps/web`, `amplify` and `packages/core` contain the previous prototype. Its separate local demo still uses the root pnpm workspace.

```text
React on Amplify Hosting → Cognito → API Gateway HTTP API
                                         ↓
                                  Node.js 24 Lambda
                                  ↙              ↘
                          DynamoDB/GSI1       Bedrock Nova Lite
```

## Build and verify

```sh
npm ci --prefix backend
npm ci --prefix frontend
npm --prefix backend run check
npm --prefix backend test
npm --prefix backend run build
npm --prefix frontend run check
npm --prefix frontend run build
```

See the backend and frontend guides for the SAM outputs, deployment variables, and the two-account walkthrough. Configure real public venues in `backend/src/spots.json`; the checked-in catalog starts empty.

## AWS readiness

| Check | Result |
| --- | --- |
| Lambda Node.js 24 in Mumbai | AWS documents support in all Regions. |
| Nova Lite in Mumbai | AWS documents APAC cross-Region inference support. The default is `apac.amazon.nova-lite-v1:0`. The Region and model ID are configurable. |
| Target AWS account, available credits, Bedrock runtime call, Cognito email, DynamoDB live transactions, Amplify HTTPS | Pending team AWS setup and deployed verification. |
| Step Functions, phone geolocation and QR | Trust-engine work follows the deployed compulsory path. |
| Preset public venues | Team needs to provide verifiable names, addresses, and coordinates. |

[AWS Lambda runtime announcement](https://aws.amazon.com/about-aws/whats-new/2025/11/aws-lambda-nodejs-24/) · [Nova Lite model card](https://docs.aws.amazon.com/bedrock/latest/userguide/model-card-amazon-nova-lite.html)

Inspired by *Secret Santa, Sorted* in the [Winter Hacks brief](https://www.wemakedevs.org/aws/winter). OpenAI Codex assisted with the implementation and local verification.
