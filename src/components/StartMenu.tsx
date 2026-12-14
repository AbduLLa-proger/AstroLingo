import { memo, type ReactNode } from "react";
import {
  ENGLISH_LEVELS,
  WORD_SECTIONS,
  type EnglishLevelFilter,
  type WordSection,
} from "../data/words";
import { GAME_MODES, MAX_WAVE, type Difficulty, type GameMode } from "../game/config/difficulty";
import { ANSWER_METHOD_OPTIONS, ANSWER_METHODS, TYPING_UNAVAILABLE_MESSAGE, type AnswerMethod } from "../game/config/answerMethod";
import { GAMEPLAY_MODES, getBestScoreKey, type GameplayMode } from "../game/config/gameplay";
import "./StartMenu.css";

interface StartMenuProps {
  gameplay: GameplayMode;
  objective: GameMode;
  topic: WordSection;
  level: EnglishLevelFilter;
  difficulty: Difficulty;
  answerMethod: AnswerMethod;
  typingAvailable: boolean;
  choiceAvailable: boolean;
  progress: { learned: number; total: number };
  bestScores: Readonly<Record<string, number>>;
  runOptions: ReactNode;
  onGameplayChange: (gameplay: GameplayMode) => void;
  onObjectiveChange: (objective: GameMode) => void;
  onTopicChange: (topic: WordSection) => void;
  onLevelChange: (level: EnglishLevelFilter) => void;
  onAnswerMethodChange: (answerMethod: AnswerMethod) => void;
  onStart: () => void;
}

type NamedTopic = keyof typeof WORD_SECTIONS;

const gameplayDetails = {
  classic: { icon: "◎", description: "One asteroid at a time." },
  survival: { icon: "✦", description: "Face several asteroids at once." },
} satisfies Record<GameplayMode, { icon: string; description: string }>;

const objectiveDescriptions = {
  mission: `Clear ${MAX_WAVE} waves to win.`,
  endless: "Play until you run out of lives.",
} satisfies Record<GameMode, string>;

const topicIcons: Partial<Record<WordSection, string>> = {
  all: "🎲",
  fruits: "🍎",
  vegetables: "🥕",
  kitchen: "🍳",
  computers: "💻",
  home: "🏠",
  city: "🏙️",
  nature: "🌿",
  people: "👥",
  clothes: "👕",
  animals: "🐾",
  travel: "✈️",
  school: "📚",
  dailyActions: "☀️",
};

const featuredTopics: NamedTopic[] = ["fruits", "vegetables", "kitchen", "computers"];
const namedTopics = (Object.keys(WORD_SECTIONS) as NamedTopic[]).filter(
  (topic) => !featuredTopics.includes(topic),
);
const topics = [
  { id: "all", label: "All words" } as const,
  ...[...featuredTopics, ...namedTopics].map((id) => ({ id, label: WORD_SECTIONS[id].label })),
];
const levels = ["all", ...ENGLISH_LEVELS] as const;
const gameplayOptions = Object.keys(GAMEPLAY_MODES) as GameplayMode[];
const objectiveOptions = Object.keys(GAME_MODES) as GameMode[];

const GameplayChoices = memo(function GameplayChoices({
  gameplay,
  onGameplayChange,
}: Pick<StartMenuProps, "gameplay" | "onGameplayChange">) {
  return (
    <fieldset className="start-menu__group">
      <legend>Gameplay</legend>
      <div className="start-menu__gameplays">
        {gameplayOptions.map((option) => (
          <label className="start-menu__card" data-gameplay={option} key={option}>
            <span className="start-menu__gameplay-icon" aria-hidden="true">
              {gameplayDetails[option].icon}
            </span>
            <span className="start-menu__card-copy">
              <strong id={`start-gameplay-${option}`}>{GAMEPLAY_MODES[option]}</strong>
              <span id={`start-gameplay-description-${option}`}>{gameplayDetails[option].description}</span>
            </span>
            <input
              type="radio"
              name="gameplay"
              value={option}
              checked={gameplay === option}
              onChange={() => onGameplayChange(option)}
              aria-labelledby={`start-gameplay-${option}`}
              aria-describedby={`start-gameplay-description-${option}`}
            />
          </label>
        ))}
      </div>
    </fieldset>
  );
});

const ObjectiveChoices = memo(function ObjectiveChoices({
  gameplay,
  objective,
  difficulty,
  answerMethod,
  bestScores,
  onObjectiveChange,
}: Pick<StartMenuProps, "gameplay" | "objective" | "difficulty" | "answerMethod" | "bestScores" | "onObjectiveChange">) {
  return (
    <fieldset className="start-menu__group" aria-describedby="start-objective-description">
      <legend>Objective</legend>
      <div className="start-menu__objectives">
        {objectiveOptions.map((option) => (
          <label className="start-menu__objective" key={option}>
            <input
              className="start-menu__choice-input"
              type="radio"
              name="mode"
              value={option}
              checked={objective === option}
              onChange={() => onObjectiveChange(option)}
              aria-labelledby={`start-objective-${option}`}
              aria-describedby={`start-best-${option}`}
            />
            <strong id={`start-objective-${option}`}>{GAME_MODES[option]}</strong>
            <span className="start-menu__record" id={`start-best-${option}`}>
              Best <b>{bestScores[getBestScoreKey(option, gameplay, difficulty, answerMethod)].toLocaleString("en-US")}</b>
            </span>
          </label>
        ))}
      </div>
      <p className="start-menu__objective-description" id="start-objective-description">
        {objectiveDescriptions[objective]}
      </p>
    </fieldset>
  );
});

