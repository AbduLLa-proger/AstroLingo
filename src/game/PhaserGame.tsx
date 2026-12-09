import { useEffect, useState } from "react";
import Phaser from "phaser";
import { gameConfig } from "./config/gameConfig";
import type { RunConfig } from "./GameEvents";
import { GameScene } from "./scenes/GameScene";

export const PhaserGame = ({ runId, difficulty, gameplay }: RunConfig) => {
  const [initialRun] = useState(() => ({ runId, difficulty, gameplay }));

  useEffect(() => {
    let disposed = false;
    let game: Phaser.Game | undefined;

    const startGame = () => {
      if (disposed) {
        return;
      }

      game = new Phaser.Game({
        ...gameConfig,
        scene: [new GameScene(initialRun)],
      });
    };

    // Phaser rasterizes text into textures when it creates scene objects.
    void document.fonts.load("700 23px Inter", "AstroLingo").then(startGame, startGame);

    return () => {
      disposed = true;
      game?.destroy(true);
    };
  }, [initialRun]);

  return <div id="phaser-game" />;
};
