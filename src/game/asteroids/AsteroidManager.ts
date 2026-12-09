import Phaser from "phaser";
import { GAME_HEIGHT, GAME_WIDTH } from "../config/gameConfig";
import { MAX_SURVIVAL_ASTEROIDS, type GameplayMode } from "../config/gameplay";
import { selectPriorityTarget } from "./targeting";

export const ASTEROID_TEXTURES = [
  "asteroid-01",
  "asteroid-02",
  "asteroid-03",
  "asteroid-04",
] as const;

const ASTEROID_SCALE = 0.85;
const SPAWN_Y = 145;
const IMPACT_Y = GAME_HEIGHT - 155;
const EDGE_PADDING = 105;

interface Asteroid {
  id: number;
  body: Phaser.GameObjects.Container;
  rotation: Phaser.Tweens.Tween;
  duration: number;
  movement?: Phaser.Tweens.Tween;
}

export class AsteroidManager {
  private readonly scene: Phaser.Scene;
  private readonly gameplay: GameplayMode;
  private readonly onImpact: (asteroidId: number) => void;
  private readonly onAvailabilityChanged: (available: boolean) => void;
  private readonly active = new Map<number, Asteroid>();
  private readonly reserved = new Map<number, Asteroid>();
  private readonly indicator?: Phaser.GameObjects.Graphics;
  private target?: Asteroid;
  private spawnTimer?: Phaser.Time.TimerEvent;
  private nextId = 0;
  private previousX = GAME_WIDTH / 2;
  private previousTexture?: (typeof ASTEROID_TEXTURES)[number];

  constructor(
    scene: Phaser.Scene,
    gameplay: GameplayMode,
    onImpact: (asteroidId: number) => void,
    onAvailabilityChanged: (available: boolean) => void,
  ) {
    this.scene = scene;
    this.gameplay = gameplay;
    this.onImpact = onImpact;
    this.onAvailabilityChanged = onAvailabilityChanged;

    if (gameplay === "survival") {
      this.indicator = scene.add.graphics().setScale(ASTEROID_SCALE).setDepth(4).setVisible(false);
      for (const x of [-1, 1]) {
        for (const y of [-1, 1]) {
          const points = [
            new Phaser.Math.Vector2(x * 70, y * 55),
            new Phaser.Math.Vector2(x * 70, y * 70),
            new Phaser.Math.Vector2(x * 55, y * 70),
          ];
          this.indicator.lineStyle(4, 0x368cff, 0.18).strokePoints(points);
          this.indicator.lineStyle(1.5, 0x8edcff, 0.85).strokePoints(points);
        }
      }
    }
  }

  get hasTarget() {
    return this.target !== undefined;
  }

  spawn(duration: number, launch = true, size = Phaser.Math.Between(150, 175)) {
    const limit = this.gameplay === "survival" ? MAX_SURVIVAL_ASTEROIDS : 1;
    if (this.active.size >= limit) {
      return;
    }

    const texture = Phaser.Math.RND.pick(
      ASTEROID_TEXTURES.filter((candidate) => candidate !== this.previousTexture),
    );
    this.previousTexture = texture;

    const displaySize = size * ASTEROID_SCALE;
    const sprite = this.scene.add.image(0, 0, texture).setDisplaySize(displaySize, displaySize);
    const body = this.scene.add.container(this.getSpawnX(), SPAWN_Y, [sprite]);
    const rotation = this.scene.tweens.add({
      targets: sprite,
      angle: 360,
      duration: 24000,
      repeat: -1,
      ease: "Linear",
    });
    const asteroid = { id: ++this.nextId, body, rotation, duration };
    this.active.set(asteroid.id, asteroid);
    if (launch) this.launch(asteroid);
  }

  launchPrepared() {
    for (const asteroid of this.active.values()) {
      if (!asteroid.movement) this.launch(asteroid);
    }
  }

  startSpawning(interval: number, duration: number) {
    this.stopSpawning();
    this.spawnTimer = this.scene.time.addEvent({
      delay: interval,
      loop: true,
      callback: () => this.spawn(duration),
    });
  }

  reserveTarget() {
    this.refreshTarget(false);
    const asteroid = this.target;
    if (!asteroid) return undefined;

    this.active.delete(asteroid.id);
    this.reserved.set(asteroid.id, asteroid);
    asteroid.movement?.remove();
    this.refreshTarget(false);
    return { id: asteroid.id, body: asteroid.body };
  }

  removeReserved(id: number) {
    const asteroid = this.reserved.get(id);
    if (!asteroid) return;

    this.reserved.delete(id);
    this.destroyAsteroid(asteroid);
  }

  suspendFlight() {
    this.stopSpawning();
    for (const asteroid of this.active.values()) {
      asteroid.movement?.pause();
      asteroid.rotation.pause();
    }
    this.indicator?.setVisible(false);
  }

  resumeFlight() {
    for (const asteroid of this.active.values()) {
      asteroid.movement?.resume();
      asteroid.rotation.resume();
    }
    this.refreshTarget(false);
  }

  updateIndicator() {
    if (this.target && this.indicator?.visible) {
      this.indicator.setPosition(this.target.body.x, this.target.body.y);
    }
  }

  destroy() {
    this.stopSpawning();
    this.target = undefined;
    for (const asteroid of this.active.values()) this.destroyAsteroid(asteroid);
    for (const asteroid of this.reserved.values()) this.destroyAsteroid(asteroid);
    this.active.clear();
    this.reserved.clear();
    this.indicator?.destroy();
  }

  private launch(asteroid: Asteroid) {
    asteroid.movement = this.scene.tweens.add({
      targets: asteroid.body,
      y: IMPACT_Y,
      duration: asteroid.duration,
      ease: "Linear",
      onComplete: () => {
        if (!this.active.delete(asteroid.id)) return;

        asteroid.rotation.remove();
        asteroid.body.destroy();
        this.refreshTarget(true);
        this.onImpact(asteroid.id);
      },
    });
    this.refreshTarget(true);
  }

  private refreshTarget(notify: boolean) {
    const hadTarget = this.hasTarget;
    const threats = [];
    for (const asteroid of this.active.values()) {
      if (!asteroid.movement) continue;
      const y = asteroid.body.y;
      threats.push({
        asteroid,
        id: asteroid.id,
        y,
        timeToImpact: (IMPACT_Y - y) / (IMPACT_Y - SPAWN_Y) * asteroid.duration,
      });
    }
    this.target = selectPriorityTarget(threats)?.asteroid;
    this.indicator?.setVisible(this.hasTarget);
    this.updateIndicator();
    if (notify && this.hasTarget !== hadTarget) this.onAvailabilityChanged(this.hasTarget);
  }

  private stopSpawning() {
    this.spawnTimer?.remove(false);
    this.spawnTimer = undefined;
  }

  private destroyAsteroid(asteroid: Asteroid) {
    asteroid.movement?.remove();
    asteroid.rotation.remove();
    asteroid.body.destroy();
  }

  private getSpawnX() {
    let x = Phaser.Math.Between(EDGE_PADDING, GAME_WIDTH - EDGE_PADDING);
    for (let attempts = 0; Math.abs(x - this.previousX) < 55 && attempts < 10; attempts += 1) {
      x = Phaser.Math.Between(EDGE_PADDING, GAME_WIDTH - EDGE_PADDING);
    }
    this.previousX = x;
    return x;
  }
}
