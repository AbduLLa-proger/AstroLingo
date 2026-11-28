import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";

import { WORDS } from "./data/words";
import {
  getWaveByCorrectAnswers,
  getWaveProgress,
  MAX_WAVE,
  WORDS_PER_WAVE,
} from "./game/config/difficulty";
import { GameEvents } from "./game/GameEvents";
import { BASE_SCORE, getComboMultiplier } from "./game/config/scoring";
import { createShuffledWordIndexes } from "./game/utils/wordOrder";
import { playWrongAnswerSound, unlockGameAudio } from "./game/audio/gameAudio";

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
  const [correctAnswers, setCorrectAnswers] = useState(0);
  const [combo, setCombo] = useState(0);
  const [bestCombo, setBestCombo] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [isCountdownActive, setIsCountdownActive] = useState(true);

  const [lostLifeIndex, setLostLifeIndex] = useState<number | null>(null);

  const translationInputRef = useRef<HTMLInputElement>(null);

  const wordQueueRef = useRef<number[]>([]);

  const pendingWordIndexRef = useRef<number | null>(null);

  const currentWord = WORDS[currentWordIndex];

  const wave = getWaveByCorrectAnswers(correctAnswers);
  const comboMultiplier = getComboMultiplier(combo);

  const waveProgress = getWaveProgress(correctAnswers);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (isFiring || isGameOver || isPaused) {
      return;
    }

    const normalizedTranslation = translation.trim().toLowerCase();
    const normalizedCorrectAnswer = currentWord.translation.toLowerCase();

    if (normalizedTranslation !== normalizedCorrectAnswer) {
      playWrongAnswerSound();

      setCombo(0);
      setAnswerState("wrong");

      translationInputRef.current?.focus();

      return;
    }

    const nextWordIndex = getNextWordIndex(currentWordIndex);

    pendingWordIndexRef.current = nextWordIndex;

    const nextWord = WORDS[nextWordIndex];

    const nextCorrectAnswers = correctAnswers + 1;
    const nextWave = getWaveByCorrectAnswers(nextCorrectAnswers);

    const nextCombo = combo + 1;

    const nextComboMultiplier = getComboMultiplier(nextCombo);

    const earnedScore = BASE_SCORE * nextComboMultiplier;

    setCorrectAnswers(nextCorrectAnswers);

    setCombo(nextCombo);

    setBestCombo((currentBestCombo) => Math.max(currentBestCombo, nextCombo));

    setAnswerState("correct");
    setIsFiring(true);

    setScore((currentScore) => currentScore + earnedScore);

    GameEvents.emit("correct-answer", {
      nextWord: nextWord.source,
      wave: nextWave,
      earnedScore,
      comboMultiplier: nextComboMultiplier,
    });
  };

  const getNextWordIndex = useCallback((currentIndex: number): number => {
    if (wordQueueRef.current.length === 0) {
      wordQueueRef.current = createShuffledWordIndexes(
        WORDS.length,
        currentIndex,
      );
    }

    const nextIndex = wordQueueRef.current.shift();

    return nextIndex ?? currentIndex;
  }, []);

  const handleRestart = () => {
    const firstWord = WORDS[0];

    setLives(3);
    setScore(0);
    setCorrectAnswers(0);
    setCurrentWordIndex(0);
    setCombo(0);
    setBestCombo(0);
    setTranslation("");
    setAnswerState("idle");
    setIsFiring(false);
    setIsGameOver(false);
    setIsPaused(false);
    setIsCountdownActive(true);
    setLostLifeIndex(null);
    wordQueueRef.current = createShuffledWordIndexes(WORDS.length, 0);

    pendingWordIndexRef.current = null;

    GameEvents.emit("restart-game", {
      word: firstWord.source,
      wave: 1,
    });
  };

  const handleTogglePause = () => {
    if (isGameOver) {
      return;
    }

    if (isPaused) {
      setIsPaused(false);

      GameEvents.emit("resume-game", undefined);

      return;
    }

    setIsPaused(true);

    GameEvents.emit("pause-game", undefined);
  };

  useEffect(() => {
    const handleShotComplete = () => {
      const nextWordIndex = pendingWordIndexRef.current;

      if (nextWordIndex !== null) {
        setCurrentWordIndex(nextWordIndex);
      }

      pendingWordIndexRef.current = null;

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
    const handleCountdownComplete = () => {
      setIsCountdownActive(false);
    };

    GameEvents.on("countdown-complete", handleCountdownComplete);

    return () => {
      GameEvents.off("countdown-complete", handleCountdownComplete);
    };
  }, []);

  useEffect(() => {
    const handleAsteroidHit = () => {
      const lostIndex = lives - 1;

      setLostLifeIndex(lostIndex);

      window.setTimeout(() => {
        setLostLifeIndex(null);
      }, 450);

      setTranslation("");
      setAnswerState("idle");
      setIsFiring(false);
      setCombo(0);

      if (lives <= 1) {
        setLives(0);
        setIsGameOver(true);

        GameEvents.emit("game-over", undefined);

        return;
      }

      const nextWordIndex = getNextWordIndex(currentWordIndex);
      const nextWord = WORDS[nextWordIndex];

      setLives((currentLives) => currentLives - 1);
      setCurrentWordIndex(nextWordIndex);

      GameEvents.emit("show-next-word", {
        word: nextWord.source,
        wave,
      });
    };

    GameEvents.on("asteroid-hit", handleAsteroidHit);

    return () => {
      GameEvents.off("asteroid-hit", handleAsteroidHit);
    };
  }, [currentWordIndex, lives, wave, getNextWordIndex]);

  useEffect(() => {
    if (isGameOver || isPaused || isCountdownActive) {
      translationInputRef.current?.blur();

      return;
    }

    if (isFiring) {
      return;
    }

    const animationFrame = requestAnimationFrame(() => {
      translationInputRef.current?.focus();
    });

    return () => {
      cancelAnimationFrame(animationFrame);
    };
  }, [currentWordIndex, isFiring, isGameOver, isPaused, isCountdownActive]);

  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.hidden && !isGameOver) {
        setIsPaused(true);

        GameEvents.emit("pause-game", undefined);
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [isGameOver]);

  return (
    <main className="game">
      <header className="game__hud">
        <div className="game__hud-left">
          <button
            className="game__pause-button"
            type="button"
            aria-label={isPaused ? "Resume game" : "Pause game"}
            onClick={handleTogglePause}
          >
            {isPaused ? "▶" : "II"}
          </button>

          <div className="game__lives">
            <span className="game__hud-label">Lives</span>

            <div className="game__hearts">
              {Array.from({ length: 3 }, (_, index) => {
                const isActive = index < lives;

                const isLost = index === lostLifeIndex;

                return (
                  <span
                    key={index}
                    className={[
                      "game__heart",
                      isActive
                        ? "game__heart--active"
                        : "game__heart--inactive",
                      isLost ? "game__heart--lost" : "",
                    ]
                      .filter(Boolean)
                      .join(" ")}
                  >
                    ❤️
                  </span>
                );
              })}
            </div>
          </div>
        </div>

        <div className="game__score">
          <span className="game__hud-label">Score</span>

          <strong>{score}</strong>

          {comboMultiplier > 1 && (
            <span className="game__combo">Combo x{comboMultiplier}</span>
          )}
        </div>

        <div className="game__wave">
          <div className="game__wave-header">
            <span className="game__hud-label">Wave</span>

            <strong>
              {wave} / {MAX_WAVE}
            </strong>
          </div>

          <div className="game__wave-progress-bar">
            <div
              className="game__wave-progress-fill"
              style={{
                width: `${(waveProgress / WORDS_PER_WAVE) * 100}%`,
              }}
            />
          </div>

          <span className="game__wave-progress-text">
            {waveProgress} / {WORDS_PER_WAVE}
          </span>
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
            ref={translationInputRef}
            id="translation"
            className={`translation__input translation__input--${answerState}`}
            value={translation}
            placeholder="Type translation..."
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="none"
            spellCheck={false}
            enterKeyHint="go"
            autoFocus
            disabled={isFiring || isGameOver || isPaused || isCountdownActive}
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
            disabled={
              isFiring ||
              isGameOver ||
              !translation.trim() ||
              isPaused ||
              isCountdownActive
            }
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

            <div className="game-over__stats">
              <div>
                <span>Best combo</span>
                <strong>x{bestCombo}</strong>
              </div>

              <div>
                <span>Correct</span>
                <strong>{correctAnswers}</strong>
              </div>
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

      {isPaused && !isGameOver && (
        <div className="pause-overlay">
          <div className="pause-overlay__content">
            <span>Paused</span>

            <button type="button" onClick={handleTogglePause}>
              Resume
            </button>
          </div>
        </div>
      )}
    </main>
  );
};
