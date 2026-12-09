import { ENGLISH_LEVELS, normalizeTranslation, WORDS } from "../../data/words.ts";
import { createShuffledWordIndexes } from "./wordOrder.ts";

type DictionaryWord = (typeof WORDS)[number];

const DISTRACTOR_COUNT = 3;

const getDistractors = (word: DictionaryWord, vocabulary: readonly DictionaryWord[], limit = Infinity) => {
  const correct = new Set([word.translation, ...(word.alternatives ?? [])].map(normalizeTranslation));
  const level = ENGLISH_LEVELS.indexOf(word.level);
  const candidates = new Map<string, { translation: string; priority: number }>();

  for (const candidate of vocabulary) {
    const normalized = normalizeTranslation(candidate.translation);
    if (!normalized || correct.has(normalized)) continue;

    const distance = Math.abs(level - ENGLISH_LEVELS.indexOf(candidate.level));
    const priority = distance + (word.section === candidate.section ? 0 : ENGLISH_LEVELS.length);
    const existing = candidates.get(normalized);
    if (!existing || priority < existing.priority) {
      candidates.set(normalized, { translation: candidate.translation, priority });
    }
    if (candidates.size >= limit) break;
  }

  return [...candidates.values()];
};

export const canGenerateAnswerOptions = (word: DictionaryWord, vocabulary = WORDS) =>
  getDistractors(word, vocabulary, DISTRACTOR_COUNT).length === DISTRACTOR_COUNT;

export const generateAnswerOptions = (word: DictionaryWord, vocabulary = WORDS) => {
  const candidates = getDistractors(word, vocabulary);
  if (candidates.length < DISTRACTOR_COUNT) return undefined;

  const distractors = createShuffledWordIndexes(candidates.map((_, index) => index))
    .map((index) => candidates[index])
    .sort((left, right) => left.priority - right.priority)
    .slice(0, DISTRACTOR_COUNT)
    .map(({ translation }) => translation);
  const options = [word.translation, ...distractors];
  return createShuffledWordIndexes([0, 1, 2, 3]).map((index) => options[index]);
};
