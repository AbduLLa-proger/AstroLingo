export const ANSWER_METHODS = {
  typing: { label: "Typing", description: "Type the correct translation." },
  "multiple-choice": { label: "Multiple Choice", description: "Choose the correct translation." },
} as const;

export type AnswerMethod = keyof typeof ANSWER_METHODS;

export const ANSWER_METHOD_OPTIONS = ["typing", "multiple-choice"] as const;
export const ANSWER_METHOD_STORAGE_KEY = "astrolingo.answerMethod";
export const WRONG_ANSWER_FEEDBACK_MS = 400;

export const getDefaultAnswerMethod = (compactScreen: boolean, mobileTelegram: boolean): AnswerMethod =>
  compactScreen || mobileTelegram ? "multiple-choice" : "typing";
