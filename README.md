# bluff

Bluff, the card game where you lie to your friends, but in a browser. I built this so me and my friends could fuck around and play it together, so it's not an entirely serious project. It's fun though, and it plays the way we've always played it in north India. No app and no account, you just send people a link.

Play it at [bluff.sidharthify.tech](https://bluff.sidharthify.tech).

## what it looks like

It's pixel art on a green felt table, with a rangoli pattern blooming behind everything that speeds up as the pile gets bigger, so a fat pile actually feels tense. The cards are block printed (riso and plain pixel cards are in settings too), the big words get a Hindi subtitle under them, and the game opens with the deck getting shuffled and dealt and the ace of spades flipping over.

A few things it does that a normal table can't:

- Catch two bluffs in a row and the screen goes up in pixel fire, and it gets bigger with every correct call after that until you call wrong. Your call button keeps burning while the streak lasts, which makes every call after that feel a lot more expensive.
- When you're about to play a lie, your selected cards shake a little. Only you can see it, it just makes lying feel like lying.
- When you're playing it straight, one button picks every card you have that matches the claim, so you don't have to tap them one by one.
- The log says who did what in plain words, with the important bit (how many cards, who picked up the pile) in a badge on the side.

## how to play

2 to 6 players and one normal deck. Every card gets dealt out, so some people can end up with one more card than others. The goal is to get rid of all your cards first, and you do that by putting cards down face down and saying what they are, which doesn't have to be true.

### the first play

- Whoever has the ace of spades goes first and has to play it. The first round is always aces.
- The ace of spades goes down face up, so everyone knows it's real. You can put up to 3 more cards down with it and call them aces too, and those ones can be lies.

### a turn

- Play goes around the table, skipping anyone who's already out.
- On your turn you either play or pass. A play is 1 to 4 cards from your hand, face down, and you claim they're all the round's rank. Lying is allowed, that's the game.
- Once a round has a rank, every play in it has to claim that same rank until the round ends.
- If you're starting a round (there's nothing on the pile), you can't pass. You play 1 to 4 cards and pick any rank you want, and that's the rank for the round.

### calling bluff

- You can only call the most recent play, and only when it's your turn, before you play or pass.
- After someone plays, the next player has to wait a second and a half before they can play or pass, so they always get a fair chance to call.
- If you pass instead of calling, the chance to call that same play moves on to the next player, and so on around the table until someone plays over it.
- A call flips over every card in that play. If even one of them isn't the claimed rank, it was a bluff and the player who made it picks up the whole pile. If they were all real, the caller picks up the whole pile instead. The face up ace of spades from the first play is never checked.
- The call ends the round. Whoever was right starts the next round with any rank. If being right also emptied their hand, the next player starts it instead.

### when everyone passes

- If everyone passes, it comes back around to whoever made the last play. They can play more cards of the same rank, or pass as well.
- If they pass too, the pile is thrown out of the game for good (nobody picks it up) and they start a new round with any rank. If they're already out by then, the pile still gets thrown out and the next player starts.

### going out and winning

- Playing your last cards doesn't make you out straight away. Your last play has to survive first, which means someone plays over it, everyone passes on it, or someone calls it and you were telling the truth. If you get caught lying on it, you pick up the pile and keep playing.
- The first player out wins. Everyone else keeps playing for the other places.
- The game ends when only two players are left (with 2 players, when the first one goes out). Of those two, whoever is holding more cards comes last.
- If someone drops off mid game, the host can skip their turn so the game doesn't stall.

## house rules

The host turns these on or off in the lobby before dealing.

- Heat (on by default). Every call also costs the loser extra cards. Whoever was right picks random cards from their own hand and hands them to whoever was wrong, one for every two plays in the pile, up to 4. So a pile with 2 or 3 plays is 1 extra card, 4 or 5 is 2, 6 or 7 is 3, and 8 or more is 4.
- Brvtal mode, odd +2. If you call an honest play on an odd rank (A, 3, 5, 7, 9, J or K), you get 2 extra cards on top of the pile, also handed over from the player you wrongly called.
- Brvtal mode, halves. On an even rank, a card worth exactly half of it counts as real. Aces are worth 1, so an ace passes as a 2, a 2 as a 4, a 3 as a 6, a 4 as an 8, a 5 as a 10 and a 6 as a queen. Odd ranks work normally.

## controls

- Click or tap cards to pick them, pick a rank if you're starting a round, then hit play.
- Sort your hand by rank or suit, or drag cards around into your own order.
- On a phone the whole hand fits on screen (it wraps into rows instead of scrolling). Tapping picks a card, sliding a finger across the hand only peeks at cards and never picks them, and holding a card for a moment lets you drag it.
- Keys are space to play, p to pass, b to call bluff, a to pick all matching cards and esc to unselect.
- Settings has the background (rangoli or the old swirl), the card style, typewriter lettering, the crt and vhs effects and the intro.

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

The look started out heavily inspired by Balatro, and the pixel art and the way the cards move still owe a lot to it. The music is still the Balatro OST for now, which obviously isn't mine. It's only here because it fits, and it'll get replaced.
