# bluff

Bluff, the card game where you lie to your friends, but in a browser. I built this so me and my friends could fuck around and play it together, so it's not an entirely serious project. It's fun though, and it plays the way we play it in Jammu.

## how we play

- The whole deck gets dealt out. Whoever has the ace of spades has to show it, and the game always starts with them putting it down. That first ace is never a bluff, but they can slip more cards in with it and call them aces too.
- Then it goes around. You put down 1 to 4 cards and say they're the round's rank (they don't have to be), or you pass.
- Only the next player can call bluff on a play, and they have to do it before they move. If they pass, the call goes to the player after them, and so on until someone plays. Liar takes the pile, or you do if they were honest. Whoever was right starts the next round with any rank.
- If everyone passes, it comes back to whoever played last. They can add more of the same rank, or pass too, which throws the pile away and lets them start fresh.
- First one out of cards wins, as long as their last play survives. The rest keep playing until half the table is out (1 of 2 or 3 players, 2 of 4 or 5, 3 of 6). Then it ends, and whoever has the most cards left is last.

## house rules

The host turns these on in the lobby.

- Heat (on by default). Whoever wins a bluff call also hands the loser random cards from their own hand, half the plays in the pile rounded down. 2 or 3 plays is 1 card, 4 or 5 is 2, 6 or 7 is 3, 8 or more is 4.
- Brvtal mode, odd +2. Call an honest play on an odd rank (A, 3, 5, 7, 9, J, K) and you take 2 extra cards.
- Brvtal mode, halves. On even ranks a card worth exactly half counts as the claim. A passes as 2, 2 as 4, 3 as 6, 4 as 8, 5 as 10 and 6 as Q.

## bots

If nobody's around, hit "play with bots" on the home screen, or have the host add some in the lobby next to your friends. There are three of them.

- Easy plays whatever it has, bluffs with a bunch of cards at once and calls more or less at random.
- Normal plays honestly when it can, bluffs a single card when the pile is small and calls when the odds look bad for you.
- Hard counts cards. It remembers every card it's seen (its own, everything flipped in a call and who picked up which pile), works out how likely each claim is and learns how often each player lies. It won't let you go out on a lie it can smell.

They only ever get what a player at the table would see, so they can't peek either. They run on the room server, so they keep playing even if the host's tab is in the background.

## running it locally

```
npm install
npm run dev:server   # the room server, on :8787
npm run dev          # the site, on :5173
```

Open a few tabs and pick "join as someone new" in each one if you want to play against yourself.

## how it works

Everything runs on one Cloudflare Worker at [bluff.sidharthify.tech](https://bluff.sidharthify.tech). It serves the site (Vite and React) and holds the rooms, one Durable Object per room. The room is the only thing that knows everyone's hands, your browser only ever gets your own cards, so no peeking through devtools.

- `shared/engine.ts` is the rules, with tests next to it
- `shared/room.ts` handles seats, the host and what each player is allowed to see
- `shared/bot.ts` is the bots, with tests next to it
- `worker/` is the room server
- `app/` is everything you see

## hosting

```
npx wrangler login
npm run deploy
```

That builds the site and pushes it along with the worker. If your Cloudflare login has more than one account, set `CLOUDFLARE_ACCOUNT_ID` to the one that owns the domain. The domain is set in `worker/wrangler.toml`, change it if you're running your own copy.

The music is the Balatro OST, which obviously isn't mine. It's only here because it fits.
