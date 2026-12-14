import Phaser from "phaser";
import { GAME_HEIGHT, GAME_WIDTH } from "../config/gameConfig";
import { getAsteroidDuration } from "../config/difficulty";
import { MULTIPLE_CHOICE_INCORRECT_FEEDBACK_MS } from "../config/answerMethod";
import { getSurvivalTiming, HINT_RECHARGE_SECONDS } from "../config/gameplay";
import { ASTEROID_TEXTURES, AsteroidManager } from "../asteroids/AsteroidManager";
import { GameEvents, type GameEventMap, type RunConfig, type ShotRequest } from "../GameEvents";
import {
  playDamageSound,
  playExplosionSound,
  playLaserSound,
  playWaveCompleteSound,
} from "../audio/gameAudio";

const GAME_FONT = "Inter, system-ui, sans-serif";
const LASER_BEAM_TEXTURE = "player-laser-beam";
const LASER_FLASH_TEXTURE = "player-laser-flash";

export class GameScene extends Phaser.Scene {
  private ship?: Phaser.GameObjects.Container;
  private farStars?: Phaser.GameObjects.Container;
  private middleStars?: Phaser.GameObjects.Container;
  private nearStars?: Phaser.GameObjects.Container;
  private asteroids?: AsteroidManager;
  private hintRechargeTimer?: Phaser.Time.TimerEvent;
  private completedAnswerFeedback?: GameEventMap["answer-feedback-complete"];
  private permanentObjects = new Set<Phaser.GameObjects.GameObject>();
  private config: RunConfig;
  private currentWave = 1;
  private phase: "countdown" | "playing" | "resolving" | "ended" = "countdown";
  private pauseStartedAt: number | null = null;

  private readonly handlePauseChanged = (paused: boolean) => {
    if (paused && this.pauseStartedAt === null) {
      this.pauseStartedAt = Date.now();
      this.sys.pause();
    } else if (!paused && this.pauseStartedAt !== null) {
      const pausedDuration = Date.now() - this.pauseStartedAt;
      this.pauseStartedAt = null;

      // The tween manager measures wall time separately from the scene clock.
      this.tweens.startTime += pausedDuration;
      this.tweens.prevTime += pausedDuration;
      this.sys.resume();
    }
  };

  private createShipDamageEffect() {
    if (!this.ship) {
      return;
    }

    playDamageSound();

    const originalY = this.ship.y;

    const screenFlash = this.add
      .rectangle(
        GAME_WIDTH / 2,
        GAME_HEIGHT / 2,
        GAME_WIDTH,
        GAME_HEIGHT,
        0xff2448,
        0.18,
      )
      .setDepth(150);

    screenFlash.setBlendMode(Phaser.BlendModes.ADD);

    this.tweens.add({
      targets: screenFlash,
      alpha: 0,
      duration: 280,
      ease: "Quad.Out",

      onComplete: () => {
        screenFlash.destroy();
      },
    });

    this.tweens.add({
      targets: this.ship,

      alpha: 0.25,

      duration: 70,

      yoyo: true,
      repeat: 3,

      ease: "Linear",

      onComplete: () => {
        this.ship?.setAlpha(1);
      },
    });

    this.tweens.add({
      targets: this.ship,

      y: originalY + 8,

      duration: 80,

      yoyo: true,

      repeat: 1,

      ease: "Quad.Out",

      onComplete: () => {
        if (this.ship) {
          this.ship.y = originalY;
        }
      },
    });

    this.cameras.main.shake(240, 0.009);
  }

