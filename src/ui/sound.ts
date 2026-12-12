import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import { useSettings } from '@/state/settings';

/** Soft UI sounds, the same tones as the web app. Gated on the `sounds`
 *  setting, quiet when the phone is on silent, and never throws. */
const SOURCES = {
  tap: require('../../assets/sounds/tap.wav') as number,
  pop: require('../../assets/sounds/pop.wav') as number,
  success: require('../../assets/sounds/success.wav') as number,
};
type Name = keyof typeof SOURCES;

const players: Partial<Record<Name, AudioPlayer>> = {};
let moded = false;

function play(name: Name): void {
  if (!useSettings.getState().sounds) return;
  try {
    if (!moded) {
      moded = true;
      // Respect the silent switch and mix with whatever else is playing.
      void setAudioModeAsync({ playsInSilentMode: false, interruptionMode: 'mixWithOthers' }).catch(() => undefined);
    }
    let p = players[name];
    if (!p) {
      p = createAudioPlayer(SOURCES[name]);
      p.volume = 0.6;
      players[name] = p;
    }
    void p.seekTo(0).then(() => p.play()).catch(() => undefined);
  } catch {
    // Sound is decoration; never let it break a save.
  }
}

export const sfx = {
  /** Very soft confirmation for a saved item. */
  tap: () => play('tap'),
  /** Warm rising chord for a settlement or all square. */
  success: () => play('success'),
  /** Gentle blip when a menu opens. */
  pop: () => play('pop'),
};
