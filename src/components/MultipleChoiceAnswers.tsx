import { useEffect, useEffectEvent } from "react";
import "./MultipleChoiceAnswers.css";

interface MultipleChoiceAnswersProps {
  options: readonly string[];
  disabled: boolean;
  correctAnswer?: string;
  wrongAnswer?: string;
  onSelect: (answer: string) => void;
}

export const MultipleChoiceAnswers = ({
  options, disabled, correctAnswer, wrongAnswer, onSelect,
}: MultipleChoiceAnswersProps) => {
  const selectByKey = useEffectEvent((event: KeyboardEvent) => {
    if (disabled || event.repeat || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey ||
      !/^[1-4]$/.test(event.key)) return;

    const answer = options[Number(event.key) - 1];
    if (!answer) return;
    event.preventDefault();
    onSelect(answer);
  });

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => selectByKey(event);
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  return (
    <div className="choice-answers" role="group" aria-labelledby="choice-label translation-prompt">
      {options.map((answer, index) => {
        const result = answer === correctAnswer ? "correct" : answer === wrongAnswer ? "wrong" : undefined;
        return (
          <button
            className="choice-answers__option"
            type="button"
            key={answer}
            disabled={disabled}
            data-result={result}
            aria-keyshortcuts={String(index + 1)}
            onClick={() => onSelect(answer)}
          >
            {answer}
          </button>
        );
      })}
      <span className="choice-answers__announcement" role="status">
        {wrongAnswer && correctAnswer && `Incorrect. The correct answer is ${correctAnswer}.`}
      </span>
    </div>
  );
};
