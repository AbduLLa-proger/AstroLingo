import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";

import { WORDS, type TranslationWord } from "./data/words";
import {
  DIFFICULTIES,
  getWaveByCorrectAnswers,
  getWaveProgress,
  MAX_WAVE,
  MISSION_WORD_COUNT,
  WORDS_PER_WAVE,
  type Difficulty,
} from "./game/config/difficulty";
import { GameEvents, type GameEventMap } from "./game/GameEvents";
import { BASE_SCORE, getComboMultiplier } from "./game/config/scoring";
import { createShuffledWordIndexes } from "./game/utils/wordOrder";
import {
  playWrongAnswerSound,
  setGameAudioPaused,
  stopGameSounds,
  unlockGameAudio,
} from "./game/audio/gameAudio";

import "./App.css";

type AnswerState = "idle" | "correct" | "wrong";

const BEST_SCORE_KEY = "astrolingo.bestScore";
const difficultyOptions = Object.keys(DIFFICULTIES) as Difficulty[];

const bestScoreKey = (difficulty: Difficulty) =>
  difficulty === "normal" ? BEST_SCORE_KEY : `${BEST_SCORE_KEY}.${difficulty}`;

const readBestScore = (difficulty: Difficulty) => {
  try {
    const storedScore = Number(window.localStorage.getItem(bestScoreKey(difficulty)));
    return Number.isSafeInteger(storedScore) && storedScore > 0 ? storedScore : 0;
  } catch {
    return 0;
  }
};

const PhaserGame = lazy(() =>
  import("./game/PhaserGame").then(({ PhaserGame }) => ({
    default: PhaserGame,
  })),
);

