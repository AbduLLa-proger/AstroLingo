export const BASE_SCORE = 100;
export const MAX_COMBO_MULTIPLIER = 4;

export const getComboMultiplier = (combo: number): number => {
  if (combo >= 12) {
    return 4;
  }

  if (combo >= 7) {
    return 3;
  }

  if (combo >= 3) {
    return 2;
  }

  return 1;
};
