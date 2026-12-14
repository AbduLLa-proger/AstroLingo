export interface QuestionIdentity {
  runId: number;
  questionId: number;
}

export interface WrongChoiceFeedback {
  option: string;
  phase: "revealing" | "revealing-after-impact" | "waiting-for-impact";
}

type AnswerAvailability = QuestionIdentity & {
  phase: string;
  hasTarget: boolean;
  wrongChoice?: WrongChoiceFeedback;
};

export const isSameQuestion = (current: QuestionIdentity, submitted: QuestionIdentity) =>
  current.runId === submitted.runId && current.questionId === submitted.questionId;

export const canSubmitAnswer = (current: AnswerAvailability, submitted: QuestionIdentity, paused: boolean) =>
  current.phase === "playing" && current.hasTarget && !paused && !current.wrongChoice &&
  isSameQuestion(current, submitted);

export const getWrongChoiceForCompletion = (current: AnswerAvailability, completed: QuestionIdentity) => {
  if (current.phase !== "playing" || !isSameQuestion(current, completed) ||
    current.wrongChoice?.phase === "waiting-for-impact") return undefined;
  return current.wrongChoice;
};

export const advanceWrongChoice = (
  feedback: WrongChoiceFeedback,
  event: "impact" | "feedback-complete",
  hasAnotherWord: boolean,
): WrongChoiceFeedback | undefined => {
  if (event === "impact") {
    if (feedback.phase === "waiting-for-impact") return undefined;
    return hasAnotherWord ? feedback : { ...feedback, phase: "revealing-after-impact" };
  }

  if (hasAnotherWord || feedback.phase === "revealing-after-impact") return undefined;
  return { ...feedback, phase: "waiting-for-impact" };
};
