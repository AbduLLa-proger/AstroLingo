import type { Difficulty } from "./config/difficulty";
import type { GameplayMode } from "./config/gameplay";
import type { QuestionIdentity } from "./utils/answerSubmission";

type GameEvent = keyof GameEventMap;

type GameEventListener<TEvent extends GameEvent> = (
  payload: GameEventMap[TEvent],
) => void;

type UnknownListener = (payload: unknown) => void;

const listeners = new Map<GameEvent, Set<UnknownListener>>();
let paused = false;

export interface RunConfig {
  runId: number;
  difficulty: Difficulty;
  gameplay: GameplayMode;
}

interface RunEvent {
  runId: number;
}

interface TargetAvailability extends RunEvent {
  hasTarget: boolean;
}

export interface ShotRequest extends RunEvent {
  nextWave: number;
  missionComplete: boolean;
  earnedScore: number;
  comboMultiplier: number;
}

type ShotHandler = (request: ShotRequest) => { hasTarget: boolean } | null;
let shotHandler: ShotHandler | undefined;

export interface GameEventMap {
  "scene-ready": RunEvent;
  "turn-ready": TargetAvailability;
  "target-availability": TargetAvailability;
  "mission-complete": RunEvent;
  "asteroid-hit": RunEvent & { asteroidId: number };
  "hint-used": RunEvent;
  "hint-recharge": RunEvent & { secondsRemaining: number };
  "answer-feedback-start": QuestionIdentity;
  "answer-feedback-complete": QuestionIdentity;
  "end-run": RunEvent;
  "restart-game": RunConfig;
  "pause-changed": boolean;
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

  registerShotHandler(handler: ShotHandler) {
    shotHandler = handler;

    return () => {
      if (shotHandler === handler) shotHandler = undefined;
    };
  },

  requestShot(request: ShotRequest) {
    return paused ? null : shotHandler?.(request) ?? null;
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
