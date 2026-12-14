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
- When the game ends everyone gets a verdict, worked out from the whole game. Smooth criminal for whoever got away with the most lies, lie detector for whoever caught the most, trust issues for calling honest plays, human vacuum for eating the most cards and so on (and if you did nothing notable you get called an NPC, sorry).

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
- If someone drops off in the middle of a game, the host can skip their turn so you're not all stuck waiting, or drop them from the game.
- Hitting leave in the middle of a game (or getting dropped) throws your cards out and you're done for that game. If that leaves only two people, the game ends right there, same as if someone had gone out.
- If someone opens the link while a game is going, they get to watch, and they're dealt in when the host deals the next one. The host can also deal them in straight away, which takes cards off whoever has the most until everyone's about even.

## house rules

The host turns these on or off in the lobby before dealing.

- Heat (on by default). Every call costs the loser extra cards on top of the pile, because whoever was right gets to hand over random cards from their own hand. It's one card for every two plays in the pile and 4 at most, so 2 or 3 plays is 1 card, 4 or 5 is 2, 6 or 7 is 3, and 8 or more is 4.
- Brvtal mode, odd +2. If you call an honest play on an odd rank (A, 3, 5, 7, 9, J or K) you get 2 more cards on top of everything else, handed over by the person you wrongly called. They get to pick which 2 (unless that's all they've got left, then they just go).
- Brvtal mode, halves. On an even rank, a card worth exactly half of it counts as real. Aces are worth 1, so an ace passes as a 2, a 2 as a 4, a 3 as a 6, a 4 as an 8, a 5 as a 10 and a 6 as a queen (odd ranks work like normal).

The version most of the internet plays (Cheat, or Bullshit in the US) makes every play go one rank up from the last one, so nobody ever picks what they claim. Here the round sticks to one rank until someone calls or everyone passes, and whoever wins a call picks the next rank, which gives you way more room to lie.

## face cards

These are house rules too, each one with its own switch in the lobby, and they're all off unless the host turns them on. The idea is that every face card gets an ability (and aces, which aren't face cards but get one anyway). Every ability needs a play of at least 2 cards, so a single jack or king never does anything special.

### jacks

If you play 2 or more cards as jacks, at least one of them isn't a jack, and that play survives, meaning someone plays over it or everyone passes and it comes back to you, you get to throw one card from your hand out of the game. It doesn't happen right away though. You wait until the round is over (the pile gets thrown out or someone picks it up), so nobody hears about your jacks while the round's still going. Then you pick the card, it goes out face up so everyone sees it, and nobody can call it.

It only works on a lie, real jacks get nothing. Throwing the card out does give away that you lied, but by then the round's over and the pile's gone, so there's nothing left for anyone to call.

- If the card you throw out was your last one you're out right there, and if you were the one leading the next round the person after you leads instead.
- There are only 4 jacks in the deck, so two different people claiming 2 jacks in the same round means somebody's lying.

### queens

If you play 2 or more cards as queens with at least one real queen in there, get called, and at least one of them isn't a queen, you pick up the pile like normal (heat and all), but you also get to pick the rank for the next round instead of the person who caught you. Whoever leads next (the caller, or the person after them if being right put them out) has to start on that rank. They can't pass because they're starting the round, and they can't pick their own rank, so if they don't have the one you picked, their first play has to be a lie, and you're usually the one sitting right there to call it.

All fake queens get nothing, you have to actually have a queen in there. You also just picked up the whole pile, so you know a lot of cards at that point. If you're holding all 4 of something, picking that rank means their first play is a guaranteed lie. With halves on a 6 counts as a queen, so a 6 in there doesn't make it a lie.

### kings

If you play 2 or more cards as kings, every one of them really is a king, and someone calls it anyway, they pick up the pile like normal and you get to look at one of their cards. You get their hand face down, pick one and it flips over for you and nobody else (everyone else just sees that you peeked).

You pick from the hand they had *before* picking up the pile, otherwise you'd keep landing on cards you put down yourself, and the cards get shuffled before you see them so where one sits tells you nothing. K is an odd rank, so with odd +2 on they take 2 more as well. If those kings were your last cards you just go out and there's no peek.

### aces

On your turn you can play all 4 real aces in any round, even when the round is 7s or whatever else. Nobody can call it. Instead a duel starts between you and the player after you, who's the person who'd be calling you. It never happens in the first round of the game, since that's always aces anyway, and it needs at least 3 players still in (someone has to judge it) and at least a card left in both your hands.

You both secretly pick any rank, A to K, and it doesn't have to be one you're holding. Then the game looks at the hand of the player after the two of you, and whoever picked the rank that player is holding more of wins. Say you pick 2s and they've got three 2s, that's 3 for you. Nobody sees what anyone picked, just who won. If you take longer than 20 seconds it picks a random rank for you.

- Whoever wins, one of the 4 cards (picked at random) gets thrown out of the game for good. The loser picks up the whole pile with the other 3 in it, plus 1 random card from the winner's hand (unless that's the winner's last card). The round ends there and the winner leads the next one.
- Once an ace has been burned like that, 4 aces never starts a duel again for the rest of the game, and aces go back to being a normal rank.
- On a tie the 4 cards come off the pile and the two of you take 2 each. The round carries on with whatever rank it was before, and duels are still possible later.

Only the real 4 aces start a duel, so a duel starting tells everyone you had them, and 4 fake aces are just a normal play that can be called. There's only one duel a round, and once a duel has a winner it's over for good since only 3 aces are left, but after a tie all 4 are still around so whoever ends up with them can start another one later.

### if someone takes too long

