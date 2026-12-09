export const WORDS_PER_WAVE = 3;
export const MAX_WAVE = 3;
export const MISSION_WORD_COUNT = MAX_WAVE * WORDS_PER_WAVE;

export const GAME_MODES = {
  mission: "Mission",
  endless: "Endless",
} as const;

export type GameMode = keyof typeof GAME_MODES;

export const DIFFICULTIES = {
  easy: { label: "Easy", durationMultiplier: 1.25 },
  normal: { label: "Normal", durationMultiplier: 1 },
  hard: { label: "Hard", durationMultiplier: 0.75 },
} as const;

export type Difficulty = keyof typeof DIFFICULTIES;

const START_ASTEROID_DURATION = 8000;
const ASTEROID_DURATION_STEP = 600;
const MIN_ASTEROID_DURATION = 3000;

export const isMissionComplete = (correctAnswers: number, mode: GameMode): boolean =>
  mode === "mission" && correctAnswers >= MISSION_WORD_COUNT;

export const getWaveByCorrectAnswers = (
  correctAnswers: number,
  mode: GameMode = "mission",
): number => {
  const wave = Math.floor(correctAnswers / WORDS_PER_WAVE) + 1;
  return mode === "mission" ? Math.min(wave, MAX_WAVE) : wave;
};

export const getWaveProgress = (correctAnswers: number, mode: GameMode = "mission"): number => {
  return isMissionComplete(correctAnswers, mode)
    ? WORDS_PER_WAVE
    : correctAnswers % WORDS_PER_WAVE;
};

export const getAsteroidDuration = (
  wave: number,
  difficulty: Difficulty,
): number => {
  const normalDuration = Math.max(
    START_ASTEROID_DURATION - (wave - 1) * ASTEROID_DURATION_STEP,
    MIN_ASTEROID_DURATION,
  );
  return normalDuration * DIFFICULTIES[difficulty].durationMultiplier;
};
