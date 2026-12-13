# AstroLingo roadmap

This roadmap tracks the working project. **Completed** items have corresponding implementation in the source. **In Progress** is reserved for work that has started. **Planned** covers the next implementation milestones, and **Future** covers later platform and product work.

## Completed

### Architecture

- Defined account validation, device-local fallback, storage boundaries, and merge rules for cross-device progress. [Cross-device progress design](docs/progress-sync.md)
- Implemented server-side Telegram launch validation and a one-hour, encrypted session cookie. Background sign-in preserves local play. Added tests for invalid signatures, expired launch data, missing secrets, rejected origins, and tampered sessions. [Session endpoint](api/session/telegram.ts) · [Authorization tests](tests/telegramAuth.test.mjs)
- Authorization tests now load the emitted Node.js ESM files in an isolated directory. This catches runtime import paths that refer to TypeScript sources absent from the Vercel Function. [Authorization tests](tests/telegramAuth.test.mjs)

### Gameplay

- Independent Mission and Endless objectives and Classic and Survival gameplay settings. Both gameplay options keep the three-life limit. [Game app](src/App.tsx) · [Gameplay configuration](src/game/config/gameplay.ts)
- Classic runs with one asteroid at a time and the original countdown, flight timing, and response to missed words. Survival uses independently moving asteroids, automatic spawns, and a six-asteroid limit. [Game scene](src/game/scenes/GameScene.ts) · [Asteroid manager](src/game/asteroids/AsteroidManager.ts)
- Survival highlights the target with the shortest time to impact. A shot reserves one target before the score or prompt changes. A collision costs one life and keeps the current word and answer draft. [Target selection](src/game/asteroids/targeting.ts) · [Game app](src/App.tsx)
- Mission and Endless objectives, three difficulty options, progressive waves, and a maximum asteroid speed. Mission ends after the final accepted shot resolves. Endless ends when the last life is lost. [Difficulty and wave rules](src/game/config/difficulty.ts) · [Game app](src/App.tsx)
- Scores, combo multipliers up to ×4, victory and defeat summaries, and personal bests stored locally by objective, gameplay, and difficulty. Classic retains the existing record keys. [Scoring rules](src/game/config/scoring.ts) · [Gameplay configuration](src/game/config/gameplay.ts)
- Pause and resume, automatic pause on tab switches, restart, and return to menu through a typed React–Phaser event bridge. Survival flight and spawning pause during wave transitions. [Game app](src/App.tsx) · [Game events](src/game/GameEvents.ts) · [Game scene](src/game/scenes/GameScene.ts)
- **Restart** in the pause menu starts a fresh countdown with the current objective, gameplay, topic, and difficulty. It resets the run while keeping personal bests. [Game app](src/App.tsx)
- Optional hints can be enabled before a run. The single charge reveals the full English translation of the current word and recharges after 60 seconds of play. Pause freezes the countdown. [Game app](src/App.tsx) · [Game scene](src/game/scenes/GameScene.ts)
- Asteroids render 15% smaller in Classic and Survival. The Survival target marker scales with them. [Asteroid manager](src/game/asteroids/AsteroidManager.ts)
- Asteroid variants, a parallax star field, a gradient laser with muzzle and impact flashes, explosions, and procedural audio. [Game scene](src/game/scenes/GameScene.ts) · [Game audio](src/game/audio/gameAudio.ts)

### Vocabulary and web interface

