# Cross-device progress

The first release will let a player recover learned vocabulary and personal bests by opening AstroLingo with the same Telegram account on another device. A browser launch can start a guest run immediately. A Telegram launch can also play locally while the server is unavailable.

## Account and session

- The [Telegram adapter](../src/platform/telegram.ts) sends the SDK's original `initData` to the same-origin HTTPS `POST /api/session/telegram` once per verified Telegram launch, in the background. The [function](../api/session/telegram.ts) compares the HMAC in constant time and rejects launch data older than five minutes or more than 30 seconds in the future before accepting the Telegram user ID. Bot credentials stay in the server environment. Application logs exclude credentials, raw launch data, and session tokens. [Telegram Mini Apps validation](https://core.telegram.org/bots/webapps#validating-data-received-via-the-mini-app)
- After `POST` returns `204`, the client sends a same-origin `GET` without a body. The browser sends the cookie automatically. The endpoint returns `204` for a valid cookie, `401` for an absent, malformed, modified, or expired cookie, and `503` if the key is unavailable. The response is empty and marked `Cache-Control: no-store`. The `__Host-` cookie is host-only, `Secure`, `HttpOnly`, and `SameSite=Lax`, and its AES-256-GCM claims expire one hour after issue. Secret rotation ends all active sessions. Individual revocation and single-use enforcement for Telegram launch data will require shared storage. [Session implementation](../server/auth/session.ts) · [Cookie attributes](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Set-Cookie)
- The client schedules a background `GET` at the one-hour mark, or checks when the Mini App returns to the foreground if it was hidden. A temporary `GET` failure can be retried on a later foreground or reconnect event, with a 30-second cooldown and at most one request in flight. A `401` ends checks for that launch. A failed `POST` leaves the app in local play and skips the `GET`, even if a cookie from a previous launch exists. [Client session check](../src/platform/telegramSession.ts)
- After expiry or a failed initial sign-in, close the Mini App and open it again from Telegram to obtain fresh signed launch data. Reloading the document can reuse the existing launch data. The expired cookie cannot renew itself, and the client never automatically resubmits the original `initData`. Games and device-local saves remain available throughout. When progress sync is added, pause uploads until a new launch verifies the same account, and resume with its pending local changes.

### Native verification before enabling sync

