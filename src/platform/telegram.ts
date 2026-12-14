import {
  init,
  isTMA,
  on,
  postEvent,
  retrieveLaunchParams,
  retrieveRawInitData,
  supports,
  type SafeAreaInsets,
} from "@telegram-apps/sdk-react";
import { startTelegramSession } from "./telegramSession";

const sides = ["top", "right", "bottom", "left"] as const;
const emptyInsets: SafeAreaInsets = { top: 0, right: 0, bottom: 0, left: 0 };

interface TelegramCallbacks {
  onBack: () => void;
  onHidden: () => void;
  onViewportChange: () => void;
}

export interface TelegramConnection {
  isMobile: boolean;
  setBackVisible: (visible: boolean) => void;
  getViewportHeight: () => number | undefined;
  getSafeAreaInsets: () => Readonly<SafeAreaInsets>;
  isActive: () => boolean;
  dispose: () => void;
}

export const connectTelegram = async (
  { onBack, onHidden, onViewportChange }: TelegramCallbacks,
  signal: AbortSignal,
): Promise<TelegramConnection | undefined> => {
  if (signal.aborted || !isTMA() || !await isTMA("complete", { timeout: 800, abortSignal: signal })) {
    return;
  }
  if (signal.aborted) return;

  const launchParams = retrieveLaunchParams();
  const version = launchParams.tgWebAppVersion;
  const isMobile = ["android", "android_x", "ios"].includes(launchParams.tgWebAppPlatform);
  const disposeSdk = init({ acceptCustomStyles: false, launchParams });
  const rootStyle = document.documentElement.style;
  const supportsBack = supports("web_app_setup_back_button", version);
  let viewportHeight: number | undefined;
  let active = true;
  let backVisible: boolean | undefined;
  let systemInsets = emptyInsets;
  let contentInsets = emptyInsets;
  const safeAreaInsets = { ...emptyInsets };
  let recheckSession: (() => void) | undefined;
  const onForeground = () => recheckSession?.();

  const updateInsets = () => {
    for (const side of sides) {
      const inset = Math.max(0, systemInsets[side]) + Math.max(0, contentInsets[side]);
      safeAreaInsets[side] = inset;
      rootStyle.setProperty(`--game-safe-${side}`, `${inset}px`);
    }
    onViewportChange();
  };
  const unsubscribe = [
    on("back_button_pressed", () => {
      if (backVisible && active) onBack();
    }),
    on("visibility_changed", ({ is_visible }) => {
      active = is_visible;
      if (!active) onHidden();
      else onForeground();
    }),
    on("viewport_changed", ({ height, is_state_stable }) => {
      if (Number.isFinite(height) && height > 0 && (is_state_stable || viewportHeight === undefined)) {
        viewportHeight = height;
        onViewportChange();
      }
    }),
    on("safe_area_changed", (insets) => {
      systemInsets = insets;
      updateInsets();
    }),
    on("content_safe_area_changed", (insets) => {
      contentInsets = insets;
      updateInsets();
    }),
  ];

  const setBackVisible = (visible: boolean) => {
    if (!supportsBack || visible === backVisible) return;

    try {
      postEvent("web_app_setup_back_button", { is_visible: visible });
      backVisible = visible;
    } catch {
      // The in-game navigation remains usable if the client disconnects.
    }
  };
  const dispose = () => {
    setBackVisible(false);
    window.removeEventListener("online", onForeground);
    document.removeEventListener("visibilitychange", onForeground);
    for (const off of unsubscribe) off();
    for (const side of sides) rootStyle.removeProperty(`--game-safe-${side}`);
    disposeSdk();
  };

  try {
    postEvent("web_app_ready");
    postEvent("web_app_expand");
    postEvent("web_app_request_viewport");
    if (supports("web_app_request_safe_area", version)) postEvent("web_app_request_safe_area");
    if (supports("web_app_request_content_safe_area", version)) postEvent("web_app_request_content_safe_area");
  } catch (error) {
    dispose();
    throw error;
  }

  window.addEventListener("online", onForeground);
  document.addEventListener("visibilitychange", onForeground);
  void startTelegramSession(retrieveRawInitData, window.location.protocol, signal, () => active && !document.hidden)
    .then((recheck) => { recheckSession = recheck; });
  return {
    isMobile,
    setBackVisible,
    getViewportHeight: () => viewportHeight,
    getSafeAreaInsets: () => safeAreaInsets,
    isActive: () => active,
    dispose,
  };
};
