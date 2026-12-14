import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type PointerEvent,
} from "react";

import { StartMenu } from "./components/StartMenu";
import { MultipleChoiceAnswers } from "./components/MultipleChoiceAnswers";
import { useGamePlatform } from "./platform/useGamePlatform";
import {
  ENGLISH_LEVELS,
  getWordIndexes,
  isCorrectTranslation,
  WORD_SECTIONS,
  WORDS,
  type EnglishLevelFilter,
  type WordSection,
} from "./data/words";
import { createMissedWordHistory } from "./data/missedWordHistory";
import { getTopicProgress, readLearnedWordIds, saveLearnedWord } from "./data/wordProgress";
import {
  DIFFICULTIES,
  GAME_MODES,
  getWaveByCorrectAnswers,
  getWaveProgress,
  isMissionComplete,
  MAX_WAVE,
  WORDS_PER_WAVE,
  type Difficulty,
  type GameMode,
} from "./game/config/difficulty";
import { GameEvents, type GameEventMap, type RunConfig } from "./game/GameEvents";
import {
  ANSWER_METHOD_OPTIONS,
  ANSWER_METHOD_STORAGE_KEY,
  ANSWER_METHODS,
  getEffectiveHints,
  HINTS_PREFERENCE_STORAGE_KEY,
  HINTS_UNAVAILABLE_MESSAGE,
  resolveAnswerMethod,
  supportsHints,
  TYPING_UNAVAILABLE_MESSAGE,
  type AnswerMethod,
} from "./game/config/answerMethod";
import { GAMEPLAY_MODES, getBestScoreKey, HINT_RECHARGE_SECONDS, STARTING_LIVES, type GameplayMode } from "./game/config/gameplay";
import { BASE_SCORE, getComboMultiplier } from "./game/config/scoring";
import { createRunWordIndexes, createShuffledWordIndexes } from "./game/utils/wordOrder";
import { canGenerateAnswerOptions, generateAnswerOptions } from "./game/utils/generateAnswerOptions";
import {
  advanceWrongChoice,
  canSubmitAnswer,
  getWrongChoiceForCompletion,
  type QuestionIdentity,
  type WrongChoiceFeedback,
} from "./game/utils/answerSubmission";
import {
  playWrongAnswerSound,
  setGameAudioPaused,
  stopGameSounds,
  unlockGameAudio,
} from "./game/audio/gameAudio";

import "./App.css";

type AnswerState = "idle" | "correct" | "wrong";
type RunPhase = "countdown" | "playing" | "resolving" | "victory" | "defeat";

interface RunState extends RunConfig {
  hostRunId: number;
  mode: GameMode;
  section: WordSection;
  level: EnglishLevelFilter;
  answerMethod: AnswerMethod;
  hintsEnabled: boolean;
  hintRechargeSeconds: number;
  hintVisible: boolean;
  phase: RunPhase;
  hasTarget: boolean;
  wordIndex: number;
  questionId: number;
  choiceOptions?: readonly string[];
  wrongChoice?: WrongChoiceFeedback;
  correctChoice?: string;
  hasAnotherWord: boolean;
  pendingWordIndex?: number;
  lives: number;
  score: number;
  correctAnswers: number;
  combo: number;
  bestCombo: number;
  missedWordIndex?: number;
  missedWordIndexes: number[];
}

type RunSettings = Pick<RunState, "mode" | "gameplay" | "difficulty" | "section" | "level"> & {
  answerMethod?: AnswerMethod;
  hintPreference: boolean;
};

const isHintAvailable = (run: RunState) =>
  getEffectiveHints(run.answerMethod, run.hintsEnabled) && run.phase === "playing" &&
  run.hintRechargeSeconds === 0 && !run.hintVisible;

const difficultyOptions = Object.keys(DIFFICULTIES) as Difficulty[];
const modeOptions = Object.keys(GAME_MODES) as GameMode[];
const gameplayOptions = Object.keys(GAMEPLAY_MODES) as GameplayMode[];
const sectionOptions = Object.entries(WORD_SECTIONS);
const englishLevelOptions = ["all", ...ENGLISH_LEVELS] as const;

const readAnswerMethod = () => {
  try {
    const saved = window.localStorage.getItem(ANSWER_METHOD_STORAGE_KEY);
    return ANSWER_METHOD_OPTIONS.find((method) => method === saved);
  } catch {
    return undefined;
  }
};

