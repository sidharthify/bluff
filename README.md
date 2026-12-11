# bluff

Bluff, the card game where you lie to your friends, but in a browser. I built this so me and my friends could fuck around and play it together, so it's not an entirely serious project. It's fun though, and it plays the way we've always played it in north India, which is a bit different from the Cheat rules you'll find everywhere else online (more on that below). There's no app and no account, you just send people a link.

It's live at [bluff.sidharthify.tech](https://bluff.sidharthify.tech).

![the main menu](docs/menu.png)

## what it looks like

It started out looking a LOT like Balatro (the swirly background, the card storm intro, the whole thing), and that bugged me enough that I redid most of it. It's still pixel art, but now it's a green felt table with a rangoli turning behind it, and the rangoli speeds up the bigger the pile gets, so you can kind of feel it when a pile has gone on for too long. The cards are block printed by default (there's riso and the old pixel cards in settings if you'd rather have those), and the big moments like whose turn it is or getting caught have a Hindi line under the English, the way the Far Cry 4 loading screens do it. The intro is just the deck getting shuffled and dealt out, and the last card flipping over to the ace of spades.

Some stuff I added because a real table can't do it:

- If you catch two bluffs in a row the screen catches fire (actual pixel fire, I tried smooth gradient flames first and they looked like orange tulips). It gets bigger every time you're right after that, and your call button keeps burning until you call wrong, which makes the next call feel *really* expensive.
- When the cards you've picked don't match what you're claiming, they shake a little on your screen. Nobody else sees it, it's just there so lying feels like lying.
- If you're playing it straight, there's a button (or just press A) that picks every card you have of the claimed rank, so you don't have to tap them one by one.

## how to play

You need 2 to 6 people and one normal deck. Every card gets dealt out, so some people can end up with one more card than others, and the whole point is to get rid of your cards first by putting them down face down and saying what they are (which doesn't have to be true, that's the game).

### the first play

- Whoever has the ace of spades goes first and has to play it, so the first round is always aces.
- The ace of spades goes down face up so everyone knows it's real, but you can put up to 3 more cards down with it and call them aces too, and those can be lies.

### your turn

- It goes around the table, skipping anyone who's already out.
- On your turn you either play or pass. Playing means putting down 1 to 4 cards from your hand face down and saying they're all the round's rank.
- Once a round has a rank, every play in it has to claim that same rank until the round ends.
- If you're the one starting a round (so the pile is empty), you can't pass. You put down 1 to 4 cards and pick whatever rank you want, and that's the rank for the round.

### calling bluff

- You can only call the last play, and only on your own turn before you play or pass.
- After someone plays, the next person has to wait a second and a half before they can play or pass, so they always get a fair shot at calling it.
- If you pass instead of calling, the next person gets to call that same play, and it keeps moving around like that until someone plays over it.
- A call flips over every card in that play. If even one of them isn't the claimed rank it was a bluff and whoever played it picks up the whole pile, and if they were all real then the caller picks up the whole pile instead. The face up ace of spades from the first play never gets checked (it's face up, everyone already saw it).
- A call ends the round, and whoever was right starts the next one with any rank they want. If being right also means their hand is empty, the next person starts it instead.

### when everyone passes

- If everyone passes, it comes back to whoever made the last play, and they can either put down more of the same rank or pass too.
- If they pass as well, the pile gets thrown out for good (nobody picks it up) and they start a new round with any rank. If they're already out by that point the pile still gets thrown out, and the next person starts.

### going out

- Playing your last cards doesn't make you out right away, your last play has to survive first. That means someone plays over it, everyone passes on it, or someone calls it and you were telling the truth. If you get caught lying on it you pick up the pile like anyone else and keep going.
- First one out wins, and everyone else keeps playing for the other places.
- It ends when there's only two people left (or as soon as someone goes out, if it's a 2 player game), and out of those two whoever is holding more cards comes last.
- If someone drops off in the middle of a game, the host can skip their turn so you're not all stuck waiting.

## house rules

The host turns these on or off in the lobby before dealing.

- Heat (on by default). Every call costs the loser extra cards on top of the pile, because whoever was right gets to hand over random cards from their own hand. It's one card for every two plays in the pile and 4 at most, so 2 or 3 plays is 1 card, 4 or 5 is 2, 6 or 7 is 3, and 8 or more is 4.
- Brvtal mode, odd +2. If you call an honest play on an odd rank (A, 3, 5, 7, 9, J or K) you get 2 more cards on top of everything else, handed over by the person you wrongly called.
- Brvtal mode, halves. On an even rank, a card worth exactly half of it counts as real. Aces are worth 1, so an ace passes as a 2, a 2 as a 4, a 3 as a 6, a 4 as an 8, a 5 as a 10 and a 6 as a queen (odd ranks work like normal).

The version most of the internet plays (Cheat, or Bullshit in the US) makes every play go one rank up from the last one, so nobody ever picks what they claim. Here the round sticks to one rank until someone calls or everyone passes, and whoever wins a call picks the next rank, which gives you way more room to lie.

## controls

Click or tap cards to pick them, pick a rank if you're starting the round, then hit play. The keys are space to play, p to pass, b to call bluff, a to pick all matching cards and esc to unselect, and you can sort your hand by rank or suit or just drag cards around into whatever order you like.

On a phone the whole hand wraps into rows instead of scrolling sideways (the scrolling used to make you pick cards by accident every time you swiped). Tapping picks a card, sliding your finger across the hand only peeks at cards and never picks anything, and holding a card for a moment lets you drag it somewhere else.

Settings has the background (rangoli or the old swirl), the card style, typewriter lettering if you don't like the pixel font, the crt and vhs effects and a toggle for the intro.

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

The music is still the Balatro OST (LouisF's, in Maxim Tsai's mix where every track plays at once), which obviously isn't mine. It's only here because it fits, and it'll get replaced once I find someone to make one for this *properly*.
