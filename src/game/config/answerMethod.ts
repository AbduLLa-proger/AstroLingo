export const ANSWER_METHODS = {
  typing: { label: "Typing", description: "Type the correct translation." },
  "multiple-choice": { label: "Multiple Choice", description: "Choose the correct translation." },
} as const;

export type AnswerMethod = keyof typeof ANSWER_METHODS;

export const ANSWER_METHOD_OPTIONS = ["typing", "multiple-choice"] as const;
export const ANSWER_METHOD_STORAGE_KEY = "astrolingo.answerMethod";
export const HINTS_PREFERENCE_STORAGE_KEY = "astrolingo.hintsEnabled";
export const TYPING_UNAVAILABLE_MESSAGE = "Available on tablets and desktops";
export const HINTS_UNAVAILABLE_MESSAGE = "Available only in Typing mode";
export const MULTIPLE_CHOICE_INCORRECT_FEEDBACK_MS = 1200;

const TYPING_MIN_WIDTH_CSS_PX = 768;
const TYPING_MIN_TOUCH_HEIGHT_CSS_PX = 600;

export const supportsTyping = (usableWidth: number, usableHeight: number, touchFirst: boolean) =>
  usableWidth >= TYPING_MIN_WIDTH_CSS_PX && (!touchFirst || usableHeight >= TYPING_MIN_TOUCH_HEIGHT_CSS_PX);

export const resolveAnswerMethod = (
  preferredMethod: AnswerMethod | undefined,
  typingAvailable: boolean,
  mobileTelegram: boolean,
): AnswerMethod => {
  if (!typingAvailable) return "multiple-choice";
  return preferredMethod ?? (mobileTelegram ? "multiple-choice" : "typing");
};

export const supportsHints = (method: AnswerMethod) => method === "typing";

export const getEffectiveHints = (method: AnswerMethod, preference: boolean) => supportsHints(method) && preference;