const readHintPreference = () => {
  try {
    return window.localStorage.getItem(HINTS_PREFERENCE_STORAGE_KEY) === "true";
  } catch {
    return false;
  }
};

const supportsAnswerMethod = (method: AnswerMethod, indexes: readonly number[]) =>
  method === "typing" || indexes.every((index) => canGenerateAnswerOptions(WORDS[index]));

const createQuestion = (answerMethod: AnswerMethod, questionId: number, wordIndex: number) => ({
  questionId,
  wordIndex,
  choiceOptions: answerMethod === "multiple-choice" ? generateAnswerOptions(WORDS[wordIndex]) : undefined,
  wrongChoice: undefined,
  correctChoice: undefined,
  hintVisible: false,
});

const nextQuestion = (run: RunState, index: number) => createQuestion(run.answerMethod, run.questionId + 1, index);

const readBestScore = (key: string) => {
  try {
    const score = Number(window.localStorage.getItem(key));
    return Number.isSafeInteger(score) && score > 0 ? score : 0;
  } catch {
    return 0;
  }
};

const readBestScores = () => Object.fromEntries(
  modeOptions.flatMap((mode) => gameplayOptions.flatMap((gameplay) =>
    difficultyOptions.flatMap((difficulty) => ANSWER_METHOD_OPTIONS.map((method) => {
      const key = getBestScoreKey(mode, gameplay, difficulty, method);
      return [key, readBestScore(key)] as const;
    })),
  )),
);

const PhaserGame = lazy(() =>
  import("./game/PhaserGame").then(({ PhaserGame }) => ({
    default: PhaserGame,
  })),
);

