export const WORDS_PER_WAVE = 3;
export const MAX_WAVE = 10;

const START_ASTEROID_DURATION = 8000;
const ASTEROID_DURATION_STEP = 600;
const MIN_ASTEROID_DURATION = 3000;

export const getWaveByCorrectAnswers = (correctAnswers: number): number => {
  return Math.min(Math.floor(correctAnswers / WORDS_PER_WAVE) + 1, MAX_WAVE);
};

export const getWaveProgress = (correctAnswers: number): number => {
  return correctAnswers % WORDS_PER_WAVE;
};

export const getAsteroidDuration = (wave: number): number => {
  return Math.max(
    START_ASTEROID_DURATION - (wave - 1) * ASTEROID_DURATION_STEP,
    MIN_ASTEROID_DURATION,
  );
};
