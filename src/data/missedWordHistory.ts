import { WORDS } from "./words.ts";

const MISSED_WORD_PREFIX = "astrolingo.missedWord.";
const wordIds = new Set(WORDS.map(({ id }) => id));

const parseCount = (value: string | null) => {
  const count = Number(value);
  return Number.isSafeInteger(count) && count > 0 ? count : 0;
};

const adjustCount = (count: number, change: number) =>
  Math.max(0, Math.min(count + change, Number.MAX_SAFE_INTEGER));

const readCounts = (storage: Storage) => {
  const counts = new Map<string, number>();
  for (let index = 0; index < storage.length; index += 1) {
    const key = storage.key(index);
    if (!key?.startsWith(MISSED_WORD_PREFIX)) continue;

    const id = key.slice(MISSED_WORD_PREFIX.length);
    if (!wordIds.has(id)) continue;

    const count = parseCount(storage.getItem(key));
    if (count > 0) counts.set(id, count);
  }
  return counts;
};

export const createMissedWordHistory = () => {
  let savedCounts = new Map<string, number>();
  const pendingCounts = new Map<string, number>();

  return {
    getCounts(): ReadonlyMap<string, number> {
      try {
        savedCounts = readCounts(window.localStorage);
      } catch {
        // Keep the last readable history if storage becomes unavailable.
      }
      return new Map([...savedCounts, ...pendingCounts]);
    },

    record(id: string, outcome: "missed" | "translated") {
      const change = outcome === "missed" ? 1 : -1;
      const pending = pendingCounts.get(id);
      let count = pending ?? savedCounts.get(id) ?? 0;
      const key = MISSED_WORD_PREFIX + id;

      try {
        const storage = window.localStorage;
        count = pending ?? parseCount(storage.getItem(key));
        const nextCount = adjustCount(count, change);
        if (nextCount === count && pending === undefined) return;

        if (nextCount > 0) {
          storage.setItem(key, String(nextCount));
          savedCounts.set(id, nextCount);
        } else {
          storage.removeItem(key);
          savedCounts.delete(id);
        }
        pendingCounts.delete(id);
      } catch {
        const nextCount = adjustCount(count, change);
        if (nextCount !== count) pendingCounts.set(id, nextCount);
      }
    },
  };
};
