# bluff

Bluff, the card game where you lie to your friends, but in a browser. I built this so me and my friends could fuck around and play it together, so it's not an entirely serious project. It's fun though, and it plays the way we play it in Jammu.

## how we play

- The whole deck gets dealt out. Whoever has the ace of spades has to show it, and the game always starts with them putting it down. That first ace is never a bluff, but they can slip more cards in with it and call them aces too.
- Then it goes around. You put down 1 to 4 cards and say they're the round's rank (they don't have to be), or you pass.
- If you think someone lied, call bluff before the next person moves. Liar takes the pile, or you do if they were honest. Whoever was right starts the next round with any rank.
- If everyone passes, the pile is gone for good and the person after whoever played last starts fresh.
- First one out of cards wins, as long as their last play survives.

## running it locally

```
npm install
npm run dev:server   # the room server, on :8787
npm run dev          # the site, on :5173
```

Open a few tabs and pick "join as someone new" in each one if you want to play against yourself.

## how it works

The site is static (Vite and React), so GitHub Pages is enough for it. The rooms live on a Cloudflare Worker, one Durable Object per room, and that's the only thing that knows everyone's hands. Your browser only ever gets your own cards, so no peeking through devtools.

- `shared/engine.ts` is the rules, with tests next to it
- `shared/room.ts` handles seats, the host and what each player is allowed to see
- `worker/` is the room server
- `app/` is everything you see

## hosting

1. `npx wrangler login`, then `npm run deploy`. That prints a `bluff.<something>.workers.dev` URL.
2. Set the repo's `BLUFF_SERVER` Actions variable to that URL with `wss://` in front.
3. Turn on Pages with GitHub Actions as the source and push. The workflow builds and deploys the site.

The music is the Balatro OST, which obviously isn't mine. It's only here because it fits.
