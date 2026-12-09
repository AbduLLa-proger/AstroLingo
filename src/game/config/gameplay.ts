import { DIFFICULTIES, type Difficulty, type GameMode } from "./difficulty.ts";
import type { AnswerMethod } from "./answerMethod.ts";

export const GAMEPLAY_MODES = {
  classic: "Classic",
  survival: "Survival",
} as const;

export type GameplayMode = keyof typeof GAMEPLAY_MODES;

export const STARTING_LIVES = 3;
export const HINT_RECHARGE_SECONDS = 60;
export const MAX_SURVIVAL_ASTEROIDS = 6;

export const getSurvivalTiming = (wave: number, difficulty: Difficulty) => {
  const step = Math.min(Math.max(wave - 1, 0), 9);
  const multiplier = DIFFICULTIES[difficulty].durationMultiplier;

  return {
    spawnInterval: Math.max(900, Math.round((3000 - step * 200) * multiplier)),
    flightDuration: Math.max(4125, Math.round((10000 - step * 500) * multiplier)),
  };
};

const BEST_SCORE_KEY = "astrolingo.bestScore";

export const getBestScoreKey = (
  objective: GameMode,
  gameplay: GameplayMode,
  difficulty: Difficulty,
  answerMethod: AnswerMethod = "typing",
) => {
  if (answerMethod === "multiple-choice") {
    return `${BEST_SCORE_KEY}.multiple-choice.${gameplay}.${objective}.${difficulty}`;
  }

  if (gameplay === "survival") {
    return `${BEST_SCORE_KEY}.survival.${objective}.${difficulty}`;
  }

  if (objective === "endless") {
    return `${BEST_SCORE_KEY}.endless.${difficulty}`;
  }

  return difficulty === "normal" ? BEST_SCORE_KEY : `${BEST_SCORE_KEY}.${difficulty}`;
};
