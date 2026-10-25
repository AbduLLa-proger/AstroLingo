import Phaser from "phaser";
import { GAME_HEIGHT, GAME_WIDTH } from "../config/gameConfig";
import { WORDS } from "../../data/words";
import { GameEvents } from "../GameEvents";

export class GameScene extends Phaser.Scene {
  private asteroid?: Phaser.GameObjects.Container;
  private ship?: Phaser.GameObjects.Triangle;
  private asteroidLabel?: Phaser.GameObjects.Text;
  private asteroidTween?: Phaser.Tweens.Tween;

  private readonly handleCorrectAnswerEvent = ({
    nextWord,
  }: {
    nextWord: string;
  }) => {
    this.handleCorrectAnswer(nextWord);
  };

  private startAsteroidMovement() {
    if (!this.asteroid) {
      return;
    }

    this.asteroidTween?.stop();

    this.asteroidTween = this.tweens.add({
      targets: this.asteroid,
      y: GAME_HEIGHT - 155,
      duration: 8000,
      ease: "Linear",

      onComplete: () => {
        if (!this.asteroid || !this.ship) {
          return;
        }

        this.asteroid.setAlpha(0);

        this.createExplosion(this.ship.x, this.ship.y - 20);

        this.cameras.main.shake(180, 0.006);

        GameEvents.emit("asteroid-hit", undefined);
      },
    });
  }

  private readonly handleGameOverEvent = () => {
    this.asteroidTween?.stop();
  };

  private readonly handleRestartGameEvent = ({ word }: { word: string }) => {
    this.resetAsteroid(word);
  };

  private resetAsteroid(word: string) {
    if (!this.asteroid) {
      return;
    }

    this.asteroidTween?.stop();

    this.asteroidLabel?.setText(word);

    this.asteroid.setPosition(GAME_WIDTH / 2, 145);
    this.asteroid.setScale(1);
    this.asteroid.setAlpha(1);

    this.startAsteroidMovement();
  }

  private readonly handleShowNextWordEvent = ({ word }: { word: string }) => {
    this.resetAsteroid(word);
  };

  constructor() {
    super("GameScene");
  }

  create() {
    this.createStars();
    this.createAsteroid();
    this.createShip();

    GameEvents.clear("correct-answer");
    GameEvents.clear("show-next-word");

    GameEvents.clear("game-over");
    GameEvents.clear("restart-game");

    GameEvents.on("game-over", this.handleGameOverEvent);
    GameEvents.on("restart-game", this.handleRestartGameEvent);

    GameEvents.on("correct-answer", this.handleCorrectAnswerEvent);
    GameEvents.on("show-next-word", this.handleShowNextWordEvent);

    const cleanup = () => {
      GameEvents.off("correct-answer", this.handleCorrectAnswerEvent);
      GameEvents.off("show-next-word", this.handleShowNextWordEvent);
      GameEvents.off("game-over", this.handleGameOverEvent);
      GameEvents.off("restart-game", this.handleRestartGameEvent);
    };

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, cleanup);
    this.events.once(Phaser.Scenes.Events.DESTROY, cleanup);

    this.startAsteroidMovement();
  }

  private createStars() {
    const graphics = this.add.graphics();

    for (let index = 0; index < 80; index += 1) {
      const x = Phaser.Math.Between(12, GAME_WIDTH - 12);
      const y = Phaser.Math.Between(12, GAME_HEIGHT - 12);
      const radius = Phaser.Math.FloatBetween(0.6, 1.5);

      graphics.fillStyle(
        Phaser.Math.RND.pick([0xffffff, 0x7ba6ff, 0x9e7cff]),
        Phaser.Math.FloatBetween(0.45, 1),
      );

      graphics.fillCircle(x, y, radius);
    }
  }

  private createAsteroid() {
    const asteroid = this.add.container(GAME_WIDTH / 2, 145);

    const body = this.add.circle(0, 0, 68, 0x3a3842);
    body.setStrokeStyle(2, 0x7d7785);

    const craterOne = this.add.circle(-22, -20, 11, 0x65616b);
    const craterTwo = this.add.circle(24, 16, 14, 0x25242c);
    const craterThree = this.add.circle(-10, 26, 8, 0x2b2a32);

    const labelBackground = this.add
      .rectangle(0, 0, 108, 40, 0x090b14, 0.82)
      .setStrokeStyle(1, 0x2a3142);

    const label = this.add
      .text(0, 0, WORDS[0].source, {
        fontFamily: "Arial",
        fontSize: "22px",
        fontStyle: "bold",
        color: "#ffffff",
      })
      .setOrigin(0.5);

    asteroid.add([
      body,
      craterOne,
      craterTwo,
      craterThree,
      labelBackground,
      label,
    ]);

    this.asteroid = asteroid;
    this.asteroidLabel = label;
  }

  private createShip() {
    const outerGlow = this.add.circle(
      GAME_WIDTH / 2,
      GAME_HEIGHT - 48,
      48,
      0x3aa9ff,
      0.08,
    );

    outerGlow.setScale(1.7, 0.45);

    const glow = this.add.circle(
      GAME_WIDTH / 2,
      GAME_HEIGHT - 48,
      34,
      0x3aa9ff,
      0.22,
    );

    glow.setScale(1.5, 0.55);

    const ship = this.add.triangle(
      GAME_WIDTH / 2,
      GAME_HEIGHT - 76,
      0,
      70,
      34,
      0,
      68,
      70,
      0x74d4ff,
    );

    ship.setStrokeStyle(2, 0xc8f2ff);
    ship.setScale(0.8);

    this.ship = ship;
  }

  private handleCorrectAnswer(nextWord: string) {
    if (!this.ship || !this.asteroid) {
      return;
    }

    this.asteroidTween?.stop();

    const laserStartY = this.ship.y - 25;
    const laserEndY = this.asteroid.y + 55;
    const laserHeight = laserStartY - laserEndY;

    const laserGlow = this.add.rectangle(
      this.ship.x,
      laserStartY,
      10,
      laserHeight,
      0x48ff82,
      0.18,
    );

    laserGlow.setOrigin(0.5, 1);

    const laser = this.add.rectangle(
      this.ship.x,
      laserStartY,
      3,
      laserHeight,
      0x8affaa,
    );

    laser.setOrigin(0.5, 1);

    this.tweens.add({
      targets: [laser, laserGlow],
      alpha: 0,
      duration: 250,
      onComplete: () => {
        laser.destroy();
        laserGlow.destroy();
      },
    });

    this.createExplosion(this.asteroid.x, this.asteroid.y);

    this.tweens.add({
      targets: this.asteroid,
      scaleX: 1.25,
      scaleY: 1.25,
      alpha: 0,
      duration: 280,
      ease: "Power2",
      onComplete: () => {
        this.time.delayedCall(400, () => {
          this.resetAsteroid(nextWord);

          GameEvents.emit("shot-complete", undefined);
        });
      },
    });
  }

  private createExplosion(x: number, y: number) {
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