- Typing and Multiple Choice work with either gameplay option and objective. Compact screens and mobile Telegram default to Multiple Choice. The game saves an explicit choice and keeps personal bests separate by answer method. Existing Typing records retain their keys. [Game app](src/App.tsx) · [Start menu](src/components/StartMenu.tsx) · [Record keys](src/game/config/gameplay.ts)
- Multiple Choice presents four unique translations with touch controls and optional number keys. A wrong choice reveals the answer for 400 ms of play and advances the question while asteroids continue moving. The collision path and feedback timer coordinate to advance the question once. [Answer panel](src/components/MultipleChoiceAnswers.tsx) · [Answer generation](src/game/utils/generateAnswerOptions.ts) · [Tests](tests/multipleChoice.test.mjs)
- 302 Russian-to-English prompts across 13 topics, including 25 prompts each in **Vegetables** and **Computers**. The menu supports each topic and an **All words** pool. Prompts have a single-word primary answer, and some accept additional translations. [Dictionary](src/data/words.ts) · [Game app](src/App.tsx)
- **English level** filters the selected topic by A1–C2 and applies to progress, missed-word practice, and each vocabulary cycle. Every level has enough prompts for a Mission in **All words**. Empty topic and level combinations receive a message in the menu. [Dictionary](src/data/words.ts) · [Game app](src/App.tsx)
- Shuffled vocabulary cycles, Classic missed-word feedback, and a retry that prioritizes unresolved words from the most recent run. Survival adds the unresolved prompt to review when the run ends in defeat. [Word queue](src/game/utils/wordOrder.ts) · [Game app](src/App.tsx)
- An active Russian prompt appears in a responsive React panel above the input. [Game app](src/App.tsx) · [Layout styles](src/App.css)
- The refreshed start menu uses separate **Classic** and **Survival** cards, independent **Mission** and **Endless** objectives with their records, a topic grid, and level options. Touch and keyboard navigation were verified at 320 × 340 CSS pixels with the Start area visible. [Start menu](src/components/StartMenu.tsx) · [Menu styles](src/components/StartMenu.css)
- The topic picker shows how many distinct words the player has translated. Accepted answers count toward their topic and **All words**. Stable word IDs keep progress across runs and page reloads in the same browser. [Dictionary](src/data/words.ts) · [Progress storage](src/data/wordProgress.ts) · [Game app](src/App.tsx)
- Missed prompts are tracked by word ID across runs in the browser. New runs prioritize up to three words with unresolved misses from the selected topic, and each accepted translation offsets one miss. **Practice missed words** places the last run's missed prompts first. [Miss history](src/data/missedWordHistory.ts) · [Word queue](src/game/utils/wordOrder.ts)
- Automated checks cover target priority, Survival timing, legacy records, shot requests during pause and teardown, unique word IDs, topic progress, and the review queue. [Gameplay tests](tests/gameplay.test.mjs) · [Vocabulary tests](tests/wordProgress.test.mjs) · [Miss history tests](tests/missedWordHistory.test.mjs)

## In Progress

### Validate Survival and mobile play

- [x] Play through Survival Mission in Chrome with mobile viewport and touch emulation. Verify Easy, Normal, and Hard timing, both keyboard resize paths, portrait and landscape, touch Fire, Enter, pause, restart, victory, and defeat.
- [x] Preserve canvas proportions when the viewport is short and allow the results panel to scroll with a hidden scrollbar. Verify access to the summary and **Practice missed words** at 320 × 340 CSS pixels. [Layout styles](src/App.css)
- [x] Review Samsung Galaxy S22 Ultra screenshots of a Survival run with the Android keyboard open and the defeat screen. The keyboard left a narrow playfield, and the retry settings displaced some of the results.
- [x] On short screens, place **Hint** beside **Fire** and fill the side space with the existing background art. At 390 × 388 CSS pixels in Chrome emulation, the playfield grew from 184 to 212 CSS pixels in height. Collapse retry options under **Change settings** so the score, missed words, and main actions have more space. [Game app](src/App.tsx) · [Layout styles](src/App.css)
- [x] Record a desktop Chrome emulation baseline for the menu and Survival and compare resource counts after repeated restarts.
- [x] Verify Typing on desktop and Multiple Choice at 320 × 340 CSS pixels in Chrome. Exercise all four gameplay and objective combinations, pause and restart during answer feedback, an impact during feedback, and single-word retry.
- [ ] Repeat the checks on physical Android and iOS devices. Verify the native keyboard, safe areas, rotation, focus, menu response, and Survival frame times with multiple asteroids.

#### Performance before the main menu refresh

Measured on 2026-12-03 using the production build over loopback in headless Chrome 158.0.8127.89 on Windows with an Intel Core i5-11300H and Iris Xe WebGL. The viewport was 390 × 844 CSS pixels at DPR 2 with 4× CPU throttling and the HTTP cache disabled.

| Metric | Samples | Median | p95 |
| --- | ---: | ---: | ---: |
| Navigation to two animation frames after Start appears | 5 | 329.3 ms | 382.3 ms |
| Topic change to progress text update | 20 | 6.2 ms | 11.2 ms |
| Interval between rendered Survival frames | 620 | 20.9 ms | 40.3 ms |
| Fire submission to the first Phaser render after the score updates | 6 | 35.7 ms | 124.6 ms |

