import assert from "node:assert/strict";
import { test } from "node:test";
import { WORDS, isCorrectTranslation, normalizeTranslation } from "../src/data/words.ts";
import { getEffectiveHints, MULTIPLE_CHOICE_INCORRECT_FEEDBACK_MS, resolveAnswerMethod, supportsTyping } from "../src/game/config/answerMethod.ts";
import { getBestScoreKey } from "../src/game/config/gameplay.ts";
import { advanceWrongChoice, canSubmitAnswer, getWrongChoiceForCompletion } from "../src/game/utils/answerSubmission.ts";
import { canGenerateAnswerOptions, generateAnswerOptions } from "../src/game/utils/generateAnswerOptions.ts";

const makeWord = (translation, section = "vegetables", level = "A2") => ({
  id: translation, source: translation, translation, section, level,
});

test("each shipped prompt has four unique dictionary options and one accepted answer", () => {
  for (const word of WORDS) {
    assert.equal(canGenerateAnswerOptions(word), true, word.id);
    const options = generateAnswerOptions(word);
    assert.equal(options.length, 4, word.id);
    assert.equal(new Set(options.map(normalizeTranslation)).size, 4, word.id);
    assert.deepEqual(options.filter((option) => isCorrectTranslation(word, option)), [word.translation], word.id);
  }
});

test("distractors exclude normalized aliases, prefer nearby topic vocabulary and fill from the dictionary", () => {
  const word = { ...makeWord("Eggplant"), alternatives: ["aubergine", "garden egg"] };
  const carrots = makeWord("carrot");
  const near = makeWord("radish", "vegetables", "B1");
  const distant = makeWord("kohlrabi", "vegetables", "C2");
  const global = makeWord("apple", "fruits");
  const overlapping = [word, makeWord(" eGGPlant "), makeWord(" AUBERGINE "), makeWord("garden  egg"),
    carrots, makeWord(" CARROT ", "fruits"), near];

  assert.deepEqual(new Set(generateAnswerOptions(word, [...overlapping, distant, global])),
    new Set([word.translation, carrots.translation, near.translation, distant.translation]));
  assert.deepEqual(new Set(generateAnswerOptions(word, [...overlapping, global])),
    new Set([word.translation, carrots.translation, near.translation, global.translation]));
  assert.equal(canGenerateAnswerOptions(word, overlapping), false);
  assert.equal(generateAnswerOptions(word, overlapping), undefined);
});

test("the correct answer moves when the shuffle changes", (context) => {
  const word = WORDS.find(({ id }) => id === "glass");
  const random = context.mock.method(Math, "random", () => 0);
  assert.equal(generateAnswerOptions(word).at(-1), "glass");
  random.mock.mockImplementation(() => 0.9999);
  assert.equal(generateAnswerOptions(word)[0], "glass");
  assert.equal(isCorrectTranslation(word, "cup"), true);
  assert.equal(generateAnswerOptions(word).includes("cup"), false);
});

test("a selection is only playable for the current active question with a target", () => {
  const question = { runId: 8, questionId: 4 };
  const playing = { ...question, phase: "playing", hasTarget: true };
  assert.equal(canSubmitAnswer(playing, question, false), true);
  assert.equal(canSubmitAnswer(playing, question, true), false);
  assert.equal(canSubmitAnswer({ ...playing, questionId: 5 }, question, false), false);
  assert.equal(canSubmitAnswer({ ...playing, runId: 9 }, question, false), false);
  assert.equal(canSubmitAnswer({ ...playing, hasTarget: false }, question, false), false);
  assert.equal(canSubmitAnswer({ ...playing, phase: "resolving" }, question, false), false);
  assert.equal(canSubmitAnswer({ ...playing, phase: "defeat" }, question, false), false);
  assert.equal(canSubmitAnswer({ ...playing, wrongChoice: { option: "pear", phase: "revealing" } },
    question, false), false);
});

