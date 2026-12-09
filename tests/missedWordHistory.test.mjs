import assert from "node:assert/strict";
import { test } from "node:test";
import { createMissedWordHistory } from "../src/data/missedWordHistory.ts";
import { getWordIndexes, WORDS } from "../src/data/words.ts";
import { createRunWordIndexes, createShuffledWordIndexes } from "../src/game/utils/wordOrder.ts";

const useStorage = (context, entries, canWrite = () => true) => {
  globalThis.window = {
    localStorage: {
      get length() { return entries.size; },
      key: (index) => [...entries.keys()][index] ?? null,
      getItem: (key) => entries.get(key) ?? null,
      setItem(key, value) {
        if (!canWrite()) throw new Error("Storage is full");
        entries.set(key, value);
      },
      removeItem: (key) => entries.delete(key),
    },
  };
  context.after(() => { delete globalThis.window; });
};

test("missed words persist between sessions and accepted translations reduce their priority", (context) => {
  const entries = new Map([
    ["astrolingo.missedWord.fork", "-5"],
    ["astrolingo.missedWord.retired-word", "7"],
    ["astrolingo.learnedWord.apple", "1"],
  ]);
  useStorage(context, entries);

  const first = createMissedWordHistory();
  first.record("apple", "missed");
  const second = createMissedWordHistory();
  second.record("apple", "missed");
  assert.deepEqual(first.getCounts(), new Map([["apple", 2]]));
  first.record("apple", "translated");
  assert.deepEqual(second.getCounts(), new Map([["apple", 1]]));
  second.record("apple", "translated");
  second.record("apple", "translated");
  assert.deepEqual(createMissedWordHistory().getCounts(), new Map());
  assert.equal(entries.get("astrolingo.learnedWord.apple"), "1");
});

test("unsaved misses remain available after a write failure and persist on the next outcome", (context) => {
  const entries = new Map([["astrolingo.missedWord.apple", "2"]]);
  let writable = false;
  useStorage(context, entries, () => writable);

  const history = createMissedWordHistory();
  history.record("apple", "missed");
  history.record("apple", "missed");
  assert.equal(entries.get("astrolingo.missedWord.apple"), "2");
  assert.equal(history.getCounts().get("apple"), 4);
  writable = true;
  history.record("apple", "translated");
  assert.equal(entries.get("astrolingo.missedWord.apple"), "3");
});

test("run queues prioritize recent misses and up to three recurring misses within the topic", () => {
  const misses = new Map([
    ["fork", 10], ["pear", 4], ["kiwi", 3], ["lime", 2], ["melon", 1], ["apple", 0],
  ]);
  const fruitIndexes = getWordIndexes("fruits");
  const toIndex = (id) => WORDS.findIndex((word) => word.id === id);
  const toIds = (indexes) => indexes.map((index) => WORDS[index].id);
  const fruits = createRunWordIndexes("fruits", [], misses);
  assert.deepEqual(toIds(fruits.slice(0, 3)), ["pear", "kiwi", "lime"]);
  assert.equal(fruits.length, fruitIndexes.length);
  assert.deepEqual(new Set(fruits), new Set(fruitIndexes));

  const recent = ["banana", "pear", "banana", "fork"].map(toIndex);
  const review = createRunWordIndexes("fruits", recent, misses);
  assert.deepEqual(toIds(review.slice(0, 5)), ["banana", "pear", "kiwi", "lime", "melon"]);
  assert.equal(review.length, fruitIndexes.length);
  assert.deepEqual(new Set(review), new Set(fruitIndexes));
  assert.deepEqual(toIds(createRunWordIndexes("all", [], misses).slice(0, 3)), ["fork", "pear", "kiwi"]);
});

test("review priorities and new vocabulary cycles stay in the selected level", () => {
  const eggplant = WORDS.findIndex(({ id }) => id === "eggplant");
  const tomato = WORDS.findIndex(({ id }) => id === "tomato");
  const carrot = WORDS.findIndex(({ id }) => id === "carrot");
  const indexes = getWordIndexes("vegetables", "A1");
  const misses = new Map([["eggplant", 10], ["carrot", 2], ["kitchen", 5]]);
  const queue = createRunWordIndexes("vegetables", [eggplant, tomato], misses, "A1");
  assert.deepEqual(queue.slice(0, 2), [tomato, carrot]);
  assert.deepEqual(new Set(queue), new Set(indexes));

  const last = queue.at(-1);
  const refill = createShuffledWordIndexes(indexes, last);
  assert.notEqual(refill[0], last);
  assert.deepEqual(new Set(refill), new Set(indexes));
  assert.deepEqual(createRunWordIndexes("vegetables", [eggplant], misses, "C2"), []);
});