Everyone gets a minute for each move. With 15 seconds left a countdown shows up (and it starts ticking at 10), and if the minute runs out the game moves for you: you pass if you're allowed to, and if you're not (you're opening, starting a round, or a queen made you lead) it puts down your lowest card as exactly what it is. The clock starts over after every move, so winning a call still gives you a full minute to lead.

The face card abilities have their own shorter clock. The game waits while someone's picking a card, a rank or which card to peek at, but only for 20 seconds, and then it picks for them at random. The duel works the same way, if someone never finishes it they count as not having snapped at all. So someone dropping off can't hold up the whole table. Bots use all of these as well.

## tournaments

If one game isn't enough, the host can flip on "tournament" in the lobby and pick how many games it runs for (anywhere from 3 to 9, 5 by default, and it needs at least 3 people, bots count). House rules work the same as always and stay the same for the whole thing.

Every game hands out points by where you finished, so in a game of 5 the first one out gets 4 and whoever's last gets nothing, and walking out of a game gets you nothing for that one either. After each game you see the standings and the host deals the next one (or ends it early, which still crowns someone). At the end there's a results screen with the champion, everyone's place in every game and a title for each person that's theirs alone, worked out from the whole tournament (who got away with the most lies, who caught the most bluffs, who ate the most piles, who came back from nowhere, who came last a suspicious number of times and so on). Anyone who shows up halfway through watches and gets to play the next one.

## controls

Click or tap cards to pick them, pick a rank if you're starting the round, then hit play. The keys are space to play, p to pass, b to call bluff, a to pick all matching cards, esc to unselect and space to snap in a duel, and you can sort your hand by rank or suit or just drag cards around into whatever order you like.

On a phone the whole hand wraps into rows instead of scrolling sideways (the scrolling used to make you pick cards by accident every time you swiped). Tapping picks a card, sliding your finger across the hand only peeks at cards and never picks anything, and holding a card for a moment lets you drag it somewhere else.

Settings has the background (rangoli or the old swirl), the card style, typewriter lettering if you don't like the pixel font, the crt and vhs effects and a toggle for the intro.

## bots

If nobody's around, hit "play with bots" on the home screen, or have the host add some in the lobby next to your friends (pick one, grab a random one, or fill up the table). The bots are a cast of characters instead of easy/normal/hard, because in bluff *how* someone plays matters way more than how good they are, and each one keeps the same habits every game so you can actually learn them.

| | who | what they're like |
|---|---|---|
| ★ | Pip | new to this, lies a lot and badly, and takes ages when it does |
| ★ | Mochi | calls bluff on basically everything |
| ★ | Biscuit | too nice to lie, but sure everyone else is |
| ★★ | Juno | plays it straight and calls when the numbers don't add up |
| ★★ | Rook | loves a bluff, especially on a small pile |
| ★★ | Sable | sets traps and never forgets who caught her |
| ★★★ | Ghost | barely lies, rarely calls, and it's usually right when it does |
| ★★★ | Raven | lies about half the time and loves a trap |
| ★★★ | Viper | reads your timing and bluffs into whoever never calls |

The stars are how sharp they are. One star bots only really know their own hand and what's been claimed this round, so they fall for everything (and they're slow when they lie, so you can read them). Two star bots count claims like a person would, remember who's been caught and hold grudges. Three star bots track where every card could be (everything flipped in a call, who picked up which pile, and who passed on what, since someone who passes on 9s probably doesn't have any), learn how often each of you lies and calls and how long you take when you're lying, and only call when the odds and the size of the pile make it worth it. They'll also dump the cards they can't get rid of honestly, split a set to keep some for later and lead four fake 7s while sitting on the real ones, just to put them down later and watch someone call "impossible" (they won't fall for that one themselves though). They mess with their own timing now and then too, so don't trust a three star bot that hesitates.

A lot of how they play came from recorded games with my friends, which is also how I found out that playing honestly and barely ever calling is annoyingly strong.

They only ever get what a player at the table would see, so they can't peek either. They run on the room server, so they keep playing even if the host's tab is in the background.

### recording games

The host can flip "record games" in the lobby, and then anyone can download each game as a .json file once it ends (or later from "download last game" in the lobby). It has everyone's starting hand and then one line per move with the hand that player was holding, what was on the table, what they did, how long they took to do it and what happened after. I'm collecting these from games with my friends so the bots can learn how real people lie.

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
- `assets/` is the art, the music and the background shaders

## hosting

```
npx wrangler login
npm run deploy
```

That builds the site and pushes it along with the worker. If your Cloudflare login has more than one account, set `CLOUDFLARE_ACCOUNT_ID` to the one that owns the domain. The domain is set in `worker/wrangler.toml`, change it if you're running your own copy.

The music is ["Apes n' Japes (Kafi Mix)"](https://soundcloud.com/siddhi-846244093/apes-n-japes-kafi-mix) by Siddhi (me), and it's up on SoundCloud if you want it outside the game (the [first version](https://soundcloud.com/siddhi-846244093/apes-n-japes) is up there too). It used to be the Balatro OST, which obviously wasn't mine, so I made my own, and then I went back and redid it after digging into how LouisF actually made the Balatro theme. It's a lofi loop in 7/4 on raga Kafi with a wobbly synth lead that slides between notes like a meend, a tanpura drone, tabla and bells answering the tune, and it's written fast and then slowed down to 70% so it sits back and drags a little like an old tape.

## license

The code is MIT (see `LICENSE`), so take it apart, fork it, run your own server, whatever you want. The art, the music and the background shaders (everything in `assets/`, plus the screenshots in `docs/`) are CC BY-NC-SA 4.0 instead (see `LICENSE-ASSETS`), which means you can use them in mods and fan stuff as long as you credit me, keep it non-commercial and share your changes the same way. I just don't want someone putting a reskin of this up on a store and charging for my song. The fonts aren't mine, they keep their own licenses.
