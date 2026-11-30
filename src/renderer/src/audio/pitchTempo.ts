import type { RemixSettings } from '@shared/dsp'

/**
 * Single source of truth for how speed + pitch settings map to SoundTouch
 * tempo / pitch, shared by live preview and offline export so they match.
 *
 * - Keep original pitch ON:  tempo = rate, pitch = semitone offset only.
 * - Keep original pitch OFF: tempo = rate, pitch follows speed (classic
 *   slowed sound) plus the semitone offset.
 */
export const pitchTempoFor = (
  settings: Pick<RemixSettings, 'playbackRate' | 'preservesPitch' | 'pitchSemitones'>,
  bypass = false
): { tempo: number; pitch: number } => {
  if (bypass) return { tempo: 1, pitch: 1 }
  const semis = Math.pow(2, settings.pitchSemitones / 12)
  return {
    tempo: settings.playbackRate,
    pitch: settings.preservesPitch ? semis : settings.playbackRate * semis
  }
}

export const needsTimeStretch = (
  settings: Pick<RemixSettings, 'preservesPitch' | 'pitchSemitones'>
): boolean =>
  settings.preservesPitch || Math.abs(settings.pitchSemitones) > 0.001