The maintainer confirmed the signed production `POST` on Android. Production returned `401` to a guest `GET`. Automated tests exercise the emitted server handler through expiry and fresh sign-in. Chromium with simulated Android and iOS launch parameters returned the HttpOnly cookie after sign-in. With the API unreachable, Chromium kept the previous record and saved a newly translated word that survived reload. Test the following in the real Telegram Mini App on Android and iOS after publishing the client change. Record request methods, status codes, and timestamps without exporting credentials or raw headers. [Authorization tests](../tests/telegramAuth.test.mjs) · [Authorization setup](../README.md#configure-telegram-authorization-on-vercel)

1. Open the game from the bot and confirm `POST 204` followed by `GET 204` on the same deployment. Minimize and restore the same Mini App during the first hour. A resume within a valid session should add no authentication requests.
2. Leave the same launch open for an hour. If the Mini App spent that hour minimized, return to it without closing it. Expect `GET 401`, no automatic `POST`, and access to local play. Fully close it and reopen it from the bot. Expect `POST 204` and `GET 204` with the fresh launch.
3. Go offline after loading the game, learn a word or improve a record, and verify the local progress remains available when the network returns. Also check that an ordinary browser opens the game without an authorization request.

## Storage and merge rules

Use PostgreSQL behind the Node.js Vercel Functions under `/api`. Select a managed provider, region, and server-side pooled connection when implementing the storage milestone. Apply schema changes through versioned migrations. The frontend continues to use the game's local data layer. [Vercel Functions for Node.js](https://vercel.com/docs/functions/runtimes/node-js)

### PostgreSQL schema

| Table | Columns and constraints |
| --- | --- |
| `users` | `id uuid PRIMARY KEY`, `telegram_user_id bigint UNIQUE NOT NULL CHECK (telegram_user_id > 0)`, `created_at timestamptz NOT NULL DEFAULT now()`. Create or find the user from the verified Telegram ID. Generate the internal UUID on the server. |
| `learned_words` | `user_id uuid REFERENCES users(id)`, `word_id text`, `first_learned_at timestamptz NOT NULL DEFAULT now()`, `PRIMARY KEY (user_id, word_id)`. `word_id` uses the shipped dictionary's stable identifier. The timestamp records the first server acceptance. |
| `personal_bests` | `user_id uuid REFERENCES users(id)`, `objective text`, `gameplay text`, `difficulty text`, `answer_method text`, `score bigint NOT NULL`, `updated_at timestamptz NOT NULL DEFAULT now()`. The primary key covers `user_id` and all four category fields. Use `CHECK` constraints for the supported category values and for `0 <= score <= 9007199254740991`, JavaScript's largest safe integer. |

Primary keys make reads by account and merges by word or score category indexable. Validate word IDs against the server's version of the shared dictionary. Keep persisted IDs stable across releases, with explicit migration for any rename.

| Data | First-release behavior |
| --- | --- |
| Learned vocabulary | Store one row per account and stable word ID. Merge by taking the union of local and server IDs. Use the existing ID and topic progress logic. [Vocabulary storage](../src/data/wordProgress.ts) |
| Personal bests | Store the highest score per account and combination of objective, gameplay, difficulty, and answer method. Keep all 24 combinations distinct and map the current browser keys, including legacy Typing keys, to those combinations. These client-reported scores are for personal records. [Record keys](../src/game/config/gameplay.ts) |
| Missed-word practice | Keep the review queue local in the first release. An accepted answer can reduce an outstanding miss, so syncing the current counters with a maximum would restore some already-cleared misses. A later phase can sync deduplicated outcomes with an explicit ordering rule. [Missed-word history](../src/data/missedWordHistory.ts) |
| Settings and active runs | Keep device preferences and the current game state on the device. Phaser stays outside the synchronization path. |

Validate the complete batch before starting a transaction. Deduplicate words and keep only the highest submitted score per category in each batch. Insert words with `ON CONFLICT (user_id, word_id) DO NOTHING`. Upsert records with `GREATEST(personal_bests.score, EXCLUDED.score)` and update `updated_at` only when the submitted score is higher. Apply both operations in the same transaction, then read the merged snapshot. Use a consistent key order for batched writes. These operations preserve the union and maximum under concurrent uploads and after replay. A lost response can be retried safely without a separate request ledger for this first release. [PostgreSQL INSERT](https://www.postgresql.org/docs/current/sql-insert.html) · [PostgreSQL transaction isolation](https://www.postgresql.org/docs/current/transaction-iso.html)

## API and device behavior

1. On each progress request, derive the account from `readTelegramSession` in the function and scope every query to its internal user ID. Require `isSameOriginWrite` for mutations and `Cache-Control: no-store` for account responses. When adding sync, return an opaque account identifier from the verified launch `POST` and use it as an expected-account guard on progress requests. Compare it with the account derived from the current cookie and reject mismatches before reading or mutating rows. This covers a cookie overwritten by another account between requests. The guard has no authority to select an account.
2. `GET /api/progress` returns the learned IDs and personal bests for the verified account. `POST /api/progress/merge` accepts a bounded, versioned batch of known word IDs and supported score categories with safe integer scores, then returns the merged snapshot after commit. With pending changes at launch or reconnect, send one merge that also supplies the snapshot. With an empty queue, fetch one snapshot when opening the account. Batch pending changes at the end of a run or on return to the menu. Skip empty uploads and use bounded backoff on transient failures. Gameplay and React renders never wait for or drive individual requests.
3. Save each accepted word and improved score immediately in local storage as today. When wiring sync, use durable per-account pending storage, with atomic updates and acknowledgements so same-device tabs cannot erase each other's changes. Keep one upload in flight per client and acknowledge only the entries and score values it sent. If a newer score was saved during the upload, it stays pending. Merge snapshots into local state by union and maximum so a late response cannot erase local changes. Preserve pending changes across failure, reload, and session expiry.
4. On the first verified sign-in, offer to add the guest progress stored on this device to that account. Before transmission, bind the consent and pending import to that account and keep the guest data until acknowledgement. Record which account received it so a later account does not silently import the same progress. Leave changes earned before account verification in the guest scope until the player explicitly assigns them. Switching accounts resets the in-memory account view and ignores responses from the previous launch. Pending saves remain under the account that earned them.
5. Keep changes to progress and personal records in the [React app](../src/App.tsx) and its data layer. Reuse current accepted-answer and score updates as synchronization inputs.

## Future extensions

| Feature | Storage boundary |
| --- | --- |
| Leaderboard | Store server-verified runs and index rankings by comparable rules or challenge. Keep client-reported personal bests private. |
| Achievements | Add `achievements` and `user_achievements` with unique `(user_id, achievement_id)` grants. Base grants on the appropriate learned-word or verified-run evidence. |
| Daily Challenges | Store a stable `challenge_id`, UTC schedule, vocabulary selection, and rules version. Key attempts to the account and challenge with unique attempt IDs for safe retries. |
| Premium and cosmetics | Maintain server-owned `user_entitlements` keyed by account and stable product ID. Record Telegram Stars purchase events by their unique payment ID and fulfill each transaction once. Store ship ownership and equipped cosmetics separately from learning progress. |

## Implementation order

1. Complete the native Android and iOS cookie checks, including expiry and a fresh launch. [Native verification](#native-verification-before-enabling-sync)
2. Add PostgreSQL migrations and the progress endpoints. Test account isolation, cookie replacement, concurrent device uploads, and replay after a lost response.
3. Connect the client to the local progress flow. Verify guest import, interrupted uploads, restart with pending progress, and synchronization between Android and iOS using the same Telegram account.
