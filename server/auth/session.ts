import { createCipheriv, createDecipheriv, createSecretKey, randomBytes, type KeyObject } from "node:crypto";

const COOKIE_NAME = "__Host-astrolingo-session";
const COOKIE_ATTRIBUTES = "Path=/; Secure; HttpOnly; SameSite=Lax";
const SESSION_DURATION_SECONDS = 60 * 60;
const NONCE_BYTES = 12;
const TAG_BYTES = 16;
const MAX_TOKEN_LENGTH = 256;
const SESSION_CONTEXT = Buffer.from(`${COOKIE_NAME}:v1`);

export const getSessionKey = () => {
  const secret = process.env.ASTROLINGO_SESSION_SECRET;
  return secret?.length === 64 && /^[a-f0-9]+$/i.test(secret) ? createSecretKey(Buffer.from(secret, "hex")) : undefined;
};

const getHttpsOrigin = (request: Request) => {
  const url = new URL(request.url);
  // Vercel terminates TLS before its Node.js request adapter constructs the URL.
  if (url.protocol === "http:" && process.env.VERCEL === "1" && request.headers.get("x-forwarded-proto") === "https") {
    url.protocol = "https:";
  }
  return url.protocol === "https:" ? url.origin : undefined;
};

export const isSameOriginWrite = (request: Request) => {
  const origin = getHttpsOrigin(request);
  return origin !== undefined && request.headers.get("origin") === origin;
};

export const issueSessionCookie = (telegramUserId: string, key: KeyObject, nowSeconds: number) => {
  const nonce = randomBytes(NONCE_BYTES);
  const cipher = createCipheriv("aes-256-gcm", key, nonce, { authTagLength: TAG_BYTES });
  cipher.setAAD(SESSION_CONTEXT);
  const claims = JSON.stringify({ telegramUserId, expiresAt: nowSeconds + SESSION_DURATION_SECONDS });
  const ciphertext = Buffer.concat([cipher.update(claims, "utf8"), cipher.final()]);
  const token = Buffer.concat([nonce, cipher.getAuthTag(), ciphertext]).toString("base64url");
  return `${COOKIE_NAME}=${token}; ${COOKIE_ATTRIBUTES}; Max-Age=${SESSION_DURATION_SECONDS}`;
};

export const expiredSessionCookie = `${COOKIE_NAME}=; ${COOKIE_ATTRIBUTES}; Max-Age=0`;

export const readTelegramSession = (request: Request, key: KeyObject, nowSeconds: number): string | undefined => {
  if (!getHttpsOrigin(request)) return undefined;

  const matchingCookies = request.headers.get("cookie")?.split(";").map((part) => part.trim())
    .filter((part) => part.startsWith(`${COOKIE_NAME}=`));
  if (matchingCookies?.length !== 1) return undefined;

  const token = matchingCookies[0].slice(COOKIE_NAME.length + 1);
  if (token.length > MAX_TOKEN_LENGTH || !/^[A-Za-z0-9_-]+$/.test(token)) return undefined;

  const encrypted = Buffer.from(token, "base64url");
  if (encrypted.length <= NONCE_BYTES + TAG_BYTES || encrypted.toString("base64url") !== token) return undefined;

  try {
    const nonce = encrypted.subarray(0, NONCE_BYTES);
    const endOfTag = NONCE_BYTES + TAG_BYTES;
    const decipher = createDecipheriv("aes-256-gcm", key, nonce, { authTagLength: TAG_BYTES });
    decipher.setAAD(SESSION_CONTEXT);
    decipher.setAuthTag(encrypted.subarray(NONCE_BYTES, endOfTag));
    const plaintext = Buffer.concat([decipher.update(encrypted.subarray(endOfTag)), decipher.final()]);
    const claims: unknown = JSON.parse(plaintext.toString("utf8"));
    if (!claims || typeof claims !== "object" || !("telegramUserId" in claims) || !("expiresAt" in claims) ||
      typeof claims.telegramUserId !== "string" || !/^[1-9]\d{0,15}$/.test(claims.telegramUserId) ||
      typeof claims.expiresAt !== "number" || !Number.isSafeInteger(claims.expiresAt) || claims.expiresAt <= nowSeconds) {
      return undefined;
    }

    return claims.telegramUserId;
  } catch {
    return undefined;
  }
};
