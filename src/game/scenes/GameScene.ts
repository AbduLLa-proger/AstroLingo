import Phaser from "phaser";
import { GAME_HEIGHT, GAME_WIDTH } from "../config/gameConfig";
import { getAsteroidDuration, type Difficulty } from "../config/difficulty";
import { WORDS } from "../../data/words";
import { GameEvents, type GameEventMap } from "../GameEvents";
import {
  playDamageSound,
  playExplosionSound,
  playLaserSound,
  playWaveCompleteSound,
} from "../audio/gameAudio";

const ASTEROID_TEXTURES = [
  "asteroid-01",
  "asteroid-02",
  "asteroid-03",
  "asteroid-04",
] as const;

const ASTEROID_EDGE_PADDING = 105;

export class GameScene extends Phaser.Scene {
  private asteroid?: Phaser.GameObjects.Container;
  private ship?: Phaser.GameObjects.Container;
  private asteroidLabel?: Phaser.GameObjects.Text;
  private asteroidTween?: Phaser.Tweens.Tween;
  private asteroidLabelBackground?: Phaser.GameObjects.Graphics;

  private farStars?: Phaser.GameObjects.Container;
  private middleStars?: Phaser.GameObjects.Container;
  private nearStars?: Phaser.GameObjects.Container;

  private asteroidSprite?: Phaser.GameObjects.Image;

  private previousAsteroidTexture: (typeof ASTEROID_TEXTURES)[number] | null =
    null;

  private previousAsteroidX = GAME_WIDTH / 2;
  private currentWave = 1;
  private difficulty: Difficulty;
  private isStartCountdownActive = false;
  private pauseStartedAt: number | null = null;

  private readonly handleCorrectAnswerEvent = ({
    nextWord,
    wave,
    earnedScore,
    comboMultiplier,
  }: GameEventMap["correct-answer"]) => {
    this.handleCorrectAnswer(nextWord, wave, earnedScore, comboMultiplier);
  };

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

  private getRandomAsteroidTexture() {
    const availableTextures = ASTEROID_TEXTURES.filter(
      (texture) => texture !== this.previousAsteroidTexture,
    );

    const texture = Phaser.Math.RND.pick(availableTextures);

    this.previousAsteroidTexture = texture;

    return texture;
  }

