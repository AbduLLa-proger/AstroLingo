type GameEvent = keyof GameEventMap;

type GameEventListener<TEvent extends GameEvent> = (
  payload: GameEventMap[TEvent],
) => void;

type UnknownListener = (payload: unknown) => void;

const listeners = new Map<GameEvent, Set<UnknownListener>>();

export interface GameEventMap {
  "correct-answer": {
    nextWord: string;
    wave: number;
    earnedScore: number;
    comboMultiplier: number;
  };

  "shot-complete": undefined;
  "asteroid-hit": undefined;

  "show-next-word": {
    word: string;
    wave: number;
  };

  "game-over": undefined;

  "restart-game": {
    word: string;
    wave: number;
  };

  "pause-game": undefined;
  "resume-game": undefined;

  "countdown-complete": undefined;
}

export const GameEvents = {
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

  clear(event: GameEvent) {
    listeners.get(event)?.clear();
  },
};
