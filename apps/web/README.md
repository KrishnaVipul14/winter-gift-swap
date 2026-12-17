# Web app

Between Bells is a mobile-first React and Vite app for a campus gift swap. It has a photo-free wishlist feed, private match chat, pinned wishlists, gift locks, and post-meetup check-ins.

## Run the demo

From the repository root:

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Open the Vite URL and choose **Open the local demo**. The demo stores fictional participants and swap state in the current tab. The participant picker lets you use both sides of the exchange.

1. Open **Wishlist** to edit gifts, interest tags, and budget.
2. As Ari, like Mira's wishlist. Switch to Mira and like Ari to open a conversation.
3. Open the pinned wishlists, agree on the exchange in chat, and lock a gift from each account.
4. Record a private check-in as each participant. Both exchange confirmations update reliability. The Swaps view also flags check-ins still due 24 hours after commitment.

## Connected mode

With a generated `amplify_outputs.json` in the repository root, the web app loads Cognito and the AppSync API. Hosted builds require that configuration. To run a production build locally, use `pnpm build` from the repository root.

See the [backend README](../../amplify/README.md) for the AWS resources and cloud verification steps.
