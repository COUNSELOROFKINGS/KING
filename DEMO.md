# Shaft Race two-player demo

Shaft Race is free to play. Players do not need a wallet. The race runs on the game server; after a finish, the operator publishes the winner and replay hash to the Gno.land Onyx testnet. The realm shows who the operator reported as winner. It does not replay the race on-chain or authenticate usernames.

## Before showing the game

1. Open [Shaft Race](https://shaft-race.onrender.com/) on two separate devices or browser sessions. On Render's free plan, the first load after inactivity may take about a minute while the service wakes.
2. On each device, check that the Brown and White horses appear distinct, the buttons fit the screen, and sound and music can be switched off.
3. Use separate browser sessions for the two riders. A username belongs to that browser session; there is no account recovery yet.

## Play with usernames

1. Each rider claims a different username from the **Friends** section.
2. Brown enters White's username and selects **Send challenge**.
3. White checks **Challenges** and selects **Accept**. Both riders select **Enter race room** from their challenge lists. An accepted room lasts 30 minutes.
4. Check that each screen says **You ride Brown** or **You ride White**, and that both show the other rider's ready status.
5. Both select **Ready**. During the race, tap **Speed burst**; **Get crystal** is available between 25% and 55% and earns another burst.
6. Both result cards should name the same winner. Open **View result on Onyx** after confirmation. The realm page should show the same race ID and winner, plus a replay SHA-256 hash.
7. Open **Leaderboard** to see fast times. This leaderboard is stored by the game server in Redis; it is not an on-chain ranking.

If testing without two usernames, **Challenge a friend** creates a link that seats the second rider as White. This link route also needs two separate browser sessions.

## What a complete test proves

- Both riders received the same server result and could see an Onyx record for it.
- An Onyx link may take several seconds to appear while the transaction is confirmed.
- The test does not establish independent on-chain execution or ownership of player usernames.
- A real iPhone and Android run, including closing and reopening the tab mid-race, remains the final device check.
