# Cross-device progress

The first release will let a player recover learned vocabulary and personal bests by opening AstroLingo with the same Telegram account on another device. A browser launch can start a guest run immediately. A Telegram launch can also play locally while the server is unavailable.

## Account and session

- The [Telegram adapter](../src/platform/telegram.ts) sends the SDK's original `initData` to the same-origin HTTPS `POST /api/session/telegram` on launch, in the background. The [function](../api/session/telegram.ts) compares the HMAC in constant time and rejects launch data older than five minutes or more than 30 seconds in the future before accepting the Telegram user ID. Bot credentials stay in the server environment. Application logs exclude credentials, raw launch data, and session tokens. [Telegram Mini Apps validation](https://core.telegram.org/bots/webapps#validating-data-received-via-the-mini-app)
- For this stage, the server issues an opaque cookie with a one-hour lifetime and encrypts and authenticates its claims using AES-256-GCM and a separate server secret. The cookie is host-only, `Secure`, `HttpOnly`, and `SameSite=Lax`. Rotation of the session secret ends all active sessions. Individual revocation and single-use enforcement for Telegram launch data will require shared storage. Verify cookie behavior in native Android and iOS WebViews before enabling account sync. [Session implementation](../server/auth/session.ts) · [Cookie attributes](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Set-Cookie)
- Future progress endpoints must derive the account for every request using `readTelegramSession`. They must check `isSameOriginWrite` for mutations and serve account data with `Cache-Control: no-store`. The client must establish and confirm a session for the current Telegram launch before reading or sending account data. Switching accounts clears the in-memory account view and discards in-flight responses from the old session. Pending saves remain under the account that earned them.

## Storage and merge rules

The Vite frontend calls Node.js Vercel Functions under `/api`. A future storage milestone will select a managed database for durable accounts, learned words, and personal bests. Storage must support transactional merges across devices. [Vercel Functions for Node.js](https://vercel.com/docs/functions/runtimes/node-js)

| Data | First-release behavior |
| --- | --- |
| Learned vocabulary | Store one row per account and stable word ID. Merge by taking the union of local and server IDs. Use the existing ID and topic progress logic. [Vocabulary storage](../src/data/wordProgress.ts) |
| Personal bests | Store the highest score per account and combination of objective, gameplay, difficulty, and answer method. Keep all 24 combinations distinct and map the current browser keys, including legacy Typing keys, to those combinations. These client-reported scores are for personal records. [Record keys](../src/game/config/gameplay.ts) |
| Missed-word practice | Keep the review queue local in the first release. An accepted answer can reduce an outstanding miss, so syncing the current counters with a maximum would restore some already-cleared misses. A later phase can sync deduplicated outcomes with an explicit ordering rule. [Missed-word history](../src/data/missedWordHistory.ts) |
| Settings and active runs | Keep device preferences and the current game state on the device. Phaser stays outside the synchronization path. |

## API and device behavior

1. `GET /api/progress` returns the account's learned IDs and personal bests. `POST /api/progress/merge` accepts a bounded, versioned batch with known word IDs, known score categories, and nonnegative integer scores. It applies both merge rules in one transaction and returns the resulting snapshot. Replaying the same batch produces the same progress.
2. Save accepted progress immediately on the device, as today. Combine pending changes when a run ends or the player returns to the menu, and retry on reconnect or the next launch. A network failure leaves the pending changes available. Starting, playing, and restarting a run stay independent of network requests.
3. On the first verified sign-in, offer to add the guest progress stored on this device to that account. Keep the guest data until the server acknowledges the import, then record which account received it so another Telegram account on the same device can start with its own progress. Scope all later local caches and pending batches to the verified account.
4. Keep changes to progress and personal records in the [React app](../src/App.tsx) and its data layer. Reuse the current accepted-answer and score updates as the inputs for synchronization.

## Implementation order

1. Publish the implemented Telegram session endpoint with its server secrets. Exercise valid and blocked cookies in a test Mini App before enabling account sync. [Authorization setup](../README.md#configure-telegram-authorization-on-vercel)
2. Add the database and progress endpoints. Verify that simultaneous uploads from two devices preserve both devices' learned words and keep the higher record within each score category. Test isolation between two accounts.
3. Wire the client into the existing local progress flow. Verify guest import, interrupted uploads, restart with pending progress, and synchronization between Android and iOS using the same Telegram account. A public leaderboard will need its own score verification rules.
