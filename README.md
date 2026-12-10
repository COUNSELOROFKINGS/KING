# Shaft Race

Shaft Race is a two-player horse race for the Gno.land Onyx testnet. Brown and White race through a mine. Riders time a speed burst and can collect a crystal to earn another burst.

## Play

Open [Shaft Race](https://shaft-race.onrender.com/) in a browser. To challenge a friend, each player chooses a username, then one player enters the other's username and sends a challenge. The other player accepts it from the Challenges list. Both enter the room and press Ready.

Players can also create a friend-race link. Practice and spectator modes are available from the home page.

## Gno.land integration

The spectator practice mode can request an Adena transaction on Onyx to record a race plan using the `raceresults` realm. Open **View race result** after a spectator race and select **Save result with wallet**. Review the transaction and fees in Adena.

The `raceengine/` package calculates practice results. The `raceresults/` realm records submitted practice plans and provides a rendered result. Source is available in this repository.

Friend races run on the game server. Their leaderboard is computed by replaying race moves on the server. Completed races are saved in Redis with an immutable result and a SHA-256 replay hash. When a dedicated publisher account and the `friendresults` realm are configured, the server queues a testnet transaction and checks the on-chain winner and hash before showing a confirmation link. The game operator reports the outcome; the chain does not independently replay player input. Leaderboard entries, token stakes and payouts are not recorded on chain.

## Run locally

Install Node.js, then run:

```sh
node challenge-server.cjs
```

Open http://localhost:18464. Invite-link races and practice work locally. Username challenges require a Redis REST database configured using `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN`. Keep the token private.

Player usernames are tied to a browser session. Keep using the same browser to see your challenge inbox; account recovery is not implemented. With Redis configured, active rooms (for 30 minutes), leaderboard scores and finished friend-race records persist across Render restarts. Rooms created before this storage update cannot be restored. Local development without Redis keeps rooms in memory and a file-based leaderboard.

The game is free to play. A wallet is not required for friend races. The operator's dedicated testnet account publishes the winner and replay hash to Onyx after the server checks the finish. This on-chain record is public, but the chain does not independently execute the race or prove who controls a username. Spectator practice offers a separate optional wallet transaction.

## Demo and remaining checks

Use [DEMO.md](DEMO.md) for a two-player run-through and the exact on-chain explanation. A desktop-width and phone-width browser session passed an end-to-end race, including matching result cards and an Onyx record. A real iPhone/Android pair still needs a final hands-on check before public judging. The leaderboard is server-backed and is not a chain ranking.

## Onyx friend-result publisher

The [Onyx setup page](https://shaft-race.onrender.com/setup-onyx) guides the owner through realm deployment, generating a separate testnet signer key, and authorizing its public address with `SetPublisher`. No result transaction is sent until the owner completes those steps and Render has the following environment variables:

- `SHAFT_ONCHAIN_ENABLED=1`
- `SHAFT_FRIEND_REALM=gno.land/r/<owner-g1-address>/friendresults`
- `SHAFT_PUBLISHER_ADDRESS=<authorized game-publisher-g1-address>`
- `SHAFT_PUBLISHER_KEY_HEX=<the dedicated testnet account's 32-byte private key in hex>`

Generate a fresh key on the setup page and copy it directly to Render's service environment settings. The public signer address can then be loaded from the app without disclosing the key. Fund the signer with testnet `ugnot` before enabling publication. Keep it out of GitHub, chat, logs and the browser app. Never use an account holding real assets. The owner needs test `ugnot` to deploy and authorize the publisher. The game publisher needs test `ugnot` for each result's gas and storage deposit. The server signs with this account, checks an existing realm record before retrying, then confirms the transaction receipt and rendered on-chain winner and replay hash. It displays the realm record URL if a previous transaction confirmed after a restart but its transaction hash cannot be recovered. See [Onyx setup](https://docs.gno.land/builders/getting-started/) for deployment paths and fees.

Render's existing service may have manually configured commands. It must install the package dependency during build (`npm install --omit=dev --ignore-scripts`) before starting `node challenge-server.cjs`.
