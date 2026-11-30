import { useEffect, useState } from "react";
import Phaser from "phaser";
import { gameConfig } from "./config/gameConfig";
import type { Difficulty } from "./config/difficulty";
import { GameScene } from "./scenes/GameScene";

export const PhaserGame = ({ difficulty }: { difficulty: Difficulty }) => {
  const [initialDifficulty] = useState(difficulty);

  useEffect(() => {
    const game = new Phaser.Game({
      ...gameConfig,
      scene: [new GameScene(initialDifficulty)],
    });

    return () => {
      game.destroy(true);
    };
  }, [initialDifficulty]);

  return <div id="phaser-game" />;
};
