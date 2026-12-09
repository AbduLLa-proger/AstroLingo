import { getWordIndexes, WORDS, type EnglishLevelFilter, type WordSection } from "../../data/words.ts";

const MAX_HISTORY_WORDS = 3;

export const createShuffledWordIndexes = (
  wordIndexes: readonly number[],
  previousIndex?: number,
): number[] => {
  const indexes = [...wordIndexes];

  for (let index = indexes.length - 1; index > 0; index -= 1) {
    const randomIndex = Math.floor(Math.random() * (index + 1));

    [indexes[index], indexes[randomIndex]] = [
      indexes[randomIndex],
      indexes[index],
    ];
  }

  if (indexes.length > 1 && indexes[0] === previousIndex) {
    const nextIndex = 1 + Math.floor(Math.random() * (indexes.length - 1));
    [indexes[0], indexes[nextIndex]] = [indexes[nextIndex], indexes[0]];
  }

  return indexes;
};

export const createRunWordIndexes = (
  section: WordSection,
  recentMisses: readonly number[],
  missedWordCounts: ReadonlyMap<string, number>,
  level: EnglishLevelFilter = "all",
) => {
  const sectionIndexes = getWordIndexes(section, level);
  const first = new Set(recentMisses.filter((index) => sectionIndexes.includes(index)));
  const shuffled = createShuffledWordIndexes(sectionIndexes.filter((index) => !first.has(index)));
  const fromHistory = shuffled
    .map((index) => ({ index, count: missedWordCounts.get(WORDS[index].id) ?? 0 }))
    .filter(({ count }) => count > 0)
    .sort((left, right) => right.count - left.count)
    .slice(0, MAX_HISTORY_WORDS);

  for (const { index } of fromHistory) first.add(index);
  return [...first, ...shuffled.filter((index) => !first.has(index))];
};
