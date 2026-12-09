import { getWordIndexes, WORDS, type EnglishLevelFilter, type WordSection } from "./words.ts";

const LEARNED_WORD_PREFIX = "astrolingo.learnedWord.";
const wordIds = new Set(WORDS.map(({ id }) => id));

export const readLearnedWordIds = () => {
  const learnedWordIds = new Set<string>();
  try {
    const storage = window.localStorage;
    for (let index = 0; index < storage.length; index += 1) {
      const key = storage.key(index);
      if (!key?.startsWith(LEARNED_WORD_PREFIX)) continue;

      const id = key.slice(LEARNED_WORD_PREFIX.length);
      if (wordIds.has(id) && storage.getItem(key) === "1") learnedWordIds.add(id);
    }
  } catch {
    // Storage may be blocked. Progress still works for the current session.
  }
  return learnedWordIds;
};

export const saveLearnedWord = (id: string) => {
  try {
    // Separate keys let concurrent tabs record different words without overwriting each other.
    window.localStorage.setItem(LEARNED_WORD_PREFIX + id, "1");
  } catch {
    // Keep the in-memory progress if storage is unavailable.
  }
};

export const getTopicProgress = (
  section: WordSection,
  learnedWordIds: ReadonlySet<string>,
  level: EnglishLevelFilter = "all",
) => {
  const indexes = getWordIndexes(section, level);
  const learned = indexes.reduce((total, index) =>
    total + Number(learnedWordIds.has(WORDS[index].id)), 0);
  return { learned, total: indexes.length };
};
