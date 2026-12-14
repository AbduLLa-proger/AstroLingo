import assert from "node:assert/strict";
import { createHmac, createSecretKey } from "node:crypto";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import ts from "typescript";
import { startTelegramSession } from "../src/platform/telegramSession.ts";

// Vercel runs the emitted JavaScript. An isolated directory prevents Node 24
// from loading a leftover .ts import from the source tree during these tests.
const rootDir = fileURLToPath(new URL("../", import.meta.url));
const outDir = await mkdtemp(join(tmpdir(), "astrolingo-server-test-"));
after(() => rm(outDir, { recursive: true, force: true }));

const config = ts.getParsedCommandLineOfConfigFile(join(rootDir, "tsconfig.json"), {}, {
  ...ts.sys,
  onUnRecoverableConfigFileDiagnostic: (diagnostic) => {
    assert.fail(ts.flattenDiagnosticMessageText(diagnostic.messageText, "\n"));
  },
});
assert.ok(config);
const program = ts.createProgram([join(rootDir, "api", "session", "telegram.ts")], {
  target: ts.ScriptTarget.ES2021,
  module: ts.ModuleKind.NodeNext,
  moduleResolution: ts.ModuleResolutionKind.NodeNext,
  ...config.options,
  rootDir,
  outDir,
  noEmitOnError: true,
});
const result = program.emit();
assert.equal(result.emitSkipped, false, result.diagnostics
  .map((diagnostic) => ts.flattenDiagnosticMessageText(diagnostic.messageText, "\n")).join("\n"));
await writeFile(join(outDir, "package.json"), JSON.stringify({ type: "module" }));

const { GET, POST } = await import(pathToFileURL(join(outDir, "api", "session", "telegram.js")).href);
const { issueSessionCookie, readTelegramSession } = await import(pathToFileURL(join(outDir, "server", "auth", "session.js")).href);
const { validateTelegramInitData } = await import(pathToFileURL(join(outDir, "server", "auth", "telegramInitData.js")).href);

const BOT_TOKEN = "synthetic-bot-token-for-tests";
const SESSION_SECRET = "31".repeat(32);
const NOW = 1_800_000_000;
const USER_ID = 4_123_456_789;
const ORIGIN = "https://astrolingo.test";
const ENDPOINT = `${ORIGIN}/api/session/telegram`;

const makeInitData = (authDate = NOW, user = JSON.stringify({ id: USER_ID, first_name: "Тест / A&B+" })) => {
  const fields = [
    ["user", user],
    ["signature", "synthetic_additional_signed_field"],
    ["query_id", "fixture=example"],
    ["auth_date", String(authDate)],
  ];
  const signingKey = createHmac("sha256", Buffer.from("WebAppData")).update(BOT_TOKEN).digest();
  const canonical = fields.toReversed().map(([key, value]) => `${key}=${value}`).join("\n");
  const hash = createHmac("sha256", signingKey).update(canonical).digest("hex");
  return new URLSearchParams([["hash", hash], ...fields]).toString();
};

const changedField = (raw, field, value) => {
  const params = new URLSearchParams(raw);
  params.set(field, value);
  return params.toString();
};

