import type { Difficulty } from "./config/difficulty";

type GameEvent = keyof GameEventMap;

type GameEventListener<TEvent extends GameEvent> = (
  payload: GameEventMap[TEvent],
) => void;

type UnknownListener = (payload: unknown) => void;

const listeners = new Map<GameEvent, Set<UnknownListener>>();
let paused = false;

export interface GameEventMap {
  "correct-answer": {
    nextWord: string | null;
    wave: number;
    earnedScore: number;
    comboMultiplier: number;
  };

  "shot-complete": { missionComplete: boolean };
  "asteroid-hit": undefined;

  "show-next-word": {
    word: string;
    wave: number;
  };

  "game-over": undefined;

  "restart-game": {
    word: string;
    wave: number;
    difficulty: Difficulty;
  };

  "pause-changed": boolean;

  "countdown-complete": undefined;
}

export const GameEvents = {
  get isPaused() {
    return paused;
  },

  setPaused(nextPaused: boolean) {
    if (paused === nextPaused) {
      return;
    }

    paused = nextPaused;
    GameEvents.emit("pause-changed", paused);
  },

  on<TEvent extends GameEvent>(
    event: TEvent,
    listener: GameEventListener<TEvent>,
  ) {
    const eventListeners = listeners.get(event) ?? new Set<UnknownListener>();

    eventListeners.add(listener as UnknownListener);
    listeners.set(event, eventListeners);
  },

  off<TEvent extends GameEvent>(
    event: TEvent,
    listener: GameEventListener<TEvent>,
  ) {
    listeners.get(event)?.delete(listener as UnknownListener);
  },

  emit<TEvent extends GameEvent>(event: TEvent, payload: GameEventMap[TEvent]) {
    listeners.get(event)?.forEach((listener) => {
      listener(payload);
    });
  },
};