  private getRandomAsteroidX() {
    const padding = ASTEROID_EDGE_PADDING;
    const minimumDifference = 55;

    let nextX = Phaser.Math.Between(padding, GAME_WIDTH - padding);

    let attempts = 0;

    while (
      Math.abs(nextX - this.previousAsteroidX) < minimumDifference &&
      attempts < 10
    ) {
      nextX = Phaser.Math.Between(padding, GAME_WIDTH - padding);

      attempts += 1;
    }

    this.previousAsteroidX = nextX;

    return nextX;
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
        fontFamily: "Arial",
        fontSize: "13px",
        fontStyle: "bold",
        color: "#73caff",
      })
      .setOrigin(0.5);

    const waveText = this.add
      .text(0, -5, `WAVE ${nextWave}`, {
        fontFamily: "Arial",
        fontSize: "32px",
        fontStyle: "bold",
        color: "#ffffff",
      })
      .setOrigin(0.5);

    const speedText = this.add
      .text(0, 39, "SPEED INCREASED", {
        fontFamily: "Arial",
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

  private startAsteroidMovement() {
    if (!this.asteroid || this.isStartCountdownActive) {
      return;
    }

    this.asteroidTween?.stop();

    this.asteroidTween = this.tweens.add({
      targets: this.asteroid,
      y: GAME_HEIGHT - 155,
      duration: getAsteroidDuration(this.currentWave, this.difficulty),
      ease: "Linear",

      onComplete: () => {
        if (!this.asteroid || !this.ship) {
          return;
        }

        this.asteroid.setAlpha(0);

        this.createExplosion(this.ship.x, this.ship.y - 25);

        this.createShipDamageEffect();

        GameEvents.emit("asteroid-hit", undefined);
      },
    });
  }

  private readonly handleGameOverEvent = () => {
    this.asteroidTween?.stop();
  };

  private readonly handleRestartGameEvent = (data: GameEventMap["restart-game"]) => {
    this.scene.restart(data);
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
        fontFamily: "Arial",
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

  private setRandomAsteroidSize() {
    if (!this.asteroidSprite) {
      return;
    }

    const size = Phaser.Math.Between(150, 175);

    this.asteroidSprite.setDisplaySize(size, size);
  }

  private resetAsteroid(word: string, wave: number) {
    if (!this.asteroid) {
      return;
    }

    this.asteroidTween?.stop();

    this.currentWave = wave;

    const nextAsteroidTexture = this.getRandomAsteroidTexture();

    this.asteroidSprite?.setTexture(nextAsteroidTexture);

    this.setRandomAsteroidSize();

    this.asteroid.setPosition(this.getRandomAsteroidX(), 145);

    this.asteroid.setScale(1);
    this.asteroid.setAlpha(1);

    this.setAsteroidWord(word);

    this.startAsteroidMovement();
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

  private readonly handleShowNextWordEvent = ({
    word,
    wave,
  }: GameEventMap["show-next-word"]) => {
    this.resetAsteroid(word, wave);
  };

  constructor(difficulty: Difficulty = "normal") {
    super("GameScene");
    this.difficulty = difficulty;
  }

  preload() {
    this.load.image("player-ship", "/assets/game/ships/player-ship-v2.png");

    this.load.image("asteroid-01", "/assets/game/asteroids/asteroid-01.png");

    this.load.image("asteroid-02", "/assets/game/asteroids/asteroid-02.png");

    this.load.image("asteroid-03", "/assets/game/asteroids/asteroid-03.png");

    this.load.image("asteroid-04", "/assets/game/asteroids/asteroid-04.png");

    this.load.image(
      "space-background",
      "/assets/game/backgrounds/space-background.png",
    );
  }

  create({
    word,
    wave = 1,
    difficulty = this.difficulty,
  }: Partial<GameEventMap["restart-game"]> = {}) {
    this.isStartCountdownActive = true;
    this.pauseStartedAt = null;
    this.asteroidTween = undefined;
    this.currentWave = wave;
    this.difficulty = difficulty;

    this.createSpaceBackground();
    this.createStars();
    this.createAsteroid(word);
    if (word !== undefined) {
      this.setRandomAsteroidSize();
    }
    this.createShip();
    this.showStartCountdown(() => {
      this.isStartCountdownActive = false;

      this.startAsteroidMovement();

      GameEvents.emit("countdown-complete", undefined);
    });

    GameEvents.on("game-over", this.handleGameOverEvent);
    GameEvents.on("restart-game", this.handleRestartGameEvent);
    GameEvents.on("correct-answer", this.handleCorrectAnswerEvent);
    GameEvents.on("show-next-word", this.handleShowNextWordEvent);
    GameEvents.on("pause-changed", this.handlePauseChanged);

    this.events.once(Phaser.Scenes.Events.CREATE, () => {
      this.handlePauseChanged(GameEvents.isPaused);
    });

    const cleanup = () => {
      GameEvents.off("correct-answer", this.handleCorrectAnswerEvent);
      GameEvents.off("show-next-word", this.handleShowNextWordEvent);
      GameEvents.off("game-over", this.handleGameOverEvent);
      GameEvents.off("restart-game", this.handleRestartGameEvent);
      GameEvents.off("pause-changed", this.handlePauseChanged);
      this.events.off(Phaser.Scenes.Events.SHUTDOWN, cleanup);
      this.events.off(Phaser.Scenes.Events.DESTROY, cleanup);
    };

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, cleanup);
    this.events.once(Phaser.Scenes.Events.DESTROY, cleanup);
  }

  private setAsteroidWord(word: string) {
    const label = this.asteroidLabel;
    const background = this.asteroidLabelBackground;
    if (!label || !background) {
      return;
    }

    const horizontalPadding = 12;
    const maxWidth = (ASTEROID_EDGE_PADDING - 8) * 2;

    label.setText(word);
    label.setScale(Math.min(1, (maxWidth - horizontalPadding * 2) / label.width));

    const width = Math.ceil(label.displayWidth) + horizontalPadding * 2;
    const height = Math.max(32, Math.ceil(label.displayHeight) + 8);
    const radius = 8;

    background
      .clear()
      .fillStyle(0x081122, 0.88)
      .fillRoundedRect(-width / 2, -height / 2, width, height, radius)
      .lineStyle(1, 0x9fd3f7, 0.56)
      .strokeRoundedRect(-width / 2, -height / 2, width, height, radius);
  }

  private createAsteroid(word = WORDS[0].source) {
    const asteroid = this.add.container(this.getRandomAsteroidX(), 145);

    const asteroidTexture = this.getRandomAsteroidTexture();

    const asteroidSprite = this.add.image(0, 0, asteroidTexture);

    asteroidSprite.setDisplaySize(165, 165);

    this.asteroidSprite = asteroidSprite;

    const label = this.add
      .text(0, 0, "", {
        fontFamily: "system-ui, sans-serif",
        fontSize: "23px",
        fontStyle: "bold",
        color: "#f4f8ff",
        resolution: 2,
      })
      .setOrigin(0.5);

    const labelBackground = this.add.graphics();

    asteroid.add([asteroidSprite, labelBackground, label]);

    this.tweens.add({
      targets: asteroidSprite,
      angle: 360,
      duration: 24000,
      repeat: -1,
      ease: "Linear",
    });

    this.asteroid = asteroid;
    this.asteroidLabel = label;
    this.asteroidLabelBackground = labelBackground;
    this.setAsteroidWord(word);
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

  private createLaserElectricSparks(
    startX: number,
    startY: number,
    endX: number,
    endY: number,
    angle: number,
  ) {
    const sparkCount = 8;

    for (let index = 0; index < sparkCount; index += 1) {
      const progress = Phaser.Math.FloatBetween(0.12, 0.9);

      const baseX = Phaser.Math.Interpolation.Linear([startX, endX], progress);

      const baseY = Phaser.Math.Interpolation.Linear([startY, endY], progress);

      const perpendicularAngle = angle + Math.PI / 2;
      const offset = Phaser.Math.FloatBetween(-7, 7);

      const sparkX = baseX + Math.cos(perpendicularAngle) * offset;

      const sparkY = baseY + Math.sin(perpendicularAngle) * offset;

      const spark = this.add.circle(
        sparkX,
        sparkY,
        Phaser.Math.FloatBetween(1.2, 2.4),
        Phaser.Math.RND.pick([0x3dbdff, 0x74ecff, 0xffffff]),
        Phaser.Math.FloatBetween(0.65, 0.95),
      );

      this.tweens.add({
        targets: spark,
        alpha: 0,
        scale: 0,
        duration: Phaser.Math.Between(80, 160),
        ease: "Quad.Out",
        onComplete: () => {
          spark.destroy();
        },
      });
    }
  }

  private createLaserEffect(
    startX: number,
    startY: number,
    endX: number,
    endY: number,
  ) {
    playLaserSound();

    const distance = Phaser.Math.Distance.Between(startX, startY, endX, endY);

    const angle = Phaser.Math.Angle.Between(startX, startY, endX, endY);

    const rotation = angle + Math.PI / 2;

    const outerGlow = this.add
      .rectangle(startX, startY, 42, distance, 0x0057ff, 0.14)
      .setOrigin(0.5, 1)
      .setRotation(rotation)
      .setBlendMode(Phaser.BlendModes.ADD);

    const blueGlow = this.add
      .rectangle(startX, startY, 28, distance, 0x007dff, 0.24)
      .setOrigin(0.5, 1)
      .setRotation(rotation)
      .setBlendMode(Phaser.BlendModes.ADD);

    const cyanGlow = this.add
      .rectangle(startX, startY, 16, distance, 0x00bfff, 0.5)
      .setOrigin(0.5, 1)
      .setRotation(rotation)
      .setBlendMode(Phaser.BlendModes.ADD);

    const beam = this.add
      .rectangle(startX, startY, 9, distance, 0x18dfff, 0.95)
      .setOrigin(0.5, 1)
      .setRotation(rotation)
      .setBlendMode(Phaser.BlendModes.ADD);

    const core = this.add
      .rectangle(startX, startY, 4, distance, 0xc8faff, 1)
      .setOrigin(0.5, 1)
      .setRotation(rotation)
      .setBlendMode(Phaser.BlendModes.ADD);

    const laserObjects = [outerGlow, blueGlow, cyanGlow, beam, core];

    this.createLaserElectricSparks(startX, startY, endX, endY, angle);

    this.createMuzzleFlash(startX, startY);
    this.createImpactFlash(endX, endY);

    this.time.delayedCall(300, () => {
      this.tweens.add({
        targets: laserObjects,
        alpha: 0,
        duration: 180,
        ease: "Quad.Out",

        onComplete: () => {
          laserObjects.forEach((object) => {
            object.destroy();
          });
        },
      });
    });
  }

  private createMuzzleFlash(x: number, y: number) {
    const outerFlash = this.add
      .circle(x, y, 24, 0x006dff, 0.3)
      .setBlendMode(Phaser.BlendModes.ADD);

    const middleFlash = this.add
      .circle(x, y, 14, 0x00bfff, 0.65)
      .setBlendMode(Phaser.BlendModes.ADD);

    const innerFlash = this.add
      .circle(x, y, 6, 0xd8fbff, 1)
      .setBlendMode(Phaser.BlendModes.ADD);

    this.tweens.add({
      targets: outerFlash,
      scale: 1.8,
      alpha: 0,
      duration: 300,
      onComplete: () => {
        outerFlash.destroy();
      },
    });

    this.tweens.add({
      targets: middleFlash,
      scale: 1.5,
      alpha: 0,
      duration: 220,
      onComplete: () => {
        middleFlash.destroy();
      },
    });

    this.tweens.add({
      targets: innerFlash,
      scale: 1.3,
      alpha: 0,
      duration: 180,
      onComplete: () => {
        innerFlash.destroy();
      },
    });
  }

  private createImpactFlash(x: number, y: number) {
    const outerFlash = this.add
      .circle(x, y, 30, 0x006dff, 0.3)
      .setBlendMode(Phaser.BlendModes.ADD);

    const middleFlash = this.add
      .circle(x, y, 17, 0x00c8ff, 0.7)
      .setBlendMode(Phaser.BlendModes.ADD);

    const innerFlash = this.add
      .circle(x, y, 7, 0xffffff, 1)
      .setBlendMode(Phaser.BlendModes.ADD);

    this.tweens.add({
      targets: [outerFlash, middleFlash, innerFlash],
      scale: 1.6,
      alpha: 0,
      duration: 320,
      ease: "Quad.Out",

      onComplete: () => {
        outerFlash.destroy();
        middleFlash.destroy();
        innerFlash.destroy();
      },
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
        fontFamily: "Arial",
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
          fontFamily: "Arial",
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

  private handleCorrectAnswer(
    nextWord: string | null,
    nextWave: number,
    earnedScore: number,
    comboMultiplier: number,
  ) {
    if (!this.ship || !this.asteroid) {
      return;
    }

    const previousWave = this.currentWave;

    const isWaveTransition = nextWave > previousWave;

    this.asteroidTween?.stop();

    const laserStartX = this.ship.x;

    const laserStartY = this.ship.y - 44;

    const laserEndX = this.asteroid.x;

    const laserEndY = this.asteroid.y + 58;

    this.createLaserEffect(laserStartX, laserStartY, laserEndX, laserEndY);

    this.createScorePopup(
      this.asteroid.x,
      this.asteroid.y + 95,
      earnedScore,
      comboMultiplier,
    );

    this.time.delayedCall(180, () => {
      if (!this.asteroid) {
        return;
      }

      this.createExplosion(this.asteroid.x, this.asteroid.y);

      this.cameras.main.shake(90, 0.0025);
    });

    this.time.delayedCall(280, () => {
      if (!this.asteroid) {
        return;
      }

      this.tweens.add({
        targets: this.asteroid,

        scaleX: 1.25,
        scaleY: 1.25,
        alpha: 0,

        duration: 350,
        ease: "Power2",

        onComplete: () => {
          if (nextWord === null) {
            playWaveCompleteSound();
            GameEvents.emit("shot-complete", { missionComplete: true });
            return;
          }

          if (isWaveTransition) {
            this.showWaveTransition(previousWave, nextWave, () => {
              this.resetAsteroid(nextWord, nextWave);

              GameEvents.emit("shot-complete", { missionComplete: false });
            });

            return;
          }

          this.time.delayedCall(250, () => {
            this.resetAsteroid(nextWord, nextWave);

            GameEvents.emit("shot-complete", { missionComplete: false });
          });
        },
      });
    });
  }

  private createExplosion(x: number, y: number) {
    playExplosionSound();

    for (let index = 0; index < 14; index += 1) {
      const particle = this.add.circle(
        x,
        y,
        Phaser.Math.Between(2, 5),
        Phaser.Math.RND.pick([0xffb347, 0xff7a35, 0xffe066]),
      );

      const angle = Phaser.Math.FloatBetween(0, Math.PI * 2);
      const distance = Phaser.Math.Between(30, 95);

      this.tweens.add({
        targets: particle,
        x: x + Math.cos(angle) * distance,
        y: y + Math.sin(angle) * distance,
        alpha: 0,
        scale: 0,
        duration: Phaser.Math.Between(300, 550),
        ease: "Power2",
        onComplete: () => {
          particle.destroy();
        },
      });
    }
  }
}