const setEnvironment = (context, values) => {
  for (const [key, value] of Object.entries(values)) {
    const original = process.env[key];
    context.after(() => {
      if (original === undefined) delete process.env[key];
      else process.env[key] = original;
    });
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
};

const postRequest = (body, { origin = ORIGIN, contentType = "application/json", url = ENDPOINT } = {}) =>
  new Request(url, { method: "POST", body, headers: { origin, "content-type": contentType } });

test("Telegram HMAC verifies the original encoded fields and yields the authenticated ID", () => {
  assert.equal(validateTelegramInitData(makeInitData(), BOT_TOKEN, NOW), String(USER_ID));
  assert.equal(validateTelegramInitData(makeInitData(NOW - 300), BOT_TOKEN, NOW), String(USER_ID));
  assert.equal(validateTelegramInitData(makeInitData(NOW + 30), BOT_TOKEN, NOW), String(USER_ID));
});

test("Telegram HMAC rejects incorrect signatures and a changed user ID", () => {
  const valid = makeInitData();
  const hash = new URLSearchParams(valid).get("hash");
  const tamperedHash = `${hash[0] === "0" ? "1" : "0"}${hash.slice(1)}`;
  assert.equal(validateTelegramInitData(changedField(valid, "hash", tamperedHash), BOT_TOKEN, NOW), undefined);
  assert.equal(validateTelegramInitData(changedField(valid, "user", '{"id":42}'), BOT_TOKEN, NOW), undefined);
  assert.equal(validateTelegramInitData(valid, "another-synthetic-token", NOW), undefined);
});

test("Telegram auth rejects expired, future, missing, malformed and ambiguous fields", () => {
  const valid = makeInitData();
  for (const data of [
    makeInitData(NOW - 301), makeInitData(NOW + 31), makeInitData(""), makeInitData("1e9"),
    "", "user", "hash=%xx", "hash=%E0%A4%A", `${valid}&%75ser=%7B%7D`, `${valid}&hash=00`,
    `${valid}&query_id=abc%0Adef`, makeInitData(NOW, "invalid-json"), makeInitData(NOW, "{}"),
    makeInitData(NOW, '{"id":"42"}'), makeInitData(NOW, '{"id":9007199254740992}'),
  ]) {
    assert.equal(validateTelegramInitData(data, BOT_TOKEN, NOW), undefined);
  }
});

test("only a verified login issues an HttpOnly cookie and the server reads the verified identity", async (context) => {
  setEnvironment(context, { TELEGRAM_BOT_TOKEN: BOT_TOKEN, ASTROLINGO_SESSION_SECRET: SESSION_SECRET });
  const now = Math.floor(Date.now() / 1000);
  const response = await POST(postRequest(JSON.stringify({ initData: makeInitData(now), telegramUserId: "42" })));
  assert.equal(response.status, 204);
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.equal(await response.text(), "");
  const setCookie = response.headers.get("set-cookie");
  assert.match(setCookie, /^__Host-astrolingo-session=[\w-]+; Path=\/; Secure; HttpOnly; SameSite=Lax; Max-Age=3600$/);
  const get = new Request(`${ENDPOINT}?telegramUserId=42`, { headers: { cookie: setCookie.split(";")[0] } });
  assert.equal(readTelegramSession(get, createSecretKey(Buffer.from(SESSION_SECRET, "hex")), now), String(USER_ID));
  assert.equal(GET(get).status, 204);
  assert.equal(GET(new Request(ENDPOINT)).status, 401);
  const failed = await POST(postRequest(JSON.stringify({ initData: changedField(makeInitData(now), "user", '{"id":42}') })));
  assert.equal(failed.status, 401);
  assert.match(failed.headers.get("set-cookie"), /Max-Age=0$/);
});

test("session validation rejects modified cookies, duplicate cookies, wrong secrets and expiry", () => {
  const key = createSecretKey(Buffer.from(SESSION_SECRET, "hex"));
  const cookie = issueSessionCookie(String(USER_ID), key, NOW).split(";")[0];
  const [name, value] = cookie.split("=");
  const tampered = `${name}=${value[0] === "A" ? "B" : "A"}${value.slice(1)}`;
  const request = (value, url = ENDPOINT) => new Request(url, { headers: { cookie: value } });
  assert.equal(readTelegramSession(request(cookie), key, NOW + 3599), String(USER_ID));
  assert.equal(readTelegramSession(request(cookie), key, NOW + 3600), undefined);
  assert.equal(readTelegramSession(request(tampered), key, NOW), undefined);
  assert.equal(readTelegramSession(request(`${cookie}; ${cookie}`), key, NOW), undefined);
  assert.equal(readTelegramSession(request(cookie, ENDPOINT.replace("https:", "http:")), key, NOW), undefined);
  assert.equal(readTelegramSession(request(cookie), createSecretKey(Buffer.alloc(32)), NOW), undefined);
});

test("the endpoint rejects missing, damaged and expired cookies and a fresh launch restores the session", async (context) => {
  setEnvironment(context, { TELEGRAM_BOT_TOKEN: BOT_TOKEN, ASTROLINGO_SESSION_SECRET: SESSION_SECRET });
  context.mock.timers.enable({ apis: ["Date"], now: NOW * 1000 });
  const login = (authDate) => POST(postRequest(JSON.stringify({ initData: makeInitData(authDate) })));
  const initial = await login(NOW);
  assert.equal(initial.status, 204);
  const cookie = initial.headers.get("set-cookie").split(";")[0];
  const [name, value] = cookie.split("=");
  const damaged = `${name}=${value[0] === "A" ? "B" : "A"}${value.slice(1)}`;
  const get = (value) => GET(new Request(ENDPOINT, value ? { headers: { cookie: value } } : undefined));

  context.mock.timers.tick(3599 * 1000);
  assert.equal(get(cookie).status, 204);
  for (const invalid of [undefined, "__Host-astrolingo-session=invalid%20value", damaged]) {
    const response = get(invalid);
    assert.equal(response.status, 401);
    assert.equal(response.headers.get("cache-control"), "no-store");
    assert.equal(response.headers.get("set-cookie"), null);
    assert.equal(await response.text(), "");
  }

  context.mock.timers.tick(1000);
  assert.equal(get(cookie).status, 401);
  assert.equal((await login(NOW)).status, 401);
  const reopened = await login(NOW + 3600);
  assert.equal(reopened.status, 204);
  assert.equal(get(reopened.headers.get("set-cookie").split(";")[0]).status, 204);
});

test("the endpoint rejects missing initData, bad JSON, oversized, insecure and cross-origin requests", async (context) => {
  setEnvironment(context, { TELEGRAM_BOT_TOKEN: BOT_TOKEN, ASTROLINGO_SESSION_SECRET: SESSION_SECRET });
  for (const body of [undefined, "{}", '{"initData":""}', '{"initData":3}', "{invalid"]) {
    const response = await POST(postRequest(body));
    assert.equal(response.status, 400);
    assert.match(response.headers.get("set-cookie"), /Max-Age=0$/);
  }
  assert.equal((await POST(postRequest("{}", { contentType: "text/plain" }))).status, 415);
  assert.equal((await POST(postRequest("x".repeat(16_385)))).status, 413);
  const rejected = await POST(postRequest("{}", { origin: "https://other.example" }));
  assert.equal(rejected.status, 403);
  assert.equal(rejected.headers.get("set-cookie"), null);
  const httpOrigin = ORIGIN.replace("https:", "http:");
  assert.equal((await POST(postRequest("{}", { origin: httpOrigin, url: `${httpOrigin}/api/session/telegram` }))).status, 403);
});

test("the Vercel request adapter can forward HTTPS behind its internal HTTP URL", async (context) => {
  setEnvironment(context, { VERCEL: undefined, TELEGRAM_BOT_TOKEN: BOT_TOKEN, ASTROLINGO_SESSION_SECRET: SESSION_SECRET });
  const internalUrl = ENDPOINT.replace("https:", "http:");
  const headers = { origin: ORIGIN, "content-type": "application/json", "x-forwarded-proto": "https" };
  const body = JSON.stringify({ initData: makeInitData(Math.floor(Date.now() / 1000)) });
  assert.equal((await POST(new Request(internalUrl, { method: "POST", headers, body }))).status, 403);

  process.env.VERCEL = "1";
  const response = await POST(new Request(internalUrl, { method: "POST", headers, body }));
  assert.equal(response.status, 204);
  const cookie = response.headers.get("set-cookie").split(";")[0];
  assert.equal(GET(new Request(internalUrl, { headers: { cookie, "x-forwarded-proto": "https" } })).status, 204);
  assert.equal(GET(new Request(internalUrl, { headers: { cookie } })).status, 401);
});

test("missing or invalid server-side secrets fail closed", async (context) => {
  setEnvironment(context, { TELEGRAM_BOT_TOKEN: undefined, ASTROLINGO_SESSION_SECRET: SESSION_SECRET });
  const body = JSON.stringify({ initData: makeInitData(Math.floor(Date.now() / 1000)) });
  const noBot = await POST(postRequest(body));
  assert.equal(noBot.status, 503);
  assert.equal(noBot.headers.get("set-cookie"), null);
  process.env.TELEGRAM_BOT_TOKEN = BOT_TOKEN;
  delete process.env.ASTROLINGO_SESSION_SECRET;
  assert.equal((await POST(postRequest(body))).status, 503);
  process.env.ASTROLINGO_SESSION_SECRET = "invalid-key";
  assert.equal((await POST(postRequest(body))).status, 503);
  assert.equal(GET(new Request(ENDPOINT)).status, 503);
});

test("the browser skips guest, HTTP and cancelled launches and checks the cookie after the signed POST", async (context) => {
  const controller = new AbortController();
  context.after(() => controller.abort());
  const visible = () => true;
  const fetch = context.mock.method(globalThis, "fetch", async () => new Response(null, { status: 204 }));
  await startTelegramSession(() => undefined, "https:", controller.signal, visible);
  await startTelegramSession(makeInitData, "http:", controller.signal, visible);
  await startTelegramSession(makeInitData, "https:", AbortSignal.abort(), visible);
  assert.equal(fetch.mock.callCount(), 0);

  const raw = makeInitData();
  const recheck = await startTelegramSession(() => raw, "https:", controller.signal, visible);
  assert.equal(fetch.mock.callCount(), 2);
  const [[, post], [, get]] = fetch.mock.calls.map(({ arguments: args }) => args);
  for (const { arguments: [url, request] } of fetch.mock.calls) {
    assert.equal(url, "/api/session/telegram");
    assert.equal(request.credentials, "same-origin");
    assert.equal(request.mode, "same-origin");
    assert.equal(request.cache, "no-store");
    assert.equal(request.redirect, "error");
  }
  assert.equal(post.method, "POST");
  assert.deepEqual(JSON.parse(post.body), { initData: raw });
  assert.equal(get.method, "GET");
  assert.equal(get.body, undefined);
  assert.equal(get.headers, undefined);
  await recheck();
  assert.equal(fetch.mock.callCount(), 2);
});

test("failed launches never use an older cookie", async (context) => {
  const controller = new AbortController();
  context.after(() => controller.abort());
  const responses = [401, 503, undefined];
  const fetch = context.mock.method(globalThis, "fetch", async () => {
    const status = responses.shift();
    if (status === undefined) throw new Error("Offline");
    return new Response(null, { status });
  });
  for (let attempt = 0; attempt < 3; attempt += 1) {
    assert.equal(await startTelegramSession(makeInitData, "https:", controller.signal, () => true), undefined);
  }
  assert.deepEqual(fetch.mock.calls.map(({ arguments: [, request] }) => request.method), ["POST", "POST", "POST"]);
});

test("the browser checks expiry once on foreground and never resubmits stale launch data", async (context) => {
  context.mock.timers.enable({ apis: ["Date", "setTimeout"], now: NOW * 1000 });
  const controller = new AbortController();
  context.after(() => controller.abort());
  const responses = [204, 204, 401];
  const fetch = context.mock.method(globalThis, "fetch", async () => new Response(null, { status: responses.shift() }));
  const read = context.mock.fn(makeInitData);
  let visible = true;
  const recheck = await startTelegramSession(read, "https:", controller.signal, () => visible);

  context.mock.timers.tick(3599 * 1000);
  await recheck();
  assert.equal(fetch.mock.callCount(), 2);
  visible = false;
  context.mock.timers.tick(1000);
  assert.equal(fetch.mock.callCount(), 2);
  visible = true;
  await Promise.all([recheck(), recheck()]);
  await recheck();
  assert.deepEqual(fetch.mock.calls.map(({ arguments: [, request] }) => request.method), ["POST", "GET", "GET"]);
  assert.equal(read.mock.callCount(), 1);
});

test("a transient GET failure can recover and abort cancels the session timer", async (context) => {
  context.mock.timers.enable({ apis: ["Date", "setTimeout"], now: NOW * 1000 });
  const controller = new AbortController();
  context.after(() => controller.abort());
  const responses = [204, undefined, 204];
  const fetch = context.mock.method(globalThis, "fetch", async () => {
    const status = responses.shift();
    if (status === undefined) throw new Error("Offline");
    return new Response(null, { status });
  });
  const visible = context.mock.fn(() => true);
  const recheck = await startTelegramSession(makeInitData, "https:", controller.signal, visible);
  await recheck();
  assert.equal(fetch.mock.callCount(), 2);

  context.mock.timers.tick(30_000);
  await recheck();
  assert.equal(fetch.mock.callCount(), 3);
  controller.abort();
  context.mock.timers.tick(3600 * 1000);
  assert.equal(visible.mock.callCount(), 2);
});
