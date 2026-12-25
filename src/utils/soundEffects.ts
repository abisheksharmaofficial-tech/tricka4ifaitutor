let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  try {
    if (!sharedAudioCtx) {
      sharedAudioCtx = new AudioCtx();
    }
    if (sharedAudioCtx.state === 'suspended') {
      void sharedAudioCtx.resume().catch(() => {});
    }
    return sharedAudioCtx;
  } catch {
    return null;
  }
}

/**
 * Plays a subtle, gentle chime for correct or incorrect chat checkpoint answers.
 */
export function playCheckpointFeedbackSound(isCorrect: boolean): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;
    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(1, now);
    masterGain.connect(ctx.destination);

    if (isCorrect) {
      // Soft two-note ascending chime (E5 -> A5)
      const notes = [
        { freq: 659.25, start: 0, duration: 0.14, peak: 0.085 },
        { freq: 880.0, start: 0.085, duration: 0.22, peak: 0.09 },
      ];
      for (const note of notes) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(note.freq, now + note.start);
        gain.gain.setValueAtTime(0.0001, now + note.start);
        gain.gain.exponentialRampToValueAtTime(note.peak, now + note.start + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + note.start + note.duration);
        osc.connect(gain);
        gain.connect(masterGain);
        osc.start(now + note.start);
        osc.stop(now + note.start + note.duration + 0.02);
      }
    } else {
      // Gentle muted descending tone (D4 -> A3)
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(900, now);
      filter.connect(masterGain);

      const notes = [
        { freq: 293.66, start: 0, duration: 0.13, peak: 0.08 },
        { freq: 220.0, start: 0.1, duration: 0.2, peak: 0.07 },
      ];
      for (const note of notes) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(note.freq, now + note.start);
        gain.gain.setValueAtTime(0.0001, now + note.start);
        gain.gain.exponentialRampToValueAtTime(note.peak, now + note.start + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + note.start + note.duration);
        osc.connect(gain);
        gain.connect(filter);
        osc.start(now + note.start);
        osc.stop(now + note.start + note.duration + 0.02);
      }
    }
  } catch {
    // Ignore audio context errors on restricted browsers
  }
}