test("an impact and feedback expiry advance at most once, and a single prompt waits for an impact", () => {
  const revealing = { option: "pear", phase: "revealing" };
  const afterImpact = advanceWrongChoice(revealing, "impact", true);
  assert.equal(afterImpact, revealing);
  assert.equal(advanceWrongChoice(afterImpact, "feedback-complete", true), undefined);

  const waiting = advanceWrongChoice(revealing, "feedback-complete", false);
  assert.equal(waiting.phase, "waiting-for-impact");
  assert.equal(advanceWrongChoice(waiting, "impact", false), undefined);

  const impactDuringReveal = advanceWrongChoice(revealing, "impact", false);
  assert.equal(impactDuringReveal.phase, "revealing-after-impact");
  assert.equal(advanceWrongChoice(impactDuringReveal, "feedback-complete", false), undefined);
});

test("wrong-choice feedback lasts 1200 ms and stale, finished and repeated callbacks are ignored", () => {
  assert.equal(MULTIPLE_CHOICE_INCORRECT_FEEDBACK_MS, 1200);
  const question = { runId: 8, questionId: 4 };
  const wrongChoice = { option: "pear", phase: "revealing" };
  const runAfterImpact = { ...question, phase: "playing", hasTarget: false, wrongChoice };
  assert.equal(getWrongChoiceForCompletion(runAfterImpact, question), wrongChoice);
  assert.equal(getWrongChoiceForCompletion({ ...runAfterImpact, runId: 9 }, question), undefined);
  assert.equal(getWrongChoiceForCompletion({ ...runAfterImpact, questionId: 5 }, question), undefined);
  assert.equal(getWrongChoiceForCompletion({ ...runAfterImpact, phase: "defeat" }, question), undefined);
  assert.equal(getWrongChoiceForCompletion({ ...runAfterImpact, phase: "resolving" }, question), undefined);
  assert.equal(getWrongChoiceForCompletion({ ...runAfterImpact, wrongChoice: undefined }, question), undefined);
  assert.equal(getWrongChoiceForCompletion({ ...runAfterImpact, wrongChoice: { ...wrongChoice, phase: "waiting-for-impact" } }, question), undefined);
});

test("Typing requires a wide usable CSS viewport and enough height on touch-first devices", () => {
  assert.equal(supportsTyping(390, 844, true), false);
  assert.equal(supportsTyping(844, 390, true), false);
  assert.equal(supportsTyping(767, 800, false), false);
  assert.equal(supportsTyping(768, 599, true), false);
  assert.equal(supportsTyping(768, 600, true), true);
  assert.equal(supportsTyping(844, 390, false), true);
});

test("a saved Typing preference falls back on compact screens and is restored on larger screens", () => {
  const saved = "typing";
  assert.equal(resolveAnswerMethod(saved, false, false), "multiple-choice");
  assert.equal(resolveAnswerMethod(saved, true, true), "typing");
  assert.equal(resolveAnswerMethod(undefined, true, false), "typing");
  assert.equal(resolveAnswerMethod(undefined, true, true), "multiple-choice");
  assert.equal(resolveAnswerMethod("multiple-choice", true, false), "multiple-choice");
});

test("a stored hint preference applies only to Typing and returns when Typing is restored", () => {
  const savedHintPreference = true;
  const fallback = resolveAnswerMethod("typing", false, false);
  const restored = resolveAnswerMethod("typing", true, false);
  assert.equal(getEffectiveHints(fallback, savedHintPreference), false);
  assert.equal(getEffectiveHints("multiple-choice", savedHintPreference), false);
  assert.equal(getEffectiveHints(restored, savedHintPreference), true);
  assert.equal(getEffectiveHints("typing", false), false);
});

test("choice records have their own keys", () => {
  const keys = ["typing", "multiple-choice"].flatMap((method) =>
    ["mission", "endless"].flatMap((mode) => ["classic", "survival"].flatMap((gameplay) =>
      ["easy", "normal", "hard"].map((difficulty) => getBestScoreKey(mode, gameplay, difficulty, method)),
    )),
  );
  assert.equal(new Set(keys).size, 24);
  assert.equal(getBestScoreKey("mission", "classic", "normal", "typing"), "astrolingo.bestScore");
});