  private showWaveTransition(
    previousWave: number,
    nextWave: number,
    onComplete: () => void,
  ) {
    playWaveCompleteSound();

    const container = this.add.container(GAME_WIDTH / 2, GAME_HEIGHT / 2 - 20);

    container.setDepth(100);
    container.setAlpha(0);
    container.setScale(0.92);

    const panel = this.add.graphics();

    panel.fillStyle(0x050a1c, 0.9);

    panel.fillRoundedRect(-150, -80, 300, 160, 18);

    panel.lineStyle(1, 0x348cff, 0.45);

    panel.strokeRoundedRect(-150, -80, 300, 160, 18);

    const completeText = this.add
      .text(0, -46, `WAVE ${previousWave} COMPLETE`, {
        fontFamily: GAME_FONT,
        fontSize: "13px",
        fontStyle: "bold",
        color: "#73caff",
      })
      .setOrigin(0.5);

    const waveText = this.add
      .text(0, -5, `WAVE ${nextWave}`, {
        fontFamily: GAME_FONT,
        fontSize: "32px",
        fontStyle: "bold",
        color: "#ffffff",
      })
      .setOrigin(0.5);

    const isFaster =
      this.getFlightDuration(nextWave) < this.getFlightDuration(previousWave);
    const speedText = this.add
      .text(0, 39, isFaster ? "SPEED INCREASED" : "MAX SPEED", {
        fontFamily: GAME_FONT,
        fontSize: "12px",
        fontStyle: "bold",
        color: "#55e5ff",
      })
      .setOrigin(0.5);

    container.add([panel, completeText, waveText, speedText]);

    this.tweens.add({
      targets: container,

      alpha: 1,
      scaleX: 1,
      scaleY: 1,

      duration: 220,
      ease: "Back.Out",

      yoyo: true,
      hold: 750,

      onComplete: () => {
        container.destroy();

        onComplete();
      },
    });
  }

  private getFlightDuration(wave = this.currentWave) {
    return this.config.gameplay === "classic"
      ? getAsteroidDuration(wave, this.config.difficulty)
      : getSurvivalTiming(wave, this.config.difficulty).flightDuration;
  }

  private startPlaying(initial = false) {
    const asteroids = this.asteroids;
    if (!asteroids || this.phase === "ended") return;

    if (this.config.gameplay === "classic") {
      if (initial) asteroids.launchPrepared();
      else asteroids.spawn(this.getFlightDuration());
    } else {
      const { spawnInterval, flightDuration } = getSurvivalTiming(
        this.currentWave,
        this.config.difficulty,
      );
      if (initial) asteroids.spawn(flightDuration);
      else asteroids.resumeFlight();
      asteroids.startSpawning(spawnInterval, flightDuration);
    }

    this.phase = "playing";
    GameEvents.emit("turn-ready", { runId: this.config.runId, hasTarget: asteroids.hasTarget });
  }

  private readonly handleImpact = (asteroidId: number) => {
    if (this.phase !== "playing" || !this.ship) return;

    this.createExplosion(this.ship.x, this.ship.y - 25, "ship");
    this.createShipDamageEffect();
    GameEvents.emit("asteroid-hit", { runId: this.config.runId, asteroidId });

    if (this.phase === "playing" && this.config.gameplay === "classic") {
      this.asteroids?.spawn(this.getFlightDuration());
    }
  };

  private readonly endRun = ({ runId }: { runId: number }) => {
    if (runId !== this.config.runId || this.phase === "ended") return;

    this.phase = "ended";
    this.asteroids?.destroy();
    this.asteroids = undefined;
    this.time.removeAllEvents();
    this.time.clearPendingEvents();
    this.hintRechargeTimer = undefined;
    this.completedAnswerFeedback = undefined;
    this.tweens.killAll();
    for (const object of [...this.children.getChildren()]) {
      if (!this.permanentObjects.has(object)) object.destroy();
    }
  };

  private readonly handleRestart = (config: RunConfig) => {
    this.endRun(this.config);
    this.scene.restart(config);
  };

  private readonly handleAnswerFeedback = (question: GameEventMap["answer-feedback-start"]) => {
    if (question.runId !== this.config.runId || this.phase !== "playing") return;

    this.time.delayedCall(MULTIPLE_CHOICE_INCORRECT_FEEDBACK_MS, () => {
      if (question.runId === this.config.runId && this.phase === "playing") this.completedAnswerFeedback = question;
    });
  };

  private readonly handleHintUsed = ({ runId }: GameEventMap["hint-used"]) => {
    if (runId !== this.config.runId || this.phase !== "playing" || this.hintRechargeTimer) return;

    let secondsRemaining: number = HINT_RECHARGE_SECONDS;
    this.hintRechargeTimer = this.time.addEvent({
      delay: 1000,
      repeat: HINT_RECHARGE_SECONDS - 1,
      callback: () => {
        secondsRemaining -= 1;
        if (secondsRemaining === 0) this.hintRechargeTimer = undefined;
        GameEvents.emit("hint-recharge", { runId, secondsRemaining });
      },
    });
  };

