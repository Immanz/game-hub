// Sounds are made by the browser, so there are no sound files to load.
import { WEAPONS, type GameEvent } from '@game-hub/shared/scrapfall';

let audio: AudioContext | null = null;

function context() {
  try {
    audio ??= new AudioContext();
    void audio.resume();
    return audio;
  } catch {
    return null;
  }
}

function tone(
  from: number,
  to: number,
  seconds: number,
  type: OscillatorType = 'square',
  volume = 0.1,
  delay = 0,
) {
  const ac = context();
  if (!ac) return;
  const wave = ac.createOscillator(),
    gain = ac.createGain(),
    start = ac.currentTime + delay;
  wave.type = type;
  wave.frequency.setValueAtTime(from, start);
  wave.frequency.exponentialRampToValueAtTime(to, start + seconds);
  gain.gain.setValueAtTime(volume, start);
  gain.gain.exponentialRampToValueAtTime(0.001, start + seconds);
  wave.connect(gain).connect(ac.destination);
  wave.start(start);
  wave.stop(start + seconds);
}

function noise(seconds: number, pitch: number, volume: number) {
  const ac = context();
  if (!ac) return;
  const buffer = ac.createBuffer(1, ac.sampleRate * seconds, ac.sampleRate),
    data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length) ** 2;
  const source = ac.createBufferSource(),
    filter = ac.createBiquadFilter(),
    gain = ac.createGain();
  source.buffer = buffer;
  filter.type = 'lowpass';
  filter.frequency.value = pitch;
  gain.gain.value = volume;
  source.connect(filter).connect(gain).connect(ac.destination);
  source.start();
}

export const click = () => tone(420, 640, 0.07, 'triangle', 0.12);

export function endSound(won: boolean) {
  (won ? [330, 440, 554, 660] : [300, 240, 180]).forEach((f, i) =>
    tone(f, f, 0.25, 'triangle', 0.13, i * 0.13),
  );
}

export function playEvent(e: GameEvent) {
  switch (e.type) {
    case 'act': {
      const kind = WEAPONS[e.w].kind;
      if (kind === 'jump') tone(200, 620, 0.2, 'triangle', 0.12);
      else if (kind === 'dome') tone(700, 900, 0.3, 'sine', 0.12);
      else noise(0.3, 1800, 0.25);
      break;
    }
    case 'blast':
      noise(0.5, 400 + 30000 / e.r, Math.min(0.7, e.r / 90));
      tone(120, 34, 0.4, 'sine', Math.min(0.45, e.r / 140));
      break;
    case 'blocked':
    case 'bounce':
      tone(900, 1200, 0.12, 'triangle', 0.12);
      break;
    case 'zap':
      tone(1400, 200, 0.18, 'sawtooth', 0.07);
      break;
    case 'beam':
      tone(1200, 90, 0.5, 'sawtooth', 0.1);
      break;
    case 'pulse':
      tone(90, 500, 0.3, 'sine', 0.3);
      break;
    case 'blink':
      tone(500, 1500, 0.2, 'sine', 0.12);
      break;
    case 'pop':
      noise(0.08, 3000, 0.2);
      break;
    case 'crate':
      tone(520, 1040, 0.2, 'triangle', 0.14);
      break;
    case 'sink':
    case 'lost':
      tone(300, 50, 0.6, 'sawtooth', 0.12);
      break;
  }
}