export const App = () => {
  const [difficulty, setDifficulty] = useState<Difficulty | null>(null);
  const [selectedDifficulty, setSelectedDifficulty] = useState<Difficulty>("normal");
  const [translation, setTranslation] = useState("");
  const [score, setScore] = useState(0);
  const [bestScores, setBestScores] = useState(() => ({
    easy: readBestScore("easy"),
    normal: readBestScore("normal"),
    hard: readBestScore("hard"),
  }));
  const [answerState, setAnswerState] = useState<AnswerState>("idle");
  const [isFiring, setIsFiring] = useState(false);
  const [currentWordIndex, setCurrentWordIndex] = useState(0);
  const [lives, setLives] = useState(3);
  const [outcome, setOutcome] = useState<"victory" | "defeat" | null>(null);
  const [correctAnswers, setCorrectAnswers] = useState(0);
  const [combo, setCombo] = useState(0);
  const [bestCombo, setBestCombo] = useState(0);
  const [isPaused, setIsPaused] = useState(() => GameEvents.isPaused);
  const [isCountdownActive, setIsCountdownActive] = useState(true);

  const [lostLifeIndex, setLostLifeIndex] = useState<number | null>(null);
  const [missedWord, setMissedWord] = useState<TranslationWord | null>(null);
  const [missedWordIndexes, setMissedWordIndexes] = useState<number[]>([]);

  const translationInputRef = useRef<HTMLInputElement>(null);

  const wordQueueRef = useRef<number[]>([]);

  const pendingWordIndexRef = useRef<number | null>(null);

  const currentWord = WORDS[currentWordIndex];
  const isGameOver = outcome !== null;

  const wave = getWaveByCorrectAnswers(correctAnswers);
  const comboMultiplier = getComboMultiplier(combo);

  const waveProgress = getWaveProgress(correctAnswers);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!difficulty || isFiring || isGameOver || GameEvents.isPaused || isCountdownActive) {
      return;
    }

    const normalizedTranslation = translation.trim().toLowerCase();
    const normalizedCorrectAnswer = currentWord.translation.toLowerCase();

    if (normalizedTranslation !== normalizedCorrectAnswer) {
      playWrongAnswerSound();

      setCombo(0);
      setAnswerState("wrong");

      translationInputRef.current?.focus({ preventScroll: true });

      return;
    }

    const nextCorrectAnswers = correctAnswers + 1;
    const nextWordIndex = nextCorrectAnswers >= MISSION_WORD_COUNT
      ? null
      : getNextWordIndex(currentWordIndex);

    pendingWordIndexRef.current = nextWordIndex;

    const nextWave = getWaveByCorrectAnswers(nextCorrectAnswers);

    const nextCombo = combo + 1;

    const nextComboMultiplier = getComboMultiplier(nextCombo);

    const earnedScore = BASE_SCORE * nextComboMultiplier;
    const nextScore = score + earnedScore;

    setCorrectAnswers(nextCorrectAnswers);

    setCombo(nextCombo);

    setBestCombo((currentBestCombo) => Math.max(currentBestCombo, nextCombo));

    setAnswerState("correct");
    setMissedWord(null);
    setIsFiring(true);

    setScore(nextScore);
    setBestScores((currentBestScores) =>
      nextScore > currentBestScores[difficulty]
        ? { ...currentBestScores, [difficulty]: nextScore }
        : currentBestScores,
    );

    GameEvents.emit("correct-answer", {
      nextWord: nextWordIndex === null ? null : WORDS[nextWordIndex].source,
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

  const setPaused = useCallback((paused: boolean) => {
    setGameAudioPaused(paused);
    GameEvents.setPaused(paused);
    setIsPaused(paused);
  }, []);

  const handleRestart = (priorityIndexes: number[] = []) => {
    stopGameSounds();
    void unlockGameAudio();

    const [firstIndex = 0, ...remainingPriorityIndexes] = priorityIndexes;
    const remainingIndexes = createShuffledWordIndexes(WORDS.length, firstIndex)
      .filter((index) => !remainingPriorityIndexes.includes(index));

    setDifficulty(selectedDifficulty);
    setLives(3);
    setScore(0);
    setCorrectAnswers(0);
    setCurrentWordIndex(firstIndex);
    setCombo(0);
    setBestCombo(0);
    setTranslation("");
    setAnswerState("idle");
    setIsFiring(false);
    setOutcome(null);
    setPaused(false);
    setIsCountdownActive(true);
    setLostLifeIndex(null);
    setMissedWord(null);
    wordQueueRef.current = [...remainingPriorityIndexes, ...remainingIndexes];
    setMissedWordIndexes([]);

    pendingWordIndexRef.current = null;

    if (difficulty) {
      GameEvents.emit("restart-game", {
        word: WORDS[firstIndex].source,
        wave: 1,
        difficulty: selectedDifficulty,
      });
    }
  };

  const handleTogglePause = () => {
    if (!difficulty || isGameOver) {
      return;
    }

    const paused = !GameEvents.isPaused;
    if (!paused) {
      void unlockGameAudio();
    }

    setPaused(paused);
  };

  useEffect(() => {
    if (difficulty && bestScores[difficulty] > readBestScore(difficulty)) {
      try {
        window.localStorage.setItem(bestScoreKey(difficulty), String(bestScores[difficulty]));
      } catch {
        // The in-memory record remains available if storage is blocked.
      }
    }
  }, [bestScores, difficulty]);

  useEffect(() => {
    const handleShotComplete = ({ missionComplete }: GameEventMap["shot-complete"]) => {
      const nextWordIndex = pendingWordIndexRef.current;

      if (missionComplete) {
        setOutcome("victory");
      }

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
      const word = WORDS[currentWordIndex];

      setLostLifeIndex(lostIndex);
      setMissedWord(word);
      setMissedWordIndexes((indexes) => [...indexes, currentWordIndex]);

      setTranslation("");
      setAnswerState("idle");
      setIsFiring(false);
      setCombo(0);

      if (lives <= 1) {
        setLives(0);
        setOutcome("defeat");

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
    const viewport = window.visualViewport;
    if (!viewport) {
      return;
    }

    const rootStyle = document.documentElement.style;
    const syncViewportHeight = () => {
      if (viewport.scale === 1) {
        rootStyle.setProperty("--game-viewport-height", `${viewport.height}px`);
      } else {
        rootStyle.removeProperty("--game-viewport-height");
      }
    };

    syncViewportHeight();
    viewport.addEventListener("resize", syncViewportHeight);
    return () => {
      viewport.removeEventListener("resize", syncViewportHeight);
      rootStyle.removeProperty("--game-viewport-height");
    };
  }, []);

  useEffect(() => {
    if (isGameOver || isPaused || isCountdownActive) {
      translationInputRef.current?.blur();

      return;
    }

    if (isFiring) {
      return;
    }

    const animationFrame = requestAnimationFrame(() => {
      translationInputRef.current?.focus({ preventScroll: true });
    });

    return () => {
      cancelAnimationFrame(animationFrame);
    };
  }, [currentWordIndex, isFiring, isGameOver, isPaused, isCountdownActive]);

  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.hidden && difficulty && !isGameOver) {
        setPaused(true);
      }
    };

    handleVisibilityChange();
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [difficulty, isGameOver, setPaused]);

  useEffect(() => {
    const handleInteraction = () => {
      void unlockGameAudio();
    };

    window.addEventListener("pointerup", handleInteraction, true);
    window.addEventListener("keydown", handleInteraction, true);
    window.addEventListener("click", handleInteraction, true);

    return () => {
      window.removeEventListener("pointerup", handleInteraction, true);
      window.removeEventListener("keydown", handleInteraction, true);
      window.removeEventListener("click", handleInteraction, true);
      stopGameSounds();
    };
  }, []);

  const difficultyPicker = (
    <label className="game-over__difficulty">
      Difficulty
      <select
        value={selectedDifficulty}
        onChange={(event) => setSelectedDifficulty(event.target.value as Difficulty)}
      >
        {difficultyOptions.map((option) => (
          <option key={option} value={option}>{DIFFICULTIES[option].label}</option>
        ))}
      </select>
    </label>
  );

  if (!difficulty) {
    return (
      <main className="game">
        <div className="game-over">
          <div className="game-over__panel">
            <h1 className="game-over__title">AstroLingo</h1>
            {difficultyPicker}
            <button className="game-over__button" type="button" onClick={() => handleRestart()}>
              Start
            </button>
          </div>
        </div>
      </main>
    );
  }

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
                    style={
                      isLost && isPaused ? { animationPlayState: "paused" } : undefined
                    }
                    onAnimationEnd={
                      isLost ? () => setLostLifeIndex(null) : undefined
                    }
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
          <PhaserGame difficulty={difficulty} />
        </Suspense>
      </section>

      <section className="translation">
        <label className="translation__label" htmlFor="translation">
          Translate to English
          <span className="translation__word" lang="ru">{currentWord.source}</span>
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
            disabled={isGameOver || isPaused || isCountdownActive}
            onChange={(event) => {
              if (isFiring) {
                return;
              }

              setTranslation(event.target.value);

              if (answerState === "wrong") {
                setAnswerState("idle");
              }
            }}
          />

          <button
            className="translation__button"
            type="submit"
            onPointerDown={(event) => {
              if (document.activeElement === translationInputRef.current) {
                event.preventDefault();
              }
            }}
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

        <p className="translation__feedback" role="status">
          {missedWord && !isGameOver && (
            <>Missed: {missedWord.source} → <strong>{missedWord.translation}</strong></>
          )}
        </p>
      </section>

      {isGameOver && (
        <div className="game-over">
          <div className="game-over__panel game-over__panel--results">
            <section
              className="game-over__content"
              aria-labelledby="mission-result"
              tabIndex={0}
            >
              {outcome === "defeat" && (
                <span className="game-over__label">Mission failed</span>
              )}

              <h1 className="game-over__title" id="mission-result">
                {outcome === "victory" ? "Mission Complete" : "Game Over"}
              </h1>

              <div className="game-over__score">
                <span>Your score</span>
                <strong>{score}</strong>
                <span>Best score ({DIFFICULTIES[difficulty].label}) {bestScores[difficulty]}</span>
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

              {missedWordIndexes.length > 0 && (
                <section className="game-over__review">
                  <h2>Missed words</h2>
                  <ul>
                    {missedWordIndexes.map((wordIndex, index) => (
                      <li key={index}>
                        {WORDS[wordIndex].source} → <strong>{WORDS[wordIndex].translation}</strong>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </section>

            <div className="game-over__actions">
              {difficultyPicker}
              <button
                className="game-over__button"
                type="button"
                onClick={() => handleRestart()}
              >
                {outcome === "victory" ? "Play Again" : "Try Again"}
              </button>

              {missedWordIndexes.length > 0 && (
                <button
                  className="game-over__button game-over__button--practice"
                  type="button"
                  onClick={() => handleRestart([...new Set(missedWordIndexes)])}
                >
                  Practice missed words
                </button>
              )}
            </div>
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
