# AstroLingo agent instructions

These instructions apply throughout the repository.

## Collaboration and scope

- Communicate with the maintainer in Russian.
- Create commits and push branches only with the maintainer's explicit permission for the corresponding action.
- Preserve existing functionality. Obtain approval before removing it or making an incompatible change.
- Keep edits scoped to the request and preserve existing work in the working tree.

## Tooling and TypeScript

- Use Yarn for installation, dependency management, and scripts. Keep `yarn.lock` as the dependency lockfile.
- Reuse the platform APIs and code already in the project. Add dependencies only when there is a concrete need.
- Use strict TypeScript typing. Avoid `any` and narrow `unknown` values at input and persistence boundaries. Use `import type` for type-only imports.
- Use named `export const` declarations for React components and utility functions. Follow the existing class pattern for Phaser scenes.
- Respect the app and tooling TypeScript configurations, including `noEmit`, `verbatimModuleSyntax`, and `erasableSyntaxOnly`. Use explicit class fields and assignments where TypeScript parameter properties would require emitted JavaScript.

## React and Phaser ownership

- Keep menus, forms, vocabulary selection and validation, HUD state, run outcomes, and persistence in React. Keep asteroid and ship coordinates, movement, collision timing, effects, and per-frame updates in Phaser.
- Keep world coordinates out of React state. Exchange typed, discrete events through [`GameEvents.ts`](src/game/GameEvents.ts) for game actions and outcomes. Extend `GameEventMap` when a new message is needed.
- Keep the Phaser game instance stable throughout a mounted game. Use the existing `restart-game` flow for new runs and reserve construction and destruction for the [Phaser host](src/game/PhaserGame.tsx).
- Keep frame-by-frame state out of React and avoid unnecessary re-renders. Derive values like wave progress from existing state, and use refs for queues, pending values, or other mutable data that does not render.
- Preserve the shot handoff. Reserve one target in Phaser before awarding points. Advance the prompt on acceptance in Survival and when the next turn is ready in Classic. Show victory after the final shot resolves. A restart must clear pending actions from the previous run.
- Keep game rules in [`src/game/config/`](src/game/config) and vocabulary in [`src/data/words.ts`](src/data/words.ts). Give each prompt a natural single-word primary answer, with additional valid alternatives where appropriate. Use stable word identifiers for future persisted learning progress.

## Lifecycle and mobile behavior

- Use scene-owned timers and tweens for game timing so pause and resume apply to movement and effects. Keep React input, the Phaser scene, and Web Audio synchronized on pause, resume, and restart.
- Destroy temporary objects and clean up tweens, timers, and listeners when their owner is removed. Pair event subscription and unsubscription with the same handler, including scene shutdown and destruction. Cancel pending animation-frame callbacks and stop active audio during teardown.
- Keep effects and active object counts bounded, especially on mobile. Reuse textures and shared resources where practical. Preserve the short-screen layout, input focus behavior, and the ability to submit when the on-screen keyboard is open.
- Preserve existing mode- and difficulty-specific personal bests, including legacy browser storage keys. Handle blocked storage so the game remains playable.
- Keep Telegram-specific behavior in a platform integration layer when added. Preserve standalone browser play and account for WebView lifecycle, safe areas, and keyboard resizing without coupling the Phaser scene to the Telegram SDK.

## Verification and roadmap

- After changing code, run `yarn lint` and `yarn build`. Report any check that could not run and why.
- For gameplay changes, verify the relevant start, countdown, input, shot or collision, pause, outcome, and restart paths. Check a compact mobile viewport when changing the HUD, prompts, or input.
- Update [`ROADMAP.md`](ROADMAP.md) after completing a task. Mark implementation complete when supported by the source and record any remaining validation or follow-up.