const TopicChoices = memo(function TopicChoices({
  topic,
  onTopicChange,
}: Pick<StartMenuProps, "topic" | "onTopicChange">) {
  return (
    <fieldset className="start-menu__group" aria-describedby="topic-progress">
      <legend>Topic</legend>
      <div className="start-menu__topics">
        {topics.map(({ id, label }) => (
          <label className="start-menu__topic" key={id}>
            <input
              className="start-menu__choice-input"
              type="radio"
              name="topic"
              value={id}
              checked={topic === id}
              onChange={() => onTopicChange(id)}
            />
            <span className="start-menu__topic-icon" aria-hidden="true">{topicIcons[id] ?? "✦"}</span>
            <span>{label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
});

const LevelChoices = memo(function LevelChoices({
  level,
  onLevelChange,
}: Pick<StartMenuProps, "level" | "onLevelChange">) {
  return (
    <fieldset className="start-menu__group" aria-describedby="topic-progress">
      <legend>English level</legend>
      <div className="start-menu__levels">
        {levels.map((option) => (
          <label className="start-menu__level" key={option}>
            <input
              className="start-menu__choice-input"
              type="radio"
              name="english-level"
              value={option}
              checked={level === option}
              onChange={() => onLevelChange(option)}
              aria-label={option === "all" ? "All levels" : option}
            />
            {option === "all" ? "All" : option}
          </label>
        ))}
      </div>
    </fieldset>
  );
});

export const StartMenu = ({
  gameplay,
  objective,
  topic,
  level,
  difficulty,
  answerMethod,
  typingAvailable,
  choiceAvailable,
  progress,
  bestScores,
  runOptions,
  onGameplayChange,
  onObjectiveChange,
  onTopicChange,
  onLevelChange,
  onAnswerMethodChange,
  onStart,
}: StartMenuProps) => (
  <div className="start-screen">
    <form
      className="start-menu"
      onSubmit={(event) => {
        event.preventDefault();
        if (progress.total > 0 && choiceAvailable) onStart();
      }}
    >
      <div className="start-menu__body">
        <header className="start-menu__header">
          <span className="start-menu__emblem" aria-hidden="true" />
          <h1>Astro<span>Lingo</span></h1>
        </header>

        <GameplayChoices gameplay={gameplay} onGameplayChange={onGameplayChange} />

        <ObjectiveChoices
          gameplay={gameplay}
          objective={objective}
          difficulty={difficulty}
          answerMethod={answerMethod}
          bestScores={bestScores}
          onObjectiveChange={onObjectiveChange}
        />

        <fieldset className="start-menu__group">
          <legend>Answer Method</legend>
          <div className="start-menu__objectives">
            {ANSWER_METHOD_OPTIONS.map((method) => {
              const { label, description } = ANSWER_METHODS[method];
              const locked = method === "typing" && !typingAvailable;
              return (
                <label className="start-menu__objective" key={method}>
                  <input
                    className="start-menu__choice-input"
                    type="radio"
                    name="answer-method"
                    value={method}
                    checked={answerMethod === method}
                    disabled={locked}
                    onChange={() => onAnswerMethodChange(method)}
                    aria-labelledby={`answer-method-${method}`}
                    aria-describedby={`answer-method-description-${method}`}
                  />
                  <strong id={`answer-method-${method}`}>
                    {locked && <span aria-hidden="true">🔒 </span>}{label}
                  </strong>
                  <span className="start-menu__record" id={`answer-method-description-${method}`}>
                    {locked ? TYPING_UNAVAILABLE_MESSAGE : description}
                  </span>
                </label>
              );
            })}
          </div>
        </fieldset>

        <TopicChoices topic={topic} onTopicChange={onTopicChange} />

        <LevelChoices level={level} onLevelChange={onLevelChange} />

        <div className="game-over__options start-menu__settings">{runOptions}</div>
      </div>

      <footer className="start-menu__footer">
        <p id="topic-progress" aria-live="polite">
          {progress.total > 0
            ? `${progress.learned} of ${progress.total} translated`
            : "No words for this topic and level."}
        </p>
        {!choiceAvailable && <p role="status">This selection has too few distinct answers for Multiple Choice.</p>}
        <button className="start-menu__start" type="submit" disabled={progress.total === 0 || !choiceAvailable}>
          Start
        </button>
      </footer>
    </form>
  </div>
);
