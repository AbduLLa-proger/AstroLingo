import assert from "node:assert/strict";
import { test } from "node:test";
import { selectPriorityTarget } from "../src/game/asteroids/targeting.ts";
import { getBestScoreKey, getSurvivalTiming, STARTING_LIVES } from "../src/game/config/gameplay.ts";
import { isMissionComplete, MISSION_WORD_COUNT } from "../src/game/config/difficulty.ts";
import { GameEvents } from "../src/game/GameEvents.ts";

test("priority uses time to impact, then position, then the oldest ID", () => {
  const highFast = { id: 2, y: 210, timeToImpact: 300 };
  const lowSlow = { id: 1, y: 480, timeToImpact: 500 };
  assert.equal(selectPriorityTarget([lowSlow, highFast]), highFast);
  assert.equal(selectPriorityTarget([highFast, { ...lowSlow, timeToImpact: 300 }])?.id, 1);
  assert.equal(selectPriorityTarget([highFast, { ...highFast, id: 1 }])?.id, 1);
  assert.equal(selectPriorityTarget([]), undefined);
});

test("Survival starts with three lives and uses capped wave timing", () => {
  assert.equal(STARTING_LIVES, 3);
  for (let wave = 1; wave <= 10; wave += 1) {
    assert.deepEqual(getSurvivalTiming(wave, "normal"), {
      spawnInterval: 3000 - (wave - 1) * 200,
      flightDuration: 10000 - (wave - 1) * 500,
    });
  }
  assert.deepEqual(getSurvivalTiming(1, "easy"), { spawnInterval: 3750, flightDuration: 12500 });
  assert.deepEqual(getSurvivalTiming(100, "hard"), { spawnInterval: 900, flightDuration: 4125 });
  assert.equal(isMissionComplete(MISSION_WORD_COUNT, "mission"), true);
  assert.equal(isMissionComplete(MISSION_WORD_COUNT, "endless"), false);
});

test("Classic keeps the legacy keys and Survival records are distinct", () => {
  assert.equal(getBestScoreKey("mission", "classic", "normal"), "astrolingo.bestScore");
  for (const difficulty of ["easy", "hard"]) {
    assert.equal(getBestScoreKey("mission", "classic", difficulty), "astrolingo.bestScore." + difficulty);
  }
  for (const difficulty of ["easy", "normal", "hard"]) {
    assert.equal(getBestScoreKey("endless", "classic", difficulty), "astrolingo.bestScore.endless." + difficulty);
  }
  const keys = ["mission", "endless"].flatMap((mode) => ["classic", "survival"].flatMap(
    (gameplay) => ["easy", "normal", "hard"].map((difficulty) => getBestScoreKey(mode, gameplay, difficulty)),
  ));
  assert.equal(new Set(keys).size, 12);
});

test("shot requests require a live scene handler and are rejected during pause", (context) => {
  const request = { runId: 1, nextWave: 1, missionComplete: false, earnedScore: 100, comboMultiplier: 1 };
  assert.equal(GameEvents.requestShot(request), null);
  const unregisterOld = GameEvents.registerShotHandler(() => {
    assert.fail("The previous run accepted a shot");
  });
  const unregister = GameEvents.registerShotHandler((shot) =>
    shot.runId === 2 ? { hasTarget: false } : null,
  );
  context.after(() => {
    unregister();
    GameEvents.setPaused(false);
  });
  unregisterOld();
  assert.equal(GameEvents.requestShot(request), null);
  assert.deepEqual(GameEvents.requestShot({ ...request, runId: 2 }), { hasTarget: false });
  GameEvents.setPaused(true);
  assert.equal(GameEvents.requestShot({ ...request, runId: 2 }), null);
  GameEvents.setPaused(false);
  unregister();
  assert.equal(GameEvents.requestShot({ ...request, runId: 2 }), null);
});
