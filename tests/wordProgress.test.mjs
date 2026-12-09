import assert from "node:assert/strict";
import { test } from "node:test";
import { ENGLISH_LEVELS, getWordIndexes, isCorrectTranslation, WORDS, WORD_SECTIONS } from "../src/data/words.ts";
import { MISSION_WORD_COUNT } from "../src/game/config/difficulty.ts";
import { getTopicProgress, readLearnedWordIds, saveLearnedWord } from "../src/data/wordProgress.ts";

test("vocabulary has unique identifiers for persisted progress", () => {
  const ids = WORDS.map(({ id }) => id);
  assert.equal(new Set(ids).size, WORDS.length);
  assert(ids.every((id) => /^[a-z]+(?:-[a-z]+)*$/.test(id)));
});

test("every level can fill a Mission and level filters limit topic progress", () => {
  for (const level of ENGLISH_LEVELS) {
    const indexes = getWordIndexes("all", level);
    assert(indexes.length >= MISSION_WORD_COUNT, `${level} needs enough prompts for a Mission`);
    assert(indexes.every((index) => WORDS[index].level === level));
  }

  const indexes = getWordIndexes("vegetables", "A1");
  assert(indexes.every((index) => WORDS[index].section === "vegetables" && WORDS[index].level === "A1"));
  const learned = new Set(["tomato", "eggplant", "kitchen"]);
  assert.deepEqual(getTopicProgress("vegetables", learned, "A1"), { learned: 1, total: indexes.length });
  assert.deepEqual(getTopicProgress("vegetables", learned, "C2"), { learned: 0, total: 0 });
  assert.equal(getTopicProgress("vegetables", learned).learned, 2);
});

test("new topics accept alternative answers and track related prompts independently", () => {
  const vegetables = getWordIndexes("vegetables").map((index) => WORDS[index]);
  const computers = getWordIndexes("computers").map((index) => WORDS[index]);
  const eggplant = vegetables.find(({ id }) => id === "eggplant");
  const touchpad = computers.find(({ id }) => id === "touchpad");
  assert(isCorrectTranslation(eggplant, " AUBERGINE "));
  assert(isCorrectTranslation(touchpad, "TRACKPAD"));
  assert(!isCorrectTranslation(touchpad, "keyboard"));

  const learned = new Set(["eggplant", "computer-mouse"]);
  assert.equal(getTopicProgress("vegetables", learned).learned, 1);
  assert.equal(getTopicProgress("computers", learned).learned, 1);
  assert.equal(getTopicProgress("animals", learned).learned, 0);
  assert.equal(getTopicProgress("all", learned).learned, 2);
});

test("unique translations persist and contribute to both their topic and all words", (context) => {
  const entries = new Map([
    ["astrolingo.bestScore", "9000"],
    ["astrolingo.learnedWord.retired-word", "1"],
    ["astrolingo.learnedWord.fork", "unexpected"],
  ]);
  globalThis.window = {
    localStorage: {
      get length() { return entries.size; },
      key: (index) => [...entries.keys()][index] ?? null,
      getItem: (key) => entries.get(key) ?? null,
      setItem: (key, value) => entries.set(key, value),
    },
  };
  context.after(() => { delete globalThis.window; });

  saveLearnedWord("apple");
  saveLearnedWord("apple");
  saveLearnedWord("plate");
  const learned = readLearnedWordIds();
  assert.deepEqual(learned, new Set(["apple", "plate"]));
  assert.deepEqual(getTopicProgress("fruits", learned), { learned: 1, total: WORD_SECTIONS.fruits.words.length });
  assert.deepEqual(getTopicProgress("kitchen", learned), { learned: 1, total: WORD_SECTIONS.kitchen.words.length });
  assert.deepEqual(getTopicProgress("all", learned), { learned: 2, total: WORDS.length });
  assert.equal(entries.get("astrolingo.bestScore"), "9000");
});

test("blocked storage leaves progress available in memory", (context) => {
  globalThis.window = {
    get localStorage() { throw new Error("Storage is blocked"); },
  };
  context.after(() => { delete globalThis.window; });

  assert.deepEqual(readLearnedWordIds(), new Set());
  assert.doesNotThrow(() => saveLearnedWord("apple"));
  assert.equal(getTopicProgress("fruits", new Set(["apple"])).learned, 1);
});
