# FrostSwap backend

SAM provisions `FrostSwapTable` with the campus, budget, and reputation GSI, a Cognito pool with a pre-signup trigger, and a JWT-authorized HTTP API. The health route is public. Authenticated routes use the JWT subject and derive campus from the verified email domain. Age, email, and the lock HMAC secret are omitted from responses.

Profile tagging and chat icebreakers use Bedrock Nova Lite. A failed tagging response returns the middle budget tier with empty tags and ideas. Matching remains a mutual swipe. DynamoDB transactions create one match and its participant pointers. A counter-proposal supersedes the previous proposal. The recipient can accept a future proposal once, and the lock stores the agreed venue and time.

## Prepare a deployment

1. Review the BIT Patna prototype venues in `src/spots.json`. Each entry has `spotName`, `spotAddress`, `spotLat`, and `spotLng`.
2. From this directory, run `npm ci`, `npm run check`, `npm test`, and `npm run build`. With the AWS SAM CLI installed, run `sam validate --lint` and `PATH="$PWD/node_modules/.bin:$PATH" sam build`.
3. Connect the frontend to Amplify Hosting and use its HTTPS origin as the SAM `FrontendOrigin` parameter. Deploy in `ap-south-1` with the team's authorized AWS profile. SAM outputs `ApiUrl`, `UserPoolId`, and `UserPoolClientId`.
4. Enter those outputs in the frontend deployment environment. Configure an SPA rewrite to `/index.html` for browser routes via Amplify Hosting.

The default Bedrock model is the APAC Nova Lite inference profile. Validate that the deployment role can invoke the inference profile and its destination foundation model. Check available AWS credits with the account owner.

## BIT Patna venues

| Preset | Public map pin |
| --- | --- |
| BIT Canteen, BIT Main Building | 25.5956683, 85.0867724. [Canteen listing and map](https://yappe.in/bihar/patna/bit-canteen/214738) |
| Sardar-Ji-Bakhsh Coffee, Airport Road | 25.602195, 85.0914612. [Café map listing](https://www.nearfind.app/listing/sardar-ji-bakhsh-coffee-airport-road-patna-800001) |

The catalog is shared by the browser and Lambda so the accepted proposal always matches a preset. The coordinates are public listing pins. Verify the exact meeting point on a phone before using it for the later GPS check-in.

## Seed judge accounts

Use a dedicated demo pool/stack configuration. Set the approved demo domain in the SAM `DemoEmailWhitelist` parameter. Before executing the script, provide `FROSTSWAP_SEED_DEMO=true`, `DEMO_USER_POOL_ID`, `DEMO_EMAIL_DOMAIN`, and `DEMO_ACCOUNT_PASSWORD` through your local environment. Run `npm run seed` with the team AWS profile. The script reuses existing accounts and profiles, seeds two participants per tier, and creates two pre-made matches. Share the approved demo access separately once it has been verified. The first-tier pair can demonstrate the mutual swipe from scratch.

## Deployment verification

From two separate browser sessions, verify Cognito email confirmation, fallback on Bedrock failure, discovery, reciprocal swipes, private chat, counter-proposal, and recipient-only lock. Confirm signed-out HTTP requests receive 401 on protected routes. Step Functions execution, GPS presence, QR verification, and reputation resolution are the next blocks after the compulsory deployed flow.
