import { useSettings } from '@/features/settings/store';

/**
 * The web app's three soft UI sounds, as short files made from the same notes
 * (sine tones with a soft attack and a low-pass). Off unless Sounds is on in
 * Settings, mixed under other audio, silent in silent mode, and never throws.
 */
type Name = 'tap' | 'success' | 'pop';
const SOURCES: Record<Name, number> = {
  /* eslint-disable @typescript-eslint/no-require-imports */
  tap: require('../../assets/sounds/tap.wav'),
  success: require('../../assets/sounds/success.wav'),
  pop: require('../../assets/sounds/pop.wav'),
  /* eslint-enable @typescript-eslint/no-require-imports */
};

type Player = { play(): void; seekTo(s: number): Promise<void>; volume: number };
const players: Partial<Record<Name, Player>> = {};
let audio: typeof import('expo-audio') | null = null;
let modeSet = false;

async function play(name: Name): Promise<void> {
  if (!useSettings.getState().sounds) return;
  try {
    audio ??= await import('expo-audio');
    if (!modeSet) {
      modeSet = true;
      await audio.setAudioModeAsync({ playsInSilentMode: false, interruptionMode: 'mixWithOthers', shouldPlayInBackground: false });
    }
    let p = players[name];
    if (!p) {
      p = audio.createAudioPlayer(SOURCES[name]) as unknown as Player;
      p.volume = 0.6;
      players[name] = p;
    }
    await p.seekTo(0);
    p.play();
  } catch {
    /* sound is a nicety; never break a save over it */
  }
}

export const sfx = {
  /** Very soft, short confirmation for a saved item. */
  tap: () => void play('tap'),
  /** Warm rising chord for a settlement or all square. */
  success: () => void play('success'),
  /** Gentle blip when the Add menu opens. */
  pop: () => void play('pop'),
};