Repeat the Survival sample on Hard with six asteroids at the start of each five-second window and two shots at roughly 1 and 2.8 seconds. Across three windows, 69 of 620 frame intervals exceeded 33.3 ms and the longest was 690 ms. Each restart returned to one canvas, seven display-list objects, six tweens, one scene timer, and eight textures when the first new asteroid was active.

#### Paired comparison after the main menu refresh

The two production builds were alternated in the same Chrome setup with the same viewport and CPU throttle. The refreshed menu uses native radio inputs and CSS. Both menus load the Phaser chunk when a run starts. The initial JavaScript and CSS together grew by about 1.7 kB gzip.

| Metric | Before median / p95 | After median / p95 |
| --- | ---: | ---: |
| Menu ready after navigation | 348.9 / 404.1 ms | 317.0 / 585.6 ms |
| Topic change to progress text update | 5.4 / 21.2 ms | 5.6 / 23.5 ms |
| Interval between rendered Survival frames | 16.9 / 28.2 ms | 16.6 / 27.5 ms |
| Fire submission to the first Phaser render after the score updates | 28.6 / 90.8 ms | 61.9 / 92.3 ms |

Each version had nine menu loads, 60 topic changes, and three five-second Survival windows with two shots per window. The startup p95 was the slowest load in each set. The six shot samples per version warrant a repeat on physical devices.

### Launch the Telegram Mini App

- [x] Add a platform adapter for Telegram. It requests the expanded view, combines the native viewport and safe areas with the browser's visible area, handles Back, and pauses when Telegram becomes inactive. [Telegram bridge](src/platform/telegram.ts) · [Platform hook](src/platform/useGamePlatform.ts)
- [x] Verify browser startup and simulate Telegram launch, resizing, keyboard, Back, and minimizing in Chrome. Check all four objective and gameplay combinations and the fallback for older clients.
- [x] Simulate an Android Telegram launch in Chrome. Check default selection, safe areas, and paused answer feedback while the Mini App is hidden.
- [x] Publish Multiple Choice to the production Mini App URL. The maintainer confirmed the updated game works. [Production release](https://github.com/AbduLLa-proger/AstroLingo/commit/04c3fc9cb9b58c2d6e007d69aa87176ca68f722b)
- [x] Verify in Chromium that a simulated Telegram launch establishes a session, a regular browser launch sends no authorization request, and a failed request leaves gameplay and local progress available.
- [ ] Verify Mission, Endless, Classic, and Survival with the updated build in the native Telegram WebView on Android and iOS. Check that the four choices fit without a keyboard, Typing fits with the keyboard open, and both respect the native safe-area values.
- [x] Configure the server secrets in Production and publish the authorization function. The first native check exposed a module-loading error in the hosted function.
- [x] Reproduce the module-loading failure with the production deployment's Vercel Node builder. Build the correction with the same builder and verify signed login, session reuse, and rejection of a modified Telegram ID using the packaged JavaScript.
- [ ] Deploy the ESM import fix and verify session creation, cookie storage, and guest fallback in native Android and iOS WebViews. [Authorization setup](README.md#configure-telegram-authorization-on-vercel)

## Planned

- [ ] Persist learned vocabulary and personal bests on the server, then wire up guest import and cross-device synchronization. Verify the same account on Android and iOS. [Storage and merge rules](docs/progress-sync.md#storage-and-merge-rules)

## Future

- [ ] **Profile.** Add a player profile using the account and progress data.
- [ ] **Daily Challenge.** Provide a shared daily vocabulary pool and consistent rules for comparable runs.
- [ ] **Leaderboard.** Add rankings keyed to comparable game objectives, gameplay settings, and challenge rules.
- [ ] **Achievements.** Recognize learning milestones and gameplay accomplishments.
- [ ] **Settings.** Add sound controls and gameplay preferences, then store them with the appropriate local or synced scope.
- [ ] **Telegram Stars.** Evaluate optional monetization after the Mini App and account flows are established. Define purchase fulfillment and recovery before enabling paid features.

### Visual updates after the cross-device milestones

- [ ] **Rounder asteroids.** Create rounder silhouettes for the existing sprite variants. Keep their crater detail and check target readability in a busy Survival wave. Preserve the current flight, impact timing, and texture budget for mobile.
- [ ] **Ship selection.** Add a cosmetic ship selector to the start menu and remember the choice on the device. Keep the current ship as the default. Use the selected texture for each run, with consistent collision timing and a laser origin that fits each sprite. Check that the selector and the additional artwork fit the mobile startup budget.
