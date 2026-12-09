import { useEffect, useEffectEvent, useRef, useState } from "react";
import type { TelegramConnection } from "./telegram";

interface GamePlatformOptions {
  canGoBack: boolean;
  onBack: () => void;
  onHidden: () => void;
}

const telegramLaunchPattern = /[?#&]tgWebAppVersion=/;

const mayBeTelegram = () =>
  "TelegramWebviewProxy" in window
  || telegramLaunchPattern.test(window.location.href)
  || performance.getEntriesByType("navigation").some(({ name }) => telegramLaunchPattern.test(name));

export const useGamePlatform = ({ canGoBack, onBack, onHidden }: GamePlatformOptions) => {
  const telegram = useRef<TelegramConnection | undefined>(undefined);
  const [isMobileTelegram, setIsMobileTelegram] = useState(false);
  const handleBack = useEffectEvent(onBack);
  const handleHidden = useEffectEvent(onHidden);
  const configureBack = useEffectEvent((connection: TelegramConnection) => {
    connection.setBackVisible(canGoBack);
  });

  useEffect(() => {
    const disconnect = new AbortController();
    const viewport = window.visualViewport;
    const rootStyle = document.documentElement.style;
    let animationFrame: number | undefined;

    const syncViewportHeight = () => {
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

  return { isMobileTelegram, canPlay: () => !document.hidden && (telegram.current?.isActive() ?? true) };
};
