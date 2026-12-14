import { useEffect, useEffectEvent, useRef, useState } from "react";
import { supportsTyping } from "../game/config/answerMethod";
import type { TelegramConnection } from "./telegram";

interface GamePlatformOptions {
  canGoBack: boolean;
  onBack: () => void;
  onHidden: () => void;
}

const telegramLaunchPattern = /[?#&]tgWebAppVersion=/;
const touchFirstQuery = "(pointer: coarse)";

const readTypingAvailability = (touchFirst: boolean, connection?: TelegramConnection) => {
  const insets = connection?.getSafeAreaInsets();
  const width = window.innerWidth - (insets?.left ?? 0) - (insets?.right ?? 0);
  const height = Math.min(window.innerHeight, connection?.getViewportHeight() ?? window.innerHeight)
    - (insets?.top ?? 0) - (insets?.bottom ?? 0);
  return supportsTyping(width, height, touchFirst);
};

const mayBeTelegram = () =>
  "TelegramWebviewProxy" in window
  || telegramLaunchPattern.test(window.location.href)
  || performance.getEntriesByType("navigation").some(({ name }) => telegramLaunchPattern.test(name));

export const useGamePlatform = ({ canGoBack, onBack, onHidden }: GamePlatformOptions) => {
  const telegram = useRef<TelegramConnection | undefined>(undefined);
  const [isMobileTelegram, setIsMobileTelegram] = useState(false);
  const [typingAvailable, setTypingAvailable] = useState(() => readTypingAvailability(window.matchMedia(touchFirstQuery).matches));
  const handleBack = useEffectEvent(onBack);
  const handleHidden = useEffectEvent(onHidden);
  const configureBack = useEffectEvent((connection: TelegramConnection) => {
    connection.setBackVisible(canGoBack);
  });

  useEffect(() => {
    const disconnect = new AbortController();
    const viewport = window.visualViewport;
    const touchFirst = window.matchMedia(touchFirstQuery);
    const rootStyle = document.documentElement.style;
    let animationFrame: number | undefined;

    const syncViewportHeight = () => {
      setTypingAvailable(readTypingAvailability(touchFirst.matches, telegram.current));
      if (viewport && viewport.scale !== 1) {
        rootStyle.removeProperty("--game-viewport-height");
        return;
      }

      const browserHeight = viewport?.height ?? window.innerHeight;
      const hostHeight = telegram.current?.getViewportHeight() ?? browserHeight;
      rootStyle.setProperty("--game-viewport-height", `${Math.min(browserHeight, hostHeight)}px`);
    };
    const scheduleViewportSync = () => {
      if (animationFrame !== undefined) return;

      animationFrame = requestAnimationFrame(() => {
        animationFrame = undefined;
        syncViewportHeight();
      });
    };
    const handleVisibilityChange = () => {
      if (document.hidden) handleHidden();
    };

    syncViewportHeight();
    handleVisibilityChange();
    viewport?.addEventListener("resize", scheduleViewportSync);
    window.addEventListener("resize", scheduleViewportSync);
    touchFirst.addEventListener("change", scheduleViewportSync);
    document.addEventListener("visibilitychange", handleVisibilityChange);

    if (mayBeTelegram()) {
      void import("./telegram").then(async ({ connectTelegram }) => {
        const connection = await connectTelegram({
          onBack: () => handleBack(),
          onHidden: () => handleHidden(),
          onViewportChange: scheduleViewportSync,
        }, disconnect.signal);
        if (!connection) return;
        if (disconnect.signal.aborted) {
          connection.dispose();
          return;
        }

        telegram.current = connection;
        setIsMobileTelegram(connection.isMobile);
        configureBack(connection);
        syncViewportHeight();
        if (!connection.isActive()) handleHidden();
      }).catch(() => {
        // The same page still works with the browser controls if Telegram is unavailable.
      });
    }

    return () => {
      disconnect.abort();
      viewport?.removeEventListener("resize", scheduleViewportSync);
      window.removeEventListener("resize", scheduleViewportSync);
      touchFirst.removeEventListener("change", scheduleViewportSync);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      if (animationFrame !== undefined) cancelAnimationFrame(animationFrame);
      rootStyle.removeProperty("--game-viewport-height");
      telegram.current?.dispose();
      telegram.current = undefined;
    };
  }, []);

  useEffect(() => {
    telegram.current?.setBackVisible(canGoBack);
  }, [canGoBack]);

  return {
    isMobileTelegram,
    typingAvailable,
    canStartTyping: () => readTypingAvailability(window.matchMedia(touchFirstQuery).matches, telegram.current),
    canPlay: () => !document.hidden && (telegram.current?.isActive() ?? true),
  };
};
