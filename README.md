# Shaft Race

Shaft Race is a two-player horse race for the Gno.land Onyx testnet. Brown and White race through a mine. Riders time a speed burst and can collect a crystal to earn another burst.

## Play

Open [Shaft Race](https://shaft-race.onrender.com/) in a browser. To challenge a friend, each player chooses a username, then one player enters the other's username and sends a challenge. The other player accepts it from the Challenges list. Both enter the room and press Ready.

Players can also create a friend-race link. Practice and spectator modes are available from the home page.

## Gno.land integration

The spectator practice mode can request an Adena transaction on Onyx to record a race plan using the `raceresults` realm. Open **View race result** after a spectator race and select **Save result with wallet**. Review the transaction and fees in Adena.

The `raceengine/` package calculates practice results. The `raceresults/` realm records submitted practice plans and provides a rendered result. Source is available in this repository.

Friend races run on the game server. Their leaderboard is computed by replaying race moves on the server. Friend-race results and leaderboard entries are not yet recorded on chain. Token stakes and payouts are not implemented.

## Run locally

Install Node.js, then run:

```sh
node challenge-server.cjs
```

Open http://localhost:18464. Invite-link races and practice work locally. Username challenges require a Redis REST database configured using `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN`. Keep the token private.

Player usernames are currently tied to a browser session. Account recovery and wallet-linked usernames are still to be implemented. Active race rooms are held in server memory and can close when the service restarts. Leaderboard scores are stored in a local file and may be lost when the hosting service redeploys.

## Next milestones

- Test a complete username challenge and race on desktop and iPhone.
- Connect and verify friend-race results on Onyx.
- Store leaderboard results durably and link them to verifiable race records.
- Design and test optional test-token stakes, cancellations, ties and payouts.
