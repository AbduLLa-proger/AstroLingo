# AstroLingo

AstroLingo is a browser arcade game for practicing Russian-to-English vocabulary. Translate the word on an incoming asteroid to fire your ship's laser. Correct answers build scoring combos, while asteroids that reach the ship cost a life.

## Game modes

| Mode | Objective |
| --- | --- |
| **Mission** | Clear the configured set of waves to win. The current configuration has three waves with three correct answers per wave. |
| **Endless** | Keep playing until you lose your last life. Waves continue beyond the Mission limit, and asteroid speed increases up to a cap. |

Choose a mode, a vocabulary topic, and a difficulty before starting. Type the English translation and press **Enter** or select **Fire**. After the run, review any missed words and use **Practice missed words** to bring them to the front of a new run.

## Current features

- **Vocabulary.** The dictionary has 242 prompts across 11 topics, including Kitchen, Fruits, Animals, Travel, School, and Daily Actions. Each prompt has a one-word answer. Selected prompts accept natural alternatives. Topics and **All words** use shuffled queues.
- **Difficulty and scores.** Easy, Normal, and Hard change how much time you have to translate. Runs start with three lives, combo multipliers reach ×4, and the browser stores separate records for each mode and difficulty.
- **Game feedback.** The HUD shows score, lives, and wave progress. Countdown and wave transitions frame the action. Missed words appear after collisions and in the victory or defeat summary.
- **Controls and presentation.** The game supports pause and resume, automatic pause when switching tabs, and a compact layout when the visible viewport shrinks. Phaser renders asteroid variants, a parallax star field, a gradient laser, and asteroid explosions. The Web Audio API synthesizes sound effects.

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
| `yarn build` | Check TypeScript and create the production bundle in `dist/` |
| `yarn preview` | Serve the production bundle locally after a build |

## Technology and architecture

AstroLingo uses React and TypeScript for the interface, Phaser for the game scene, and Vite for development and builds. Yarn manages dependencies, ESLint checks the code, and the Web Audio API handles procedural sound.

| Area | Responsibility |
| --- | --- |
| [React app](src/App.tsx) | Owns the menu, run settings, translation input and validation, word queue, score, lives, wave state, and results. Stores personal bests in browser storage. |
| [Phaser host](src/game/PhaserGame.tsx) | Lazily mounts the game, loads fonts before scene creation, and destroys the game on unmount. |
| [Phaser scene](src/game/scenes/GameScene.ts) | Owns world coordinates, asteroid movement and impacts, scene timing, and visual effects for the ship, laser, and background. |
| [Game events](src/game/GameEvents.ts) | Defines typed messages for accepted answers, completed shots, asteroid hits, pause, and restart. |
| [Dictionary](src/data/words.ts) and [game rules](src/game/config) | Hold themed prompts, accepted translations, and the rules for difficulty, scoring, and wave progression. |

React validates the answer and sends an event to Phaser. Phaser resolves the shot and reports when the next prompt can appear. This keeps frame-by-frame movement inside the scene.

## Roadmap

The next milestones are vocabulary progress by topic, a React prompt panel, and a separate Gameplay selection for Classic and Survival. Mission and Endless will remain the game objectives. Later work includes a Telegram Mini App, Daily Challenge, and community features. See the [project roadmap](ROADMAP.md) for status and sequencing.

### Telegram Mini App

The current game runs as a standalone web app. The planned Telegram integration will add WebView lifecycle handling, safe-area and keyboard support, and Telegram account integration for features that need it. The browser version will remain playable independently.
