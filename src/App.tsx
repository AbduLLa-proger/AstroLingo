import { lazy, Suspense, useEffect, useState, type FormEvent } from "react";
import { GameEvents } from "./game/GameEvents";
import { WORDS } from "./data/words";
import "./App.css";

type AnswerState = "idle" | "correct" | "wrong";

const PhaserGame = lazy(() =>
  import("./game/PhaserGame").then(({ PhaserGame }) => ({
    default: PhaserGame,
  })),
);

export const App = () => {
  const [translation, setTranslation] = useState("");
  const [score, setScore] = useState(0);
  const [answerState, setAnswerState] = useState<AnswerState>("idle");
  const [isFiring, setIsFiring] = useState(false);
  const [currentWordIndex, setCurrentWordIndex] = useState(0);
  const [lives, setLives] = useState(3);
  const [isGameOver, setIsGameOver] = useState(false);

  const currentWord = WORDS[currentWordIndex];

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (isFiring) {
      return;
    }

    const normalizedTranslation = translation.trim().toLowerCase();
    const normalizedCorrectAnswer = currentWord.translation.toLowerCase();

    if (normalizedTranslation !== normalizedCorrectAnswer) {
      setAnswerState("wrong");
      return;
    }

    const nextWordIndex = (currentWordIndex + 1) % WORDS.length;

    const nextWord = WORDS[nextWordIndex];

    setAnswerState("correct");
    setIsFiring(true);
    setScore((currentScore) => currentScore + 100);

    console.log("REACT: CORRECT ANSWER");

    GameEvents.emit("correct-answer", {
      nextWord: nextWord.source,
    });
  };

  const handleRestart = () => {
    const firstWord = WORDS[0];

    setLives(3);
    setScore(0);
    setCurrentWordIndex(0);
    setTranslation("");
    setAnswerState("idle");
    setIsFiring(false);
    setIsGameOver(false);

    GameEvents.emit("restart-game", {
      word: firstWord.source,
    });
  };

  useEffect(() => {
    const handleShotComplete = () => {
      setCurrentWordIndex((currentIndex) => (currentIndex + 1) % WORDS.length);

      setTranslation("");
      setAnswerState("idle");
      setIsFiring(false);
    };

    GameEvents.on("shot-complete", handleShotComplete);

    return () => {
      GameEvents.off("shot-complete", handleShotComplete);
    };
  }, []);

  useEffect(() => {
    const handleAsteroidHit = () => {
      setTranslation("");
      setAnswerState("idle");
      setIsFiring(false);

      if (lives <= 1) {
        setLives(0);
        setIsGameOver(true);

        GameEvents.emit("game-over", undefined);

        return;
      }

      const nextWordIndex = (currentWordIndex + 1) % WORDS.length;

      const nextWord = WORDS[nextWordIndex];

      setLives((currentLives) => currentLives - 1);
      setCurrentWordIndex(nextWordIndex);

      GameEvents.emit("show-next-word", {
        word: nextWord.source,
      });
    };

    GameEvents.on("asteroid-hit", handleAsteroidHit);

    return () => {
      GameEvents.off("asteroid-hit", handleAsteroidHit);
    };
  }, [currentWordIndex, lives]);

  return (
    <main className="game">
      <header className="game__hud">
        <div>
          <span className="game__hud-label">Lives</span>
          <strong>{"❤️ ".repeat(lives).trim()}</strong>
        </div>

        <div className="game__score">
          <span className="game__hud-label">Score</span>
          <strong>{score}</strong>
        </div>

        <div>
          <span className="game__hud-label">Wave</span>
          <strong>1 / 10</strong>
        </div>
      </header>

      <section className="game__world">
        <Suspense
          fallback={<div className="game__loading">Loading game...</div>}
        >
          <PhaserGame />
        </Suspense>
      </section>

      <section className="translation">
        <label className="translation__label" htmlFor="translation">
          Translate to English
        </label>

        <form className="translation__controls" onSubmit={handleSubmit}>
          <input
            id="translation"
            className={`translation__input translation__input--${answerState}`}
            value={translation}
            placeholder="Type translation..."
            autoComplete="off"
            disabled={isFiring}
            onChange={(event) => {
              setTranslation(event.target.value);

              if (answerState === "wrong") {
                setAnswerState("idle");
              }
            }}
          />

          <button
            className="translation__button"
            type="submit"
            disabled={isFiring || !translation.trim()}
          >
            Fire
          </button>
        </form>
      </section>

      {isGameOver && (
        <div className="game-over">
          <div className="game-over__panel">
            <span className="game-over__label">Mission failed</span>

            <h1 className="game-over__title">Game Over</h1>

            <div className="game-over__score">
              <span>Your score</span>
              <strong>{score}</strong>
            </div>

            <button
              className="game-over__button"
              type="button"
              onClick={handleRestart}
            >
              Try Again
            </button>
          </div>
        </div>
      )}
    </main>
  );
};