  private showStartCountdown(onComplete: () => void) {
    const container = this.add.container(GAME_WIDTH / 2, GAME_HEIGHT / 2);

    container.setDepth(100);

    const background = this.add.rectangle(
      0,
      0,
      GAME_WIDTH,
      GAME_HEIGHT,
      0x020617,
      0.42,
    );

    const text = this.add
      .text(0, 0, "3", {
        fontFamily: GAME_FONT,
        fontSize: "72px",
        fontStyle: "bold",
        color: "#ffffff",
        stroke: "#168cff",
        strokeThickness: 4,
      })
      .setOrigin(0.5);

    container.add([background, text]);

    const values = ["3", "2", "1", "GO!"];

    let currentIndex = 0;

    const showNextValue = () => {
      const value = values[currentIndex];

      text.setText(value);

      text.setAlpha(0);
      text.setScale(0.6);

      text.setStyle({
        color: value === "GO!" ? "#55e5ff" : "#ffffff",
      });

      this.tweens.add({
        targets: text,

        alpha: 1,
        scaleX: 1.12,
        scaleY: 1.12,

        duration: 180,

        ease: "Back.Out",

        yoyo: true,
        hold: 280,

        onComplete: () => {
          currentIndex += 1;

          if (currentIndex >= values.length) {
            container.destroy();

            onComplete();

            return;
          }

          showNextValue();
        },
      });
    };

    showNextValue();
  }

  private createStarLayer({
    count,
    minRadius,
    maxRadius,
    alphaMin,
    alphaMax,
    colors,
  }: {
    count: number;
    minRadius: number;
    maxRadius: number;
    alphaMin: number;
    alphaMax: number;
    colors: number[];
  }) {
    const container = this.add.container();

    for (let index = 0; index < count; index += 1) {
      const star = this.add.circle(
        Phaser.Math.Between(8, GAME_WIDTH - 8),
        Phaser.Math.Between(0, GAME_HEIGHT),
        Phaser.Math.FloatBetween(minRadius, maxRadius),
        Phaser.Math.RND.pick(colors),
        Phaser.Math.FloatBetween(alphaMin, alphaMax),
      );

      container.add(star);
    }

    return container;
  }

  private startStarParallax() {
    if (!this.farStars || !this.middleStars || !this.nearStars) {
      return;
    }

    this.tweens.add({
      targets: this.farStars,
      y: 18,
      duration: 18000,
      yoyo: true,
      repeat: -1,
      ease: "Sine.InOut",
    });

    this.tweens.add({
      targets: this.middleStars,
      y: 32,
      duration: 13000,
      yoyo: true,
      repeat: -1,
      ease: "Sine.InOut",
    });

    this.tweens.add({
      targets: this.nearStars,
      y: 48,
      duration: 9000,
      yoyo: true,
      repeat: -1,
      ease: "Sine.InOut",
    });
  }

  private createStars() {
    this.farStars = this.createStarLayer({
      count: 55,
      minRadius: 0.35,
      maxRadius: 0.75,
      alphaMin: 0.15,
      alphaMax: 0.4,
      colors: [0xffffff, 0x7487b8],
    });

    this.middleStars = this.createStarLayer({
      count: 35,
      minRadius: 0.6,
      maxRadius: 1.1,
      alphaMin: 0.3,
      alphaMax: 0.7,
      colors: [0xffffff, 0x70b8ff, 0x866cff],
    });

    this.nearStars = this.createStarLayer({
      count: 16,
      minRadius: 1,
      maxRadius: 1.7,
      alphaMin: 0.6,
      alphaMax: 1,
      colors: [0xffffff, 0x8edcff, 0xa484ff],
    });

    this.startStarParallax();
  }

  private createSpaceBackground() {
    const background = this.add.image(
      GAME_WIDTH / 2,
      GAME_HEIGHT / 2,
      "space-background",
    );

    background.setDisplaySize(GAME_WIDTH, GAME_HEIGHT);

    background.setDepth(-10);
  }

  constructor(config: RunConfig) {
    super("GameScene");
    this.config = config;
  }

  preload() {
    this.load.image("player-ship", "/assets/game/ships/player-ship-v2.png");

    for (const texture of ASTEROID_TEXTURES) {
      this.load.image(texture, `/assets/game/asteroids/${texture}.png`);
    }

    this.load.image(
      "space-background",
      "/assets/game/backgrounds/space-background.png",
    );
  }

