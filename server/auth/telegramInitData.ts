import { createHmac, timingSafeEqual } from "node:crypto";

const MAX_INIT_DATA_AGE_SECONDS = 5 * 60;
const MAX_CLOCK_SKEW_SECONDS = 30;

const parseInitData = (initData: string) => {
  const fields = new Map<string, string>();

  for (const pair of initData.split("&")) {
    const separator = pair.indexOf("=");
    if (separator < 1) return undefined;

    const key = decodeURIComponent(pair.slice(0, separator).replace(/\+/g, " "));
    const value = decodeURIComponent(pair.slice(separator + 1).replace(/\+/g, " "));
    if (!/^[a-z][a-z0-9_]*$/.test(key) || fields.has(key) || /[\r\n]/.test(value)) return undefined;
    fields.set(key, value);
  }

  return fields;
};

export const validateTelegramInitData = (
  initData: string,
  botToken: string,
  nowSeconds = Math.floor(Date.now() / 1000),
): string | undefined => {
  try {
    const fields = parseInitData(initData);
    const hash = fields?.get("hash");
    if (!fields || !hash || !/^[a-f0-9]{64}$/i.test(hash)) return undefined;

    fields.delete("hash");
    const dataCheckString = [...fields.keys()].sort().map((key) => `${key}=${fields.get(key)}`).join("\n");
    const signingKey = createHmac("sha256", "WebAppData").update(botToken).digest();
    const expectedHash = createHmac("sha256", signingKey).update(dataCheckString).digest();
    if (!timingSafeEqual(expectedHash, Buffer.from(hash, "hex"))) return undefined;

    const rawAuthDate = fields.get("auth_date");
    if (!rawAuthDate || !/^\d+$/.test(rawAuthDate)) return undefined;
    const authDate = Number(rawAuthDate);
    const age = nowSeconds - authDate;
    if (!Number.isSafeInteger(authDate) || authDate <= 0 || age < -MAX_CLOCK_SKEW_SECONDS ||
      age > MAX_INIT_DATA_AGE_SECONDS) return undefined;

    const user: unknown = JSON.parse(fields.get("user") ?? "null");
    if (!user || typeof user !== "object" || !("id" in user) || typeof user.id !== "number" ||
      !Number.isSafeInteger(user.id) || user.id <= 0) return undefined;

    return String(user.id);
  } catch {
    return undefined;
  }
};
