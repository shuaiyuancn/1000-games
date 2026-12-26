# 1000 Games

A free browser arcade of low-poly games with one look and one way to play. No accounts, no ads: scores, likes and saves stay in the browser.

The catalogue in `plan/catalogue.csv` lists 525 games: 105 core games, each in five versions that change the rules, goals or levels. All 525 are built and playable. A game appears on the site only once it passes the automatic player.

## Run it

```
npm install
npm run dev        # local site
npm run build      # type-check and build the static site into dist/
npm test           # automatic player: opens every game on phone and desktop sizes
npm run posters    # re-take the poster image of every game
```

## How it is organised

- `src/engine/` is the shared frame: stage and lighting, input for touch, mouse and keyboard, sound, the score bar, pause and results.
- `src/games/` has one module per core game, and a `-more` module where later versions were added separately. `registry.ts` says which versions are ready.
- `src/app/` is the site: the For You feed, Discover, Played, the game panel and settings.
- `scripts/` holds the catalogue builder, the model downloader, the level generators and the automatic player.

Every game has a small bot. It plays the moving preview in the feed, and the automatic player uses it to check that each game starts, scores, ends and logs no errors.

## Credits

Some models are free low-poly meshes from [Polyfork](https://polyfork.dev), used under CC BY 4.0. Each one is credited in `src/data/credits.json` and on the site's Credits page. Built with three.js (MIT) and the Fredoka typeface (SIL OFL).