  create(config: Partial<RunConfig> = {}) {
    this.config = { ...this.config, ...config };
    this.phase = "countdown";
    this.pauseStartedAt = null;
    this.currentWave = 1;

    this.createSpaceBackground();
    this.createStars();
    this.createShip();
    this.createLaserTextures();
    this.permanentObjects = new Set(this.children.getChildren());
    this.asteroids = new AsteroidManager(
      this,
      this.config.gameplay,
      this.handleImpact,
      (hasTarget) => {
        if (this.phase === "playing") {
          GameEvents.emit("target-availability", { runId: this.config.runId, hasTarget });
        }
      },
    );
    if (this.config.gameplay === "classic") {
      this.asteroids.spawn(this.getFlightDuration(), false, config.runId === undefined ? 165 : undefined);
    }
    this.showStartCountdown(() => this.startPlaying(true));

    const removeShotHandler = GameEvents.registerShotHandler(this.acceptShot);
    GameEvents.on("hint-used", this.handleHintUsed);
    GameEvents.on("answer-feedback-start", this.handleAnswerFeedback);
    GameEvents.on("end-run", this.endRun);
    GameEvents.on("restart-game", this.handleRestart);
    GameEvents.on("pause-changed", this.handlePauseChanged);

    this.events.once(Phaser.Scenes.Events.CREATE, () => {
      this.handlePauseChanged(GameEvents.isPaused);
      GameEvents.emit("scene-ready", { runId: this.config.runId });
    });

    const cleanup = () => {
      removeShotHandler();
      GameEvents.off("hint-used", this.handleHintUsed);
      GameEvents.off("answer-feedback-start", this.handleAnswerFeedback);
      GameEvents.off("end-run", this.endRun);
      GameEvents.off("restart-game", this.handleRestart);
      GameEvents.off("pause-changed", this.handlePauseChanged);
      this.asteroids?.destroy();
      this.asteroids = undefined;
      this.hintRechargeTimer = undefined;
      this.completedAnswerFeedback = undefined;
      this.permanentObjects.clear();
      this.events.off(Phaser.Scenes.Events.SHUTDOWN, cleanup);
      this.events.off(Phaser.Scenes.Events.DESTROY, cleanup);
    };

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, cleanup);
    this.events.once(Phaser.Scenes.Events.DESTROY, cleanup);
  }

  update() {
    this.asteroids?.updateIndicator();

    // The clock and flight tweens update before Scene.update. Resolve a same-frame impact first.
    if (this.completedAnswerFeedback) {
      const question = this.completedAnswerFeedback;
      this.completedAnswerFeedback = undefined;
      GameEvents.emit("answer-feedback-complete", question);
    }
  }

  private createShip() {
    const ship = this.add.container(GAME_WIDTH / 2, GAME_HEIGHT - 76);

    const outerGlow = this.add.ellipse(0, 30, 112, 30, 0x2a8cff, 0.1);

    const innerGlow = this.add.ellipse(0, 28, 72, 20, 0x48c7ff, 0.18);

    const shipSprite = this.add.image(0, 0, "player-ship");

    shipSprite.setScale(112 / shipSprite.width);

    ship.add([outerGlow, innerGlow, shipSprite]);

    this.tweens.add({
      targets: ship,
      y: ship.y - 3,
      duration: 1100,
      yoyo: true,
      repeat: -1,
      ease: "Sine.InOut",
    });

    this.ship = ship;
  }

  private createLaserTextures() {
    if (!this.textures.exists(LASER_BEAM_TEXTURE)) {
      const beam = this.textures.createCanvas(LASER_BEAM_TEXTURE, 64, 32);
      if (beam) {
        const context = beam.getContext();
        const glow = context.createLinearGradient(0, 0, 0, beam.height);
        const glowStops = [
          [0, "rgba(24, 88, 255, 0)"],
          [0.19, "rgba(19, 103, 255, 0.11)"],
          [0.32, "rgba(32, 157, 255, 0.38)"],
          [0.41, "rgba(72, 201, 255, 0.68)"],
          [0.46, "rgba(149, 233, 255, 0.92)"],
        ] as const;
        for (const [position, color] of glowStops) {
          glow.addColorStop(position, color);
          glow.addColorStop(1 - position, color);
        }
        glow.addColorStop(0.5, "#f5fdff");
        context.fillStyle = glow;
        context.fillRect(0, 0, beam.width, beam.height);

        const ends = context.createLinearGradient(0, 0, beam.width, 0);
        ends.addColorStop(0, "rgba(255, 255, 255, 0.15)");
        ends.addColorStop(0.05, "rgba(255, 255, 255, 0.82)");
        ends.addColorStop(0.93, "#ffffff");
        ends.addColorStop(1, "rgba(255, 255, 255, 0)");
        context.globalCompositeOperation = "destination-in";
        context.fillStyle = ends;
        context.fillRect(0, 0, beam.width, beam.height);
        context.globalCompositeOperation = "source-over";
        beam.refresh();
      }
    }

    if (!this.textures.exists(LASER_FLASH_TEXTURE)) {
      const flash = this.textures.createCanvas(LASER_FLASH_TEXTURE, 64, 64);
      if (flash) {
        const context = flash.getContext();
        const center = flash.width / 2;
        const glow = context.createRadialGradient(center, center, 0, center, center, center);
        glow.addColorStop(0, "#ffffff");
        glow.addColorStop(0.18, "rgba(206, 249, 255, 0.98)");
        glow.addColorStop(0.42, "rgba(53, 182, 255, 0.44)");
        glow.addColorStop(1, "rgba(34, 93, 255, 0)");
        context.fillStyle = glow;
        context.fillRect(0, 0, flash.width, flash.height);
        flash.refresh();
      }
    }
  }

  private createLaserEffect(startX: number, startY: number, targetX: number, targetY: number) {
    playLaserSound();

    const targetDistance = Phaser.Math.Distance.Between(startX, startY, targetX, targetY);
    const angle = Phaser.Math.Angle.Between(startX, startY, targetX, targetY);
    const length = Math.max(targetDistance / 2, targetDistance - 28);
    const impactX = startX + Math.cos(angle) * length;
    const impactY = startY + Math.sin(angle) * length;

    const beam = this.add
      .image(startX, startY, LASER_BEAM_TEXTURE)
      .setOrigin(0, 0.5)
      .setRotation(angle)
      .setDisplaySize(1, 28)
      .setDepth(1)
      .setBlendMode(Phaser.BlendModes.ADD);

    this.createLaserFlash(startX, startY, 24, 110);

    this.tweens.add({
      targets: beam,
      displayWidth: length,
      duration: 80,
      onComplete: () => {
        this.createLaserFlash(impactX, impactY, 34, 145);
        this.tweens.add({
          targets: beam,
          alpha: 0,
          displayHeight: 15,
          duration: 145,
          ease: "Quad.Out",
          onComplete: () => beam.destroy(),
        });
      },
    });
  }

  private createLaserFlash(x: number, y: number, size: number, duration: number) {
    const flash = this.add
      .image(x, y, LASER_FLASH_TEXTURE)
      .setDisplaySize(size, size)
      .setDepth(2)
      .setBlendMode(Phaser.BlendModes.ADD);

    this.tweens.add({
      targets: flash,
      alpha: 0,
      scale: flash.scale * 1.55,
      duration,
      ease: "Quad.Out",
      onComplete: () => flash.destroy(),
    });
  }

  private createScorePopup(
    x: number,
    y: number,
    earnedScore: number,
    comboMultiplier: number,
  ) {
    const isAsteroidOnLeft = x < GAME_WIDTH / 2;

    const popupX = Phaser.Math.Clamp(
      x + (isAsteroidOnLeft ? 85 : -85),
      55,
      GAME_WIDTH - 55,
    );

    const popupY = Phaser.Math.Clamp(y + 15, 90, GAME_HEIGHT - 170);

    const container = this.add.container(popupX, popupY);

    container.setDepth(200);
    container.setScale(0.7);
    container.setAlpha(0);

    const scoreText = this.add
      .text(0, 0, `+${earnedScore}`, {
        fontFamily: GAME_FONT,
        fontSize: "24px",
        fontStyle: "bold",
        color: "#ffffff",

        stroke: "#087dff",
        strokeThickness: 3,
      })
      .setOrigin(0.5);

    container.add(scoreText);

    if (comboMultiplier > 1) {
      const comboText = this.add
        .text(0, 28, `COMBO x${comboMultiplier}`, {
          fontFamily: GAME_FONT,
          fontSize: "13px",
          fontStyle: "bold",
          color: "#54e5ff",

          stroke: "#06152a",
          strokeThickness: 3,
        })
        .setOrigin(0.5);

      container.add(comboText);
    }

    this.tweens.add({
      targets: container,

      alpha: 1,
      scaleX: 1.08,
      scaleY: 1.08,

      duration: 170,
      ease: "Back.Out",

      onComplete: () => {
        this.tweens.add({
          targets: container,

          y: popupY - 35,
          alpha: 0,
          scaleX: 0.95,
          scaleY: 0.95,

          delay: 250,
          duration: 500,

          ease: "Quad.Out",

          onComplete: () => {
            container.destroy();
          },
        });
      },
    });
  }

  private readonly acceptShot = (request: ShotRequest) => {
    const asteroids = this.asteroids;
    if (!this.ship || !asteroids || this.phase !== "playing" || request.runId !== this.config.runId) {
      return null;
    }

    const target = asteroids.reserveTarget();
    if (!target) return null;

    const { nextWave, missionComplete, earnedScore, comboMultiplier, runId } = request;
    const previousWave = this.currentWave;
    const waveTransition = nextWave > previousWave;
    const classic = this.config.gameplay === "classic";
    if (classic || missionComplete || waveTransition) {
      this.phase = "resolving";
      asteroids.suspendFlight();
    }

    const { x, y } = target.body;
    this.createLaserEffect(this.ship.x, this.ship.y - 44, x, y);
    this.createScorePopup(x, y + 95, earnedScore, comboMultiplier);

    this.time.delayedCall(180, () => {
      if (this.phase === "ended" || runId !== this.config.runId) return;
      this.createExplosion(x, y, "asteroid");
      this.cameras.main.shake(90, 0.0025);
    });

    this.time.delayedCall(280, () => {
      if (this.phase === "ended" || runId !== this.config.runId) return;
      this.tweens.add({
        targets: target.body,
        scaleX: 1.25,
        scaleY: 1.25,
        alpha: 0,
        duration: 350,
        ease: "Power2",
        onComplete: () => {
          asteroids.removeReserved(target.id);
          if (this.phase === "ended" || runId !== this.config.runId) return;

          if (missionComplete) {
            this.endRun({ runId });
            playWaveCompleteSound();
            GameEvents.emit("mission-complete", { runId });
          } else if (waveTransition) {
            this.showWaveTransition(previousWave, nextWave, () => {
              this.currentWave = nextWave;
              this.startPlaying();
            });
          } else if (classic) {
            this.time.delayedCall(250, () => this.startPlaying());
          }
        },
      });
    });

    return { hasTarget: asteroids.hasTarget };
  };

  private createExplosion(x: number, y: number, source: "asteroid" | "ship") {
    playExplosionSound();

    const flash = this.add.graphics({ x, y })
      .setDepth(5)
      .setBlendMode(Phaser.BlendModes.ADD)
      .fillStyle(0xff672c, 0.18)
      .fillCircle(0, 0, 46)
      .fillStyle(0xffa343, 0.38)
      .fillCircle(0, 0, 27)
      .fillStyle(0xffedbf, 0.9)
      .fillCircle(0, 0, 11)
      .lineStyle(2, 0xffb65a, 0.48)
      .strokeCircle(0, 0, 38)
      .setScale(0.65);

    this.tweens.add({
      targets: flash,
      alpha: 0,
      scale: 1.5,
      duration: 230,
      ease: "Quad.Out",
      onComplete: () => flash.destroy(),
    });

    const particleCount = 14;
    for (let index = 0; index < particleCount; index += 1) {
      const isFragment = source === "asteroid" && index % 2 === 0;
      const particle = isFragment
        ? this.add
            .polygon(x, y, "0 4 3 0 9 1 12 6 8 11 2 9", 0x544758)
            .setStrokeStyle(1, 0xff9c55, 0.65)
        : this.add
            .ellipse(x, y, 11, 3, 0xffba5c)
            .setBlendMode(Phaser.BlendModes.ADD);
      const angle = (index + Math.random()) * ((Math.PI * 2) / particleCount);
      const distance = Phaser.Math.FloatBetween(48, 104);
      particle
        .setDepth(6)
        .setRotation(angle)
        .setScale(Phaser.Math.FloatBetween(0.7, 1.4));

      this.tweens.add({
        targets: particle,
        x: x + Math.cos(angle) * distance,
        y: y + Math.sin(angle) * distance,
        alpha: 0,
        scale: isFragment ? 0.35 : 0,
        rotation: isFragment ? angle + 2 : angle,
        duration: Phaser.Math.Between(280, 460),
        ease: "Power2",
        onComplete: () => {
          particle.destroy();
        },
      });
    }
  }
}
