# Winter Hacks write-up and demo run sheet

## Draft write-up

FrostSwap helps students meet someone new through a small winter gift exchange. Students choose from photo-free wishlists within a campus and budget tier. Mutual interest opens a private chat, where both people can agree on a public meetup. The prototype uses BIT Patna.

Amazon Cognito verifies campus email. API Gateway and Lambda authorize requests and enforce swap rules. DynamoDB stores wishlists, matches, messages and lock outcomes, with transactions protecting shared state. Amazon Bedrock Nova Lite suggests vibes, budgets, surprise gifts and winter icebreakers. AWS Step Functions waits for the meetup window and resolves the outcome. Amplify Hosting serves the React app.

Age is self-declared and stays private. The browser requests location when a participant taps **I’m Here**. The server saves presence and time. A rotating QR adds a second signal that participants exchanged gifts. A staged demo can use a 15-second outcome window and a location bypass enabled by the team. OpenAI Codex assisted with implementation, testing and documentation.

## Demo run sheet

| Time | Show |
| --- | --- |
| 0:00–0:20 | Introduce the campus winter gift exchange and open the hosted app. |
| 0:20–0:55 | Save a wishlist, show Nova Lite’s suggested tier and ideas, and make a mutual blind match. |
| 0:55–1:25 | Show the winter icebreaker, send a message, propose BIT Canteen and accept on the partner account. |
| 1:25–2:05 | Use a staged lock to show one person check in. Show the Step Functions execution, the outcome, and the changed reputation. |
| 2:05–2:40 | Use a second lock to show the rotating QR exchange on two phones and the verified outcome. |
| 2:40–2:55 | Show Block/Report, note that device GPS is transient, and point to the architecture and repository. |

Before recording, verify the hosted URL in a signed-out browser, both demo accounts, the camera and location permissions, the exact venue pins, and a successful Step Functions execution. Share approved demo credentials through the submission channel. Publish the video as public or unlisted under three minutes, check it while signed out, and submit once per team. Each teammate completes AWS Builder Center student verification.
