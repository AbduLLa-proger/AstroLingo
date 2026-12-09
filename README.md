# AstroLingo

AstroLingo is a browser arcade game for practicing Russian-to-English vocabulary. Type or choose the English translation to fire your ship's laser. Correct answers build scoring combos, while asteroids that reach the ship cost a life.

## Game modes

| Mode | Objective |
| --- | --- |
| **Mission** | Clear the configured set of waves to win. The current configuration has three waves with three correct answers per wave. |
| **Endless** | Keep playing until you lose your last life. Waves continue beyond the Mission limit, and asteroid speed increases up to a cap. |

Each objective supports two gameplay options. **Classic** presents one asteroid at a time. **Survival** spawns multiple asteroids and aims the laser at the target with the least time until impact. Choose an objective, gameplay option, answer method, topic, English level, and difficulty before starting. After the run, review any missed words and use **Practice missed words** to bring them to the front of a new run.

## Answer methods

- **Typing.** Enter the English translation and press **Enter** or select **Fire**. This is the default on larger screens.
- **Multiple Choice.** Tap one of four translations or press `1`–`4` on a physical keyboard. This is the default on compact screens and in the Telegram Mini App on Android and iOS. After a wrong choice the game reveals the correct translation briefly, then changes the question while the asteroids continue to fly. A single-word selection opens a new attempt after the next impact.

An explicit selection is saved in the browser and applies to both objectives and gameplay options.

## Current features

- **Vocabulary.** The dictionary has 302 prompts across 13 topics, including Kitchen, Fruits, Vegetables, Computers, and Travel. Each prompt has a one-word answer. Selected prompts accept natural alternatives such as `eggplant` and `aubergine`. Progress and priority for previously missed words follow the selected topic and English level. Both are saved in the browser.
- **English levels.** A1–C2 are approximate practice groupings assigned to each prompt. **All levels** includes the full vocabulary of the chosen topic. **All words** offers a pool for every level. The level tags use published learner vocabulary research as a guide. [Oxford word lists](https://www.oxfordlearnersdictionaries.com/us/about/wordlists/oxford3000-5000.html) · [English Vocabulary Profile](https://www.cambridge.org/core/journals/english-profile-journal/article/completing-the-english-vocabulary-profile-c1-and-c2-vocabulary/418955FC7ED2455E98A499BC40C2C816)
- **Difficulty and scores.** Easy, Normal, and Hard change how much time you have to translate. Runs start with three lives, combo multipliers reach ×4, and the browser stores separate records for each objective, gameplay option, difficulty, and answer method.
- **Game feedback.** The HUD shows score, lives, and wave progress. Countdown and wave transitions frame the action. Missed words appear after collisions and in the victory or defeat summary.
- **Hints.** Enable hints before a run to start with one charge. A hint reveals the full English translation of the current word. The charge returns after 60 seconds of play and recharge pauses with the game.
- **Controls and presentation.** The game supports pause and resume, automatic pause when switching tabs, and a compact layout when the visible viewport shrinks. Phaser renders asteroid variants, a parallax star field, a gradient laser, and asteroid explosions. The Web Audio API synthesizes sound effects.
- **Start menu.** Choose Classic or Survival, compare personal bests for Mission and Endless, and select a topic from the grid. Start remains visible while the settings scroll on short screens.

## Getting started

Use Node.js 24 and Yarn 4.

```bash
yarn install
yarn dev
```

The development server runs at [http://localhost:3100](http://localhost:3100) by default. Vite serves the browser app and its local assets.

| Command | Purpose |
| --- | --- |
| `yarn typecheck` | Check TypeScript without building a bundle |
| `yarn lint` | Run ESLint |
| `yarn test` | Run gameplay and vocabulary progress tests |
| `yarn build` | Check TypeScript and create the production bundle in `dist/` |
| `yarn preview` | Serve the production bundle locally after a build |

## Technology and architecture

AstroLingo uses React and TypeScript for the interface, Phaser for the game scene, and Vite for development and builds. Yarn manages dependencies, ESLint checks the code, and the Web Audio API handles procedural sound.

| Area | Responsibility |
| --- | --- |
| [React app](src/App.tsx) | Owns the menu, run settings, answer controls and validation, word queue, score, lives, wave state, and results. Stores personal bests and vocabulary progress in browser storage. |
| [Platform adapter](src/platform/useGamePlatform.ts) | Sizes the game for the visible area and connects to the Telegram bridge for Mini App launches. Routes native Back and visibility events to React. |
| [Phaser host](src/game/PhaserGame.tsx) | Lazily mounts the game, loads fonts before scene creation, and destroys the game on unmount. |
| [Phaser scene](src/game/scenes/GameScene.ts) | Owns world coordinates, asteroid movement and impacts, scene timing, and visual effects for the ship, laser, and background. |
| [Asteroid manager](src/game/asteroids/AsteroidManager.ts) | Shares spawn, flight, targeting, and cleanup logic across Classic and Survival. |
| [Game events](src/game/GameEvents.ts) | Defines typed messages for accepted answers, completed shots, asteroid hits, pause, and restart. |
| [Dictionary](src/data/words.ts) and [game rules](src/game/config) | Hold themed prompts, accepted translations, and the rules for difficulty, scoring, and wave progression. |

React validates answers and asks Phaser to reserve a target before awarding points. Classic advances the prompt when the next asteroid is ready. Survival advances it when the shot is accepted. Frame-by-frame movement stays inside Phaser.

## Roadmap

The next milestones are validating both answer methods on physical mobile devices and planning cross-device progress. Later work includes Daily Challenge and community features. See the [project roadmap](ROADMAP.md) for status and sequencing.

### Telegram Mini App

AstroLingo can start as a browser game or connect to Telegram as a Mini App. In Telegram it requests the expanded view, accounts for Telegram's safe-area and viewport updates, and pauses when minimized. Back opens the pause menu during a run and returns to the main menu from pause or results. [Telegram Mini Apps API](https://core.telegram.org/bots/webapps)

To test on a phone, run `yarn build`, serve `dist/` at the root of an HTTPS URL, and configure that URL as a Mini App for your bot in BotFather. Open the Mini App from the bot and check the four-answer layout in Multiple Choice and the keyboard layout in Typing. [Telegram launch options](https://core.telegram.org/bots/webapps#implementing-mini-apps) · [HTTPS URL requirement](https://core.telegram.org/bots/api#webappinfo)
