const SESSION_LIFETIME_MS = 60 * 60 * 1000;
const RECHECK_COOLDOWN_MS = 30_000;

const requestSession = async (signal: AbortSignal, initData?: string) => {
  try {
    const response = await fetch("/api/session/telegram", {
      method: initData === undefined ? "GET" : "POST",
      mode: "same-origin",
      credentials: "same-origin",
      redirect: "error",
      cache: "no-store",
      signal,
      ...(initData === undefined ? {} : {
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ initData }),
      }),
    });
    return response.status;
  } catch {
    return undefined;
  }
};

export const startTelegramSession = async (
  readInitData: () => string | undefined,
  protocol: string,
  signal: AbortSignal,
  isVisible: () => boolean,
) => {
  if (protocol !== "https:" || signal.aborted) return;

  let initData: string | undefined;
  try {
    initData = readInitData();
  } catch {
    return;
  }

  // A successful POST binds the cookie to this launch before any GET can use it.
  if (!initData || await requestSession(signal, initData) !== 204 || signal.aborted) return;

  // The server enforces expiry. This deadline only schedules the next check.
  const expiresAt = Date.now() + SESSION_LIFETIME_MS;
  let nextCheckAt = 0;
  let checking = false;
  const verify = async () => {
    if (signal.aborted || checking || Date.now() < nextCheckAt) return;

    checking = true;
    const status = await requestSession(signal);
    checking = false;

    if (status === 401) {
      // A fresh Telegram launch is required. The original initData may have expired.
      nextCheckAt = Infinity;
      return;
    }

    const now = Date.now();
    nextCheckAt = status === 204 && now < expiresAt ? expiresAt : now + RECHECK_COOLDOWN_MS;
  };
  const recheck = () => isVisible() ? verify() : undefined;
  const timer = setTimeout(() => { void recheck(); }, SESSION_LIFETIME_MS);
  signal.addEventListener("abort", () => clearTimeout(timer), { once: true });

  await verify();
  return recheck;
};