export const App = () => {
  const [run, setRun] = useState<RunState | null>(null);
  const runRef = useRef<RunState | null>(null);
  const nextRunId = useRef(0);
  const [selectedDifficulty, setSelectedDifficulty] = useState<Difficulty>("normal");
  const [selectedMode, setSelectedMode] = useState<GameMode>("mission");
  const [selectedGameplay, setSelectedGameplay] = useState<GameplayMode>("classic");
  const [selectedSection, setSelectedSection] = useState<WordSection>("all");
  const [selectedLevel, setSelectedLevel] = useState<EnglishLevelFilter>("all");
  const [answerMethodPreference, setAnswerMethodPreference] = useState(readAnswerMethod);
  const [hintPreference, setHintPreference] = useState(readHintPreference);
  const [translation, setTranslation] = useState("");
  const [bestScores, setBestScores] = useState(readBestScores);
  const [learnedWordIds, setLearnedWordIds] = useState(readLearnedWordIds);
  const [missedWordHistory] = useState(createMissedWordHistory);
  const [answerState, setAnswerState] = useState<AnswerState>("idle");
  const [isPaused, setIsPaused] = useState(() => GameEvents.isPaused);
  const [lostLifeIndex, setLostLifeIndex] = useState<number | null>(null);
  const translationInputRef = useRef<HTMLInputElement>(null);
  const wordQueueRef = useRef<number[]>([]);

  const difficulty = run?.difficulty;
  const mode = run?.mode ?? "mission";
  const gameplay = run?.gameplay ?? "classic";
  const score = run?.score ?? 0;
  const lives = run?.lives ?? STARTING_LIVES;
  const correctAnswers = run?.correctAnswers ?? 0;
  const bestCombo = run?.bestCombo ?? 0;
  const currentWordIndex = run?.wordIndex ?? 0;
  const currentWord = WORDS[currentWordIndex];
  const missedWord = run?.missedWordIndex === undefined ? undefined : WORDS[run.missedWordIndex];
  const missedWordIndexes = run?.missedWordIndexes ?? [];
  const outcome = run?.phase;
  const isGameOver = outcome === "victory" || outcome === "defeat";
  const isFiring = outcome === "resolving";
  const isCountdownActive = outcome === "countdown";
  const hasTarget = run?.hasTarget ?? false;
  const scoreKey = run ? getBestScoreKey(run.mode, run.gameplay, run.difficulty, run.answerMethod) : undefined;
  const bestScore = scoreKey ? bestScores[scoreKey] : 0;
  const wave = getWaveByCorrectAnswers(correctAnswers, mode);
  const waveProgress = getWaveProgress(correctAnswers, mode);
  const comboMultiplier = getComboMultiplier(run?.combo ?? 0);
  const topicProgress = useMemo(
    () => getTopicProgress(selectedSection, learnedWordIds, selectedLevel),
    [selectedSection, learnedWordIds, selectedLevel],
  );
  const hasWords = topicProgress.total > 0;

  const publishRun = useCallback((nextRun: RunState | null) => {
    // Phaser can report multiple impacts in one frame, before React commits.
    runRef.current = nextRun;
    setRun(nextRun);
  }, []);

  const getNextWordIndex = useCallback((current: RunState) => {
    if (wordQueueRef.current.length === 0) {
      wordQueueRef.current = createShuffledWordIndexes(
        getWordIndexes(current.section, current.level),
        current.wordIndex,
      );
    }
    return wordQueueRef.current.shift() ?? current.wordIndex;
  }, []);

  const setPaused = useCallback((paused: boolean) => {
    setGameAudioPaused(paused);
    GameEvents.setPaused(paused);
    setIsPaused(paused);
  }, []);

  const preserveTranslationFocus = (event: PointerEvent<HTMLButtonElement>) => {
    if (document.activeElement === translationInputRef.current) event.preventDefault();
  };

  const handleHint = () => {
    const current = runRef.current;
    if (!current || GameEvents.isPaused || !isHintAvailable(current)) return;

    publishRun({ ...current, hintRechargeSeconds: HINT_RECHARGE_SECONDS, hintVisible: true, correctChoice: undefined });
    GameEvents.emit("hint-used", { runId: current.runId });
    translationInputRef.current?.focus({ preventScroll: true });
  };

  const submitAnswer = (submitted: QuestionIdentity, answer: string) => {
    const current = runRef.current;
    if (!current || !canSubmitAnswer(current, submitted, GameEvents.isPaused)) return;

    const multipleChoice = current.answerMethod === "multiple-choice";
    if (multipleChoice ? !current.choiceOptions?.includes(answer) : !answer.trim()) return;

    const word = WORDS[current.wordIndex];
    if (!isCorrectTranslation(word, answer)) {
      playWrongAnswerSound();
      if (multipleChoice) {
        missedWordHistory.record(word.id, "missed");
        publishRun({
          ...current,
          combo: 0,
          correctChoice: undefined,
          hintVisible: false,
          missedWordIndex: undefined,
          missedWordIndexes: [...current.missedWordIndexes, current.wordIndex],
          wrongChoice: { option: answer, phase: "revealing" },
        });
        GameEvents.emit("answer-feedback-start", { runId: submitted.runId, questionId: submitted.questionId });
      } else {
        publishRun({ ...current, combo: 0 });
        setAnswerState("wrong");
        translationInputRef.current?.focus({ preventScroll: true });
      }
      return;
    }

    const nextCorrectAnswers = current.correctAnswers + 1;
    const missionComplete = isMissionComplete(nextCorrectAnswers, current.mode);
    const nextWave = getWaveByCorrectAnswers(nextCorrectAnswers, current.mode);
    const combo = current.combo + 1;
    const multiplier = getComboMultiplier(combo);
    const earnedScore = BASE_SCORE * multiplier;
    const accepted = GameEvents.requestShot({
      runId: current.runId,
      nextWave,
      missionComplete,
      earnedScore,
      comboMultiplier: multiplier,
    });
    if (!accepted) return;

    missedWordHistory.record(word.id, "translated");
    if (!learnedWordIds.has(word.id)) {
      saveLearnedWord(word.id);
      setLearnedWordIds((ids) => new Set(ids).add(word.id));
    }

    const nextWordIndex = missionComplete ? current.wordIndex : getNextWordIndex(current);
    const classic = current.gameplay === "classic";
    const blocksPlay = classic || missionComplete ||
      nextWave > getWaveByCorrectAnswers(current.correctAnswers, current.mode);
    const nextScore = current.score + earnedScore;
    publishRun({
      ...current,
      ...(!classic && !missionComplete ? nextQuestion(current, nextWordIndex) : {}),
      phase: blocksPlay ? "resolving" : "playing",
      hasTarget: accepted.hasTarget,
      correctAnswers: nextCorrectAnswers,
      combo,
      bestCombo: Math.max(current.bestCombo, combo),
      score: nextScore,
      pendingWordIndex: classic && !missionComplete ? nextWordIndex : undefined,
      hintVisible: false,
      missedWordIndex: undefined,
      correctChoice: multipleChoice ? answer : undefined,
    });

    if (!multipleChoice) {
      if (!classic) setTranslation("");
      setAnswerState("correct");
    }
    const key = getBestScoreKey(current.mode, current.gameplay, current.difficulty, current.answerMethod);
    setBestScores((records) => nextScore > records[key] ? { ...records, [key]: nextScore } : records);
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (run?.answerMethod === "typing") submitAnswer(run, translation);
  };

  const handleAnswerMethodChange = (method: AnswerMethod) => {
    if (method === "typing" && !canStartTyping()) return;
    setAnswerMethodPreference(method);
    try {
      window.localStorage.setItem(ANSWER_METHOD_STORAGE_KEY, method);
    } catch {
      // The selection still applies in this session if storage is blocked.
    }
  };

  const handleHintPreferenceChange = (enabled: boolean) => {
    if (!supportsHints(selectedAnswerMethod) || !canStartTyping()) return;
    setHintPreference(enabled);
    try {
      window.localStorage.setItem(HINTS_PREFERENCE_STORAGE_KEY, String(enabled));
    } catch {
      // The preference still applies in this session if storage is blocked.
    }
  };

  const startRun = (settings: RunSettings, priorityIndexes: number[] = []) => {
    const { mode, gameplay, difficulty, section, level } = settings;
    const answerMethod = resolveAnswerMethod(settings.answerMethod, canStartTyping(), isMobileTelegram);
    const previous = runRef.current;

    const indexes = createRunWordIndexes(
      section,
      priorityIndexes,
      missedWordHistory.getCounts(),
      level,
    );
    if (!supportsAnswerMethod(answerMethod, indexes)) return;

    const [firstIndex, ...remainingIndexes] = indexes;
    if (firstIndex === undefined) return;

    stopGameSounds();
    void unlockGameAudio();
    setPaused(!canPlay());
    setSelectedSection(section);
    setSelectedLevel(level);
    setTranslation("");
    setAnswerState("idle");
    setLostLifeIndex(null);
    wordQueueRef.current = remainingIndexes;

    const config: RunConfig = {
      runId: ++nextRunId.current,
      difficulty,
      gameplay,
    };
    publishRun({
      ...config,
      hostRunId: previous?.hostRunId ?? config.runId,
      mode,
      section,
      level,
      answerMethod,
      hintsEnabled: getEffectiveHints(answerMethod, settings.hintPreference),
      hintRechargeSeconds: 0,
      phase: "countdown",
      hasTarget: false,
      ...createQuestion(answerMethod, 1, firstIndex),
      hasAnotherWord: remainingIndexes.length > 0,
      lives: STARTING_LIVES,
      score: 0,
      correctAnswers: 0,
      combo: 0,
      bestCombo: 0,
      missedWordIndexes: [],
    });
    if (previous) GameEvents.emit("restart-game", config);
  };

  const handleRestart = (
    priorityIndexes: number[] = [],
    nextSection = selectedSection,
    nextLevel = selectedLevel,
  ) => {
    const previous = runRef.current;
    if (previous && previous.phase !== "victory" && previous.phase !== "defeat") return;

    startRun({
      mode: selectedMode,
      difficulty: selectedDifficulty,
      gameplay: selectedGameplay,
      section: nextSection,
      level: nextLevel,
      hintPreference,
      answerMethod: answerMethodPreference ?? previous?.answerMethod,
    }, priorityIndexes);
  };

  const handleRestartFromPause = () => {
    const current = runRef.current;
    if (!GameEvents.isPaused || !current || current.phase === "victory" || current.phase === "defeat") return;

    startRun({ ...current, hintPreference: current.hintsEnabled });
  };

  const handleReturnToMenu = () => {
    const current = runRef.current;
    if (!current) return;

    publishRun(null);
    GameEvents.emit("end-run", { runId: current.runId });
    stopGameSounds();
    setPaused(false);
    setTranslation("");
    wordQueueRef.current = [];
  };

  const handleTogglePause = () => {
    if (!runRef.current || isGameOver) return;

    const paused = !GameEvents.isPaused;
    if (!paused && !canPlay()) return;
    if (!paused) void unlockGameAudio();
    setPaused(paused);
  };

  const { canPlay, canStartTyping, isMobileTelegram, typingAvailable } = useGamePlatform({
    canGoBack: run !== null,
    onBack: () => {
      const current = runRef.current;
      if (!current) return;

      if (GameEvents.isPaused || current.phase === "victory" || current.phase === "defeat") {
        handleReturnToMenu();
      } else {
        setPaused(true);
      }
    },
    onHidden: () => {
      const current = runRef.current;
      if (current && current.phase !== "victory" && current.phase !== "defeat") setPaused(true);
    },
  });

  const selectedAnswerMethod = resolveAnswerMethod(answerMethodPreference ?? run?.answerMethod, typingAvailable, isMobileTelegram);
  const choiceAvailable = useMemo(() => supportsAnswerMethod(
    selectedAnswerMethod, getWordIndexes(selectedSection, selectedLevel),
  ), [selectedAnswerMethod, selectedSection, selectedLevel]);
  const canStart = hasWords && choiceAvailable;

  useEffect(() => {
    if (!scoreKey || bestScore <= readBestScore(scoreKey)) return;

    try {
      window.localStorage.setItem(scoreKey, String(bestScore));
    } catch {
      // The in-memory record remains available if storage is blocked.
    }
  }, [bestScore, scoreKey]);

  useEffect(() => {
    const handleSceneReady = ({ runId }: GameEventMap["scene-ready"]) => {
      const current = runRef.current;
      if (current?.phase !== "countdown" || runId < current.hostRunId || runId >= current.runId) return;

      // Restart may have been requested before Phaser finished loading.
      GameEvents.emit("restart-game", {
        runId: current.runId,
        difficulty: current.difficulty,
        gameplay: current.gameplay,
      });
    };

    const handleReady = ({ runId, hasTarget }: GameEventMap["turn-ready"]) => {
      const current = runRef.current;
      if (current?.runId !== runId || (current.phase !== "countdown" && current.phase !== "resolving")) return;

      publishRun({
        ...current,
        ...(current.pendingWordIndex !== undefined ? nextQuestion(current, current.pendingWordIndex) : {}),
        phase: "playing",
        hasTarget,
        pendingWordIndex: undefined,
        correctChoice: undefined,
      });
      setTranslation("");
      setAnswerState("idle");
    };

    const handleTarget = ({ runId, hasTarget }: GameEventMap["target-availability"]) => {
      const current = runRef.current;
      if (current?.runId === runId && current.phase === "playing" && current.hasTarget !== hasTarget) {
        publishRun({ ...current, hasTarget });
      }
    };

    const handleHintRecharge = ({ runId, secondsRemaining }: GameEventMap["hint-recharge"]) => {
      const current = runRef.current;
      if (current?.runId !== runId || !getEffectiveHints(current.answerMethod, current.hintsEnabled) ||
        current.hintRechargeSeconds === 0) return;

      publishRun({ ...current, hintRechargeSeconds: secondsRemaining });
    };

    const handleVictory = ({ runId }: GameEventMap["mission-complete"]) => {
      const current = runRef.current;
      if (current?.runId !== runId || current.phase !== "resolving") return;

      publishRun({ ...current, phase: "victory", hasTarget: false });
      setTranslation("");
      setAnswerState("idle");
    };

    const handleAnswerFeedbackComplete = (question: GameEventMap["answer-feedback-complete"]) => {
      const current = runRef.current;
      if (!current) return;
      const wrongChoice = getWrongChoiceForCompletion(current, question);
      if (!wrongChoice) return;

      const feedback = advanceWrongChoice(wrongChoice, "feedback-complete", current.hasAnotherWord);
      publishRun(feedback
        ? { ...current, wrongChoice: feedback }
        : { ...current, ...nextQuestion(current, getNextWordIndex(current)) });
    };

    const handleAsteroidHit = ({ runId }: GameEventMap["asteroid-hit"]) => {
      const current = runRef.current;
      if (current?.runId !== runId || current.phase !== "playing") return;

      const lives = current.lives - 1;
      const classic = current.gameplay === "classic";
      const missed = !current.wrongChoice && (classic || lives === 0);
      const missedWordIndexes = missed
        ? [...current.missedWordIndexes, current.wordIndex]
        : current.missedWordIndexes;
      if (missed) missedWordHistory.record(WORDS[current.wordIndex].id, "missed");
      const feedback = current.wrongChoice && advanceWrongChoice(current.wrongChoice, "impact", current.hasAnotherWord);
      const shouldAdvance = lives > 0 && (current.wrongChoice ? !feedback : classic);
      setLostLifeIndex(lives);
      publishRun({
        ...current,
        ...(shouldAdvance ? nextQuestion(current, getNextWordIndex(current)) : {}),
        lives,
        combo: 0,
        phase: lives === 0 ? "defeat" : "playing",
        hasTarget: lives > 0 && current.hasTarget,
        hintVisible: !missed && current.hintVisible,
        correctChoice: undefined,
        wrongChoice: lives > 0 ? feedback : undefined,
        missedWordIndex: classic && missed ? current.wordIndex : undefined,
        missedWordIndexes,
      });

      if (missed) {
        setTranslation("");
        setAnswerState("idle");
      }
      if (lives === 0) GameEvents.emit("end-run", { runId });
    };

    GameEvents.on("scene-ready", handleSceneReady);
    GameEvents.on("turn-ready", handleReady);
    GameEvents.on("target-availability", handleTarget);
    GameEvents.on("hint-recharge", handleHintRecharge);
    GameEvents.on("mission-complete", handleVictory);
    GameEvents.on("asteroid-hit", handleAsteroidHit);
    GameEvents.on("answer-feedback-complete", handleAnswerFeedbackComplete);
    return () => {
      GameEvents.off("scene-ready", handleSceneReady);
      GameEvents.off("turn-ready", handleReady);
      GameEvents.off("target-availability", handleTarget);
      GameEvents.off("hint-recharge", handleHintRecharge);
      GameEvents.off("mission-complete", handleVictory);
      GameEvents.off("asteroid-hit", handleAsteroidHit);
      GameEvents.off("answer-feedback-complete", handleAnswerFeedbackComplete);
    };
  }, [getNextWordIndex, missedWordHistory, publishRun]);

  const isTyping = run?.answerMethod === "typing";

  useEffect(() => {
    if (!isTyping) return;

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
  }, [isTyping, currentWordIndex, isFiring, isGameOver, isPaused, isCountdownActive]);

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

  const topicPicker = (
    <div>
      <label>
        Topic
        <select
          name="topic"
          aria-describedby="topic-progress"
          value={selectedSection}
          onChange={(event) => setSelectedSection(event.target.value as WordSection)}
        >
          <option value="all">All words</option>
          {sectionOptions.map(([id, { label }]) => (
            <option key={id} value={id}>{label}</option>
          ))}
        </select>
      </label>
      <small className="topic-progress" id="topic-progress" aria-live="polite">
        {hasWords
          ? `${topicProgress.learned} of ${topicProgress.total} translated`
          : "No words for this topic and level."}
      </small>
    </div>
  );

  const englishLevelPicker = (
    <label>
      English level
      <select
        name="english-level"
        aria-describedby="topic-progress"
        value={selectedLevel}
        onChange={(event) => {
          const level = englishLevelOptions.find((option) => option === event.target.value);
          if (level) setSelectedLevel(level);
        }}
      >
        {englishLevelOptions.map((level) => (
          <option key={level} value={level}>{level === "all" ? "All levels" : level}</option>
        ))}
      </select>
    </label>
  );

  const difficultyPicker = (
    <label>
      Difficulty
      <select
        name="difficulty"
        value={selectedDifficulty}
        onChange={(event) => setSelectedDifficulty(event.target.value as Difficulty)}
      >
        {difficultyOptions.map((option) => (
          <option key={option} value={option}>{DIFFICULTIES[option].label}</option>
        ))}
      </select>
    </label>
  );

  const gameplayPicker = (
    <label>
      Gameplay
      <select
        name="gameplay"
        value={selectedGameplay}
        onChange={(event) => setSelectedGameplay(event.target.value as GameplayMode)}
      >
        {gameplayOptions.map((option) => (
          <option key={option} value={option}>{GAMEPLAY_MODES[option]}</option>
        ))}
      </select>
    </label>
  );

  const hintsAvailable = supportsHints(selectedAnswerMethod);
  const hintPicker = (
    <label className="hint-option">
      <input
        type="checkbox"
        name="hints"
        checked={getEffectiveHints(selectedAnswerMethod, hintPreference)}
        disabled={!hintsAvailable}
        aria-labelledby="hint-preference-label"
        aria-describedby={hintsAvailable ? undefined : "hint-preference-description"}
        onChange={(event) => handleHintPreferenceChange(event.target.checked)}
      />
      <span>
        <span id="hint-preference-label">Enable hints</span>
        {!hintsAvailable && <small id="hint-preference-description">{HINTS_UNAVAILABLE_MESSAGE}</small>}
      </span>
    </label>
  );

  const answerMethodPicker = (
    <label>
      <span id="retry-answer-method-label">Answer Method</span>
      <select
        name="answer-method"
        value={selectedAnswerMethod}
        aria-labelledby="retry-answer-method-label"
        aria-describedby={typingAvailable ? undefined : "retry-typing-availability"}
        onChange={(event) => {
          const method = ANSWER_METHOD_OPTIONS.find((option) => option === event.target.value);
          if (method) handleAnswerMethodChange(method);
        }}
      >
        {ANSWER_METHOD_OPTIONS.map((method) => {
          const locked = method === "typing" && !typingAvailable;
          return (
            <option key={method} value={method} disabled={locked}>
              {locked ? "🔒 " : ""}{ANSWER_METHODS[method].label}
            </option>
          );
        })}
      </select>
      {!typingAvailable && <small id="retry-typing-availability">{TYPING_UNAVAILABLE_MESSAGE}</small>}
    </label>
  );

  if (!difficulty || !run) {
    return (
      <main className="game">
        <StartMenu
          gameplay={selectedGameplay}
          objective={selectedMode}
          topic={selectedSection}
          level={selectedLevel}
          difficulty={selectedDifficulty}
          answerMethod={selectedAnswerMethod}
          typingAvailable={typingAvailable}
          choiceAvailable={choiceAvailable}
          progress={topicProgress}
          bestScores={bestScores}
          runOptions={<>{difficultyPicker}{hintPicker}</>}
          onGameplayChange={setSelectedGameplay}
          onObjectiveChange={setSelectedMode}
          onTopicChange={setSelectedSection}
          onLevelChange={setSelectedLevel}
          onAnswerMethodChange={handleAnswerMethodChange}
          onStart={handleRestart}
        />
      </main>
    );
  }

  const revealingWrongChoice = run.wrongChoice?.phase === "waiting-for-impact" ? undefined : run.wrongChoice;
  const runHintsEnabled = getEffectiveHints(run.answerMethod, run.hintsEnabled);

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
              {Array.from({ length: STARTING_LIVES }, (_, index) => {
                const isActive = index < lives;

                const isLost = index === lostLifeIndex;

                return (
                  <span
                    key={index}
                    style={
                      isLost && isPaused ? { animationPlayState: "paused" } : undefined
                    }
                    onAnimationEnd={
                      isLost
                        ? () => setLostLifeIndex((lostIndex) => lostIndex === index ? null : lostIndex)
                        : undefined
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
              {wave}{mode === "mission" && ` / ${MAX_WAVE}`}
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
          <PhaserGame runId={run.runId} difficulty={difficulty} gameplay={gameplay} />
        </Suspense>
      </section>

      <section className={`translation translation--${isTyping ? "typing" : "choice"}`}>
        <div className="translation__prompt">
          {isTyping
            ? <label className="translation__label" htmlFor="translation">Translate to English</label>
            : <span className="translation__label" id="choice-label">Choose the translation</span>}
          <span className="translation__word" id="translation-prompt" lang="ru" aria-live="polite">
            {currentWord.source}
          </span>
        </div>

        {isTyping && (
          <form className="translation__controls" onSubmit={handleSubmit}>
            <input
              ref={translationInputRef}
              id="translation"
              aria-describedby="translation-prompt"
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

                if (answerState !== "idle") {
                  setAnswerState("idle");
                }
              }}
            />

            <button
              className="translation__button"
              type="submit"
              onPointerDown={preserveTranslationFocus}
              disabled={
                isFiring ||
                isGameOver ||
                !translation.trim() ||
                !hasTarget ||
                isPaused ||
                isCountdownActive
              }
            >
              Fire
            </button>
          </form>
        )}

        {run.choiceOptions && (
          <MultipleChoiceAnswers
            options={run.choiceOptions}
            disabled={outcome !== "playing" || !hasTarget || isPaused || !!run.wrongChoice}
            correctAnswer={revealingWrongChoice
              ? currentWord.translation
              : gameplay === "classic" && isFiring ? run.correctChoice : undefined}
            wrongAnswer={revealingWrongChoice?.option}
            onSelect={(answer) => submitAnswer(run, answer)}
          />
        )}

        <div className="translation__status">
          <p className="translation__feedback" role="status">
            {missedWord && !isGameOver && (
              <>Missed: {missedWord.source} → <strong>{missedWord.translation}</strong></>
            )}
            {run.wrongChoice?.phase === "waiting-for-impact" && "Next attempt after impact"}
            {!run.wrongChoice && gameplay === "survival" && run.phase === "playing" && !hasTarget && "Waiting for target"}
            {run.correctChoice && gameplay === "survival" && !isGameOver && (
              <span className="translation__accepted">✓ {run.correctChoice}</span>
            )}
            {runHintsEnabled && run.hintVisible && (
              <span className="translation__clue">
                Translation <strong>{currentWord.translation}</strong>
              </span>
            )}
          </p>
          {runHintsEnabled && !isGameOver && (
            <button
              className="translation__hint"
              type="button"
              disabled={isPaused || !isHintAvailable(run)}
              onPointerDown={preserveTranslationFocus}
              onClick={handleHint}
            >
              Hint{run.hintRechargeSeconds > 0 && ` (${run.hintRechargeSeconds}s)`}
            </button>
          )}
        </div>
      </section>

      {isGameOver && (
        <div className="game-over">
          <div className="game-over__panel game-over__panel--results">
            <section
              className="game-over__content"
              aria-labelledby="mission-result"
              tabIndex={0}
            >
              {mode === "mission" && outcome === "defeat" && (
                <span className="game-over__label">Mission failed</span>
              )}

              <h1 className="game-over__title" id="mission-result">
                {outcome === "victory" ? "Mission Complete" : "Game Over"}
              </h1>

              <div className="game-over__score">
                <span>Your score</span>
                <strong>{score}</strong>
                <span>
                  Best score ({GAME_MODES[mode]} · {GAMEPLAY_MODES[gameplay]} · {DIFFICULTIES[difficulty].label} · {ANSWER_METHODS[run.answerMethod].label}) {bestScore}
                </span>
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

                {mode === "endless" && (
                  <div>
                    <span>Wave reached</span>
                    <strong>{wave}</strong>
                  </div>
                )}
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
              <details className="game-over__settings">
                <summary>
                  Change settings
                  {!hasWords && <span className="game-over__settings-empty"> · No words available</span>}
                  {!choiceAvailable && <span className="game-over__settings-empty"> · Too few distinct answers</span>}
                </summary>
                <div className="game-over__options">
                  {topicPicker}
                  {englishLevelPicker}
                  <label>
                    Objective
                    <select
                      name="mode"
                      value={selectedMode}
                      onChange={(event) => setSelectedMode(event.target.value as GameMode)}
                    >
                      {modeOptions.map((option) => (
                        <option key={option} value={option}>{GAME_MODES[option]}</option>
                      ))}
                    </select>
                  </label>
                  {difficultyPicker}
                  {gameplayPicker}
                  {answerMethodPicker}
                  {hintPicker}
                </div>
              </details>
              <div className="game-over__buttons">
                <button
                  className="game-over__button"
                  type="button"
                  disabled={!canStart}
                  onClick={() => handleRestart()}
                >
                  {outcome === "victory" ? "Play Again" : "Try Again"}
                </button>
                <button className="game-over__button game-over__button--secondary" type="button" onClick={handleReturnToMenu}>
                  Main Menu
                </button>
              </div>

              {missedWordIndexes.length > 0 && (
                <button
                  className="game-over__button game-over__button--practice"
                  type="button"
                  disabled={!supportsAnswerMethod(selectedAnswerMethod, getWordIndexes(run.section, run.level))}
                  onClick={() => handleRestart(missedWordIndexes, run.section, run.level)}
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
            <button type="button" onClick={handleRestartFromPause}>
              Restart
            </button>
            <button type="button" onClick={handleReturnToMenu}>
              Main Menu
            </button>
          </div>
        </div>
      )}
    </main>
  );
};
