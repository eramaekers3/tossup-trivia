# Tossup trivia

Live multiplayer quiz bowl with 2,769 questions. Play it at https://tossup-trivia.vercel.app

No framework: plain HTML, CSS and JavaScript. Hosted on Vercel, with Supabase for live rooms and optional accounts.

## Run it

```
npm install
npm start
```

This uses the live Supabase project, so rooms and accounts you make locally are real.

## What's where

| File | What it does |
|---|---|
| `src/index.html` | Every screen and all styling |
| `src/app.js` | Screens, lobby, game and home page |
| `src/engine.js` | Rules: reading, buzzing, judging answers, scoring, bots |
| `src/net.js` | Live rooms over Supabase Realtime. Rooms store nothing |
| `src/account.js` | Accounts and saving stats |
| `src/progress.js` | XP, levels and badges |
| `src/car.js` | Car mode: reading aloud and listening |
| `src/motion.js` | Animations and the load-in screen |
| `src/questions.json` | The question bank |
| `src/ear/` | Listens for answers on the phone itself, about 11 MB (models from [sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx), Apache 2.0) |
| `src/voice/` | Recorded car mode voice, about 129 MB |
| `src/icon.svg` | App icon |
| `build.mjs` | Builds the site into `public/` |
| `voice/` | How the voice is recorded |
| `supabase/` | Database tables and the account service |
| `tests/` | Browser tests. Run with `npm test` |

## Questions

Each one looks like this:

- `c` category: lit, his, sci, art, geo, myt, soc or pop
- `d` difficulty: 1 easy, 2 medium, 3 hard
- `q` the question. Text before ` * ` is the bold part worth 15
- `a` the answer. Underscores mark the part a player has to say
- `x` other answers to accept
- `id` its position in the list. Phones remember seen questions by id, so add new ones at the end and don't reorder

If you change a question's wording, record it again (see `voice/README.md`) or car mode will still read the old one. If you add a question or change an answer, also run `voice/words.py` so car mode can hear it.

## Publishing

Vercel runs `node build.mjs` and serves `public/`. Changes in `supabase/` are applied separately in Supabase.
