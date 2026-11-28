export const createShuffledWordIndexes = (
  wordCount: number,
  excludedIndex?: number,
): number[] => {
  const indexes = Array.from({ length: wordCount }, (_, index) => index).filter(
    (index) => index !== excludedIndex,
  );

  for (let index = indexes.length - 1; index > 0; index -= 1) {
    const randomIndex = Math.floor(Math.random() * (index + 1));

    [indexes[index], indexes[randomIndex]] = [
      indexes[randomIndex],
      indexes[index],
    ];
  }

  return indexes;
};
