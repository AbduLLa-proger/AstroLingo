export interface GameEventMap {
  "correct-answer": {
    nextWord: string;
  };
  "shot-complete": undefined;
}

type GameEvent = keyof GameEventMap;

type GameEventListener<TEvent extends GameEvent> = (
  payload: GameEventMap[TEvent],
) => void;

type UnknownListener = (payload: unknown) => void;

export interface GameEventMap {
  "correct-answer": {
    nextWord: string;
  };
  "shot-complete": undefined;

  "asteroid-hit": undefined;

  "show-next-word": {
    word: string;
  };

  "game-over": undefined;

  "restart-game": {
    word: string;
  };
}

const listeners = new Map<GameEvent, Set<UnknownListener>>();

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
