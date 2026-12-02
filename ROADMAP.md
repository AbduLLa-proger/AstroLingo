# AstroLingo roadmap

This roadmap tracks the working project. **Completed** items have corresponding implementation in the source. **In Progress** is reserved for work that has started. **Planned** covers the next implementation milestones, and **Future** covers later platform and product work.

## Completed

### Gameplay

- Single-asteroid arcade loop with a starting countdown, timed approaches, a shot on correct translation, and life loss when an asteroid reaches the ship. [Game scene](src/game/scenes/GameScene.ts)
- Mission and Endless objectives, three difficulty options, progressive waves, and a maximum asteroid speed. Mission ends after the final accepted shot resolves. Endless ends when the last life is lost. [Difficulty and wave rules](src/game/config/difficulty.ts) · [Game app](src/App.tsx)
- Scores, combo multipliers up to ×4, victory and defeat summaries, and personal bests stored locally by mode and difficulty. [Scoring rules](src/game/config/scoring.ts) · [Game app](src/App.tsx)
- Pause and resume, automatic pause on tab switches, and restart through a typed React–Phaser event bridge. [Game app](src/App.tsx) · [Game events](src/game/GameEvents.ts) · [Game scene](src/game/scenes/GameScene.ts)
- Asteroid variants, a parallax star field, a gradient laser with muzzle and impact flashes, explosions, and procedural audio. [Game scene](src/game/scenes/GameScene.ts) · [Game audio](src/game/audio/gameAudio.ts)

### Vocabulary and web interface

- 242 Russian-to-English prompts across 11 topics, an **All words** pool, and topic selection from the menu. Prompts have a single-word primary answer, and some accept additional translations. [Dictionary](src/data/words.ts) · [Game app](src/App.tsx)
- Shuffled vocabulary cycles, missed-word feedback, and a retry that prioritizes words missed in the most recent run. [Word queue](src/game/utils/wordOrder.ts) · [Game app](src/App.tsx)
- Standalone web client with Mission and Endless cards, difficulty-specific records, a responsive game view, and compact controls for a reduced viewport. The compact layout already mirrors the current word near the input. [Game app](src/App.tsx) · [Layout styles](src/App.css)

## In Progress

No implementation task is currently tracked here. Topic progress is the next planned milestone.

## Planned

### 1. Track vocabulary progress by topic

- [ ] Give vocabulary entries stable identifiers. Store distinct correctly translated words in the browser and show the count for the selected topic, such as **Kitchen · 8 of 22**.
- [ ] Count each word once toward its topic, including when it appears in **All words**. Keep progress when the player reloads the app or starts another run.
- [ ] Track missed words across runs for personalized repetition. Use that history to prioritize recurring mistakes alongside the existing last-run review.
- [ ] Expand thematic categories and accepted translations. Keep a natural one-word answer available for every timed prompt and add context where the source word is ambiguous.
- [ ] Tag and organize vocabulary by CEFR levels A1–C2. Keep vocabulary level separate from the Easy, Normal, and Hard settings that control reaction time.

### 2. Move the prompt and separate objectives from gameplay

- [ ] Move the active Russian word from the asteroid sprite to a dedicated React panel above the answer field. Keep the displayed prompt, input validation, and active target synchronized through countdowns, shots, impacts, and restarts.
- [ ] Split **Game Objective** and **Gameplay** into independent selections. Keep **Mission** as a finite sequence of waves and **Endless** as a run that lasts until the final life is lost. Gameplay selection controls how asteroids spawn and how the player targets them.
- [ ] Introduce **Classic** as the explicit single-asteroid option. Carry forward the current timing and behavior for Mission and Endless.
- [ ] Add a shared Phaser asteroid controller for spawn, movement, target identity, hit resolution, collision, and cleanup. Use it for Classic and Survival, while exposing only the prompt and relevant events to React.
- [ ] Add **Survival** with multiple asteroids on screen. Automatically prioritize the asteroid with the shortest estimated time to impact, resolve ties predictably, and bind a submitted answer to its target until the shot resolves.

### 3. Validate effects and mobile play

- [ ] Extend the existing laser effects for Survival targeting. Verify the link between the active target, shot, and impact while keeping shot timing consistent.
- [ ] Profile gameplay on mobile hardware, especially with multiple asteroids. Measure frame time and check that tweens, particles, and textures remain bounded across restarts.
- [ ] Validate mobile layout, safe areas, rotation, keyboard resizing, and focus on real Android and iOS devices. Cover start, input, pause, results, and restart on short screens.

### 4. Launch the Telegram Mini App

- [ ] Add a platform adapter for Telegram and preserve the standalone browser entry point. Integrate WebView lifecycle, viewport and safe-area handling, and native navigation where appropriate.
- [ ] Verify Mission, Endless, Classic, and Survival in the Telegram WebView. Establish account and data boundaries before adding identity-dependent features.

## Future

- [ ] **Profile and synced progress.** Add player profiles and persist vocabulary progress and records across devices once account support is in place.
- [ ] **Daily Challenge.** Provide a shared daily vocabulary pool and consistent rules for comparable runs.
- [ ] **Leaderboard.** Add rankings keyed to comparable game objectives, gameplay settings, and challenge rules.
- [ ] **Achievements.** Recognize learning milestones and gameplay accomplishments.
- [ ] **Settings.** Add sound controls and gameplay preferences, then store them with the appropriate local or synced scope.
- [ ] **Telegram Stars.** Evaluate optional monetization after the Mini App and account flows are established. Define purchase fulfillment and recovery before enabling paid features.
