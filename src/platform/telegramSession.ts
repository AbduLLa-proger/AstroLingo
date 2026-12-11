export const startTelegramSession = async (
  readInitData: () => string | undefined,
  protocol: string,
  signal: AbortSignal,
) => {
  if (protocol !== "https:" || signal.aborted) return;

  try {
    const initData = readInitData();
    if (!initData) return;

    await fetch("/api/session/telegram", {
      method: "POST",
      mode: "same-origin",
      credentials: "same-origin",
      redirect: "error",
      cache: "no-store",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ initData }),
      signal,
    });
  } catch {
    // Local play remains available if the session service cannot be reached.
  }
};
