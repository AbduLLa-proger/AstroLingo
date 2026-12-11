import { expiredSessionCookie, getSessionKey, isSameOriginWrite, issueSessionCookie, readTelegramSession } from "../../server/auth/session.ts";
import { validateTelegramInitData } from "../../server/auth/telegramInitData.ts";

const MAX_BODY_BYTES = 16 * 1024;
const nowInSeconds = () => Math.floor(Date.now() / 1000);

const respond = (status: number, cookie?: string) => {
  const headers = new Headers({ "Cache-Control": "no-store" });
  if (cookie) headers.set("Set-Cookie", cookie);
  return new Response(null, { status, headers });
};

const readInitData = async (request: Request): Promise<string | Response> => {
  const contentType = request.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
  if (contentType !== "application/json") return respond(415);
  if (!request.body) return respond(400, expiredSessionCookie);
  if (Number(request.headers.get("content-length")) > MAX_BODY_BYTES) return respond(413);

  const reader = request.body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let size = 0;
  let body = "";
  try {
    let chunk = await reader.read();
    while (!chunk.done) {
      size += chunk.value.byteLength;
      if (size > MAX_BODY_BYTES) {
        void reader.cancel().catch(() => {});
        return respond(413);
      }
      body += decoder.decode(chunk.value, { stream: true });
      chunk = await reader.read();
    }
    const data: unknown = JSON.parse(body + decoder.decode());
    if (data && typeof data === "object" && "initData" in data && typeof data.initData === "string" && data.initData) {
      return data.initData;
    }
  } catch {
    return respond(400, expiredSessionCookie);
  } finally {
    reader.releaseLock();
  }

  return respond(400, expiredSessionCookie);
};

export const POST = async (request: Request) => {
  if (!isSameOriginWrite(request)) return respond(403);

  const botToken = process.env.TELEGRAM_BOT_TOKEN?.trim();
  const sessionKey = getSessionKey();
  if (!botToken || !sessionKey) return respond(503);

  const initData = await readInitData(request);
  if (initData instanceof Response) return initData;

  const now = nowInSeconds();
  const telegramUserId = validateTelegramInitData(initData, botToken, now);
  if (!telegramUserId) return respond(401, expiredSessionCookie);

  return respond(204, issueSessionCookie(telegramUserId, sessionKey, now));
};

export const GET = (request: Request) => {
  const sessionKey = getSessionKey();
  if (!sessionKey) return respond(503);

  return respond(readTelegramSession(request, sessionKey, nowInSeconds()) ? 204 : 401);
};
