let audioContext: AudioContext | null = null;

const getAudioContext = () => {
  if (!audioContext) {
    audioContext = new AudioContext();
  }

  return audioContext;
};

const runWithAudio = (callback: (context: AudioContext) => void) => {
  const context = getAudioContext();

  if (context.state === "suspended") {
    void context
      .resume()
      .then(() => {
        callback(context);
      })
      .catch(() => {
        // Browser may block audio until user interaction.
      });

    return;
  }

  callback(context);
};

const createGain = (
  context: AudioContext,
  volume: number,
  duration: number,
) => {
  const gain = context.createGain();

  const now = context.currentTime;

  gain.gain.setValueAtTime(volume, now);

  gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

  gain.connect(context.destination);

  return gain;
};

export const unlockGameAudio = async () => {
  const context = getAudioContext();

  if (context.state === "suspended") {
    await context.resume();
  }
};

export const playLaserSound = () => {
  runWithAudio((context) => {
    const now = context.currentTime;

    const oscillator = context.createOscillator();

    const gain = createGain(context, 0.12, 0.22);

    oscillator.type = "sawtooth";

    oscillator.frequency.setValueAtTime(1100, now);

    oscillator.frequency.exponentialRampToValueAtTime(240, now + 0.22);

    oscillator.connect(gain);

    oscillator.start(now);
    oscillator.stop(now + 0.22);
  });
};

export const playExplosionSound = () => {
  runWithAudio((context) => {
    const duration = 0.35;
    const now = context.currentTime;

    const sampleCount = Math.floor(context.sampleRate * duration);

    const buffer = context.createBuffer(1, sampleCount, context.sampleRate);

    const data = buffer.getChannelData(0);

    for (let index = 0; index < sampleCount; index += 1) {
      const progress = index / sampleCount;

      data[index] = (Math.random() * 2 - 1) * (1 - progress);
    }

    const source = context.createBufferSource();

    const gain = createGain(context, 0.18, duration);

    const filter = context.createBiquadFilter();

    filter.type = "lowpass";
    filter.frequency.value = 900;

    source.buffer = buffer;

    source.connect(filter).connect(gain);

    source.start(now);
  });
};

export const playDamageSound = () => {
  runWithAudio((context) => {
    const now = context.currentTime;

    const oscillator = context.createOscillator();

    const gain = createGain(context, 0.16, 0.3);

    oscillator.type = "square";

    oscillator.frequency.setValueAtTime(150, now);

    oscillator.frequency.exponentialRampToValueAtTime(60, now + 0.3);

    oscillator.connect(gain);

    oscillator.start(now);
    oscillator.stop(now + 0.3);
  });
};

export const playWrongAnswerSound = () => {
  runWithAudio((context) => {
    const now = context.currentTime;

    const frequencies = [220, 165];

    frequencies.forEach((frequency, index) => {
      const oscillator = context.createOscillator();

      const gain = context.createGain();

      const start = now + index * 0.11;

      oscillator.type = "sine";

      oscillator.frequency.setValueAtTime(frequency, start);

      gain.gain.setValueAtTime(0.1, start);

      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.1);

      oscillator.connect(gain);
      gain.connect(context.destination);

      oscillator.start(start);
      oscillator.stop(start + 0.1);
    });
  });
};

export const playWaveCompleteSound = () => {
  runWithAudio((context) => {
    const now = context.currentTime;

    const frequencies = [440, 554, 659];

    frequencies.forEach((frequency, index) => {
      const oscillator = context.createOscillator();

      const gain = context.createGain();

      const start = now + index * 0.12;

      oscillator.type = "sine";

      oscillator.frequency.setValueAtTime(frequency, start);

      gain.gain.setValueAtTime(0.09, start);

      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.25);

      oscillator.connect(gain);
      gain.connect(context.destination);

      oscillator.start(start);
      oscillator.stop(start + 0.25);
    });
  });
};
