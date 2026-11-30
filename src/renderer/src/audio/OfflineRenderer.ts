import {
  applyRemixSettings,
  buildEffectGraph,
  type RemixSettings
} from '@shared/dsp'
import { SimpleFilter, SoundTouch } from 'soundtouchjs'
import { encodeWav } from './encodeWav'
import { needsTimeStretch, pitchTempoFor } from './pitchTempo'

export type RenderProgress = {
  phase: 'stretching' | 'processing' | 'encoding' | 'done'
  progress: number
}

/**
 * Offline render that matches live preview: the same SoundTouch tempo/pitch
 * mapping, then the same effect graph. Returns 16-bit WAV bytes; MP3 encoding
 * happens in the main process with ffmpeg.
 */
export const renderToWav = async (
  sourceBuffer: AudioBuffer,
  settings: RemixSettings,
  onProgress?: (p: RenderProgress) => void
): Promise<ArrayBuffer> => {
  let input = sourceBuffer
  let playbackRate = settings.playbackRate

  if (needsTimeStretch(settings)) {
    input = await timeStretch(sourceBuffer, settings, (p) =>
      onProgress?.({ phase: 'stretching', progress: p * 0.5 })
    )
    playbackRate = 1
  }

  onProgress?.({ phase: 'processing', progress: 0.55 })
  const processed = await applyEffects(input, settings, playbackRate)

  onProgress?.({ phase: 'encoding', progress: 0.85 })
  // Let the progress bar paint before the (synchronous) encode.
  await nextFrame()
  const wav = encodeWav(processed)
  onProgress?.({ phase: 'done', progress: 1 })
  return wav
}

const nextFrame = (): Promise<void> =>
  new Promise((r) => setTimeout(r, 0))

const applyEffects = async (
  input: AudioBuffer,
  settings: RemixSettings,
  playbackRate: number
): Promise<AudioBuffer> => {
  const seconds = input.duration / playbackRate + settings.decaySeconds
  const sampleRate = input.sampleRate
  const offline = new OfflineAudioContext(
    Math.max(2, input.numberOfChannels),
    Math.ceil(seconds * sampleRate),
    sampleRate
  )

  const graph = await buildEffectGraph(offline, settings)
  applyRemixSettings(graph, settings, false)

  const source = offline.createBufferSource()
  source.buffer = input
  source.playbackRate.value = playbackRate
  source.connect(graph.input)
  graph.output.connect(offline.destination)
  source.start(0)

  const rendered = await offline.startRendering()
  graph.dispose()
  return trimTrailingSilence(rendered)
}

/** Drop the silent end of the reverb tail (keeps a short fade margin). */
const trimTrailingSilence = (buffer: AudioBuffer): AudioBuffer => {
  const threshold = 1e-4
  let last = 0
  for (let c = 0; c < buffer.numberOfChannels; c++) {
    const data = buffer.getChannelData(c)
    for (let i = data.length - 1; i > last; i--) {
      if (Math.abs(data[i]) > threshold) {
        last = i
        break
      }
    }
  }
  const keep = Math.min(buffer.length, last + Math.round(buffer.sampleRate * 0.25))
  if (keep >= buffer.length - 1) return buffer
  const out = new AudioBuffer({
    length: Math.max(1, keep),
    numberOfChannels: buffer.numberOfChannels,
    sampleRate: buffer.sampleRate
  })
  for (let c = 0; c < buffer.numberOfChannels; c++) {
    out.copyToChannel(buffer.getChannelData(c).subarray(0, keep), c)
  }
  return out
}

/**
 * Independent tempo + pitch using SoundTouch (same algorithm as live preview).
 * Processes in chunks and yields so the UI stays responsive.
 */
const timeStretch = async (
  buffer: AudioBuffer,
  settings: RemixSettings,
  onProgress?: (p: number) => void
): Promise<AudioBuffer> => {
  const { tempo, pitch } = pitchTempoFor(settings)
  const st = new SoundTouch()
  st.tempo = tempo
  st.pitch = pitch

  const left = buffer.getChannelData(0)
  const right = buffer.numberOfChannels > 1 ? buffer.getChannelData(1) : left
  const inLength = buffer.length
  // SoundTouch holds back its last ~16k input frames; pad with silence so the
  // end of the song is not cut off, then trim to the exact expected length.
  const pad = 8192 * 4
  const source = {
    extract(target: Float32Array, numFrames: number, position: number): number {
      const available = inLength + pad - position
      const n = Math.max(0, Math.min(numFrames, available))
      for (let i = 0; i < n; i++) {
        const idx = position + i
        const inRange = idx < inLength
        target[i * 2] = inRange ? left[idx] : 0
        target[i * 2 + 1] = inRange ? right[idx] : 0
      }
      return n
    }
  }

  const filter = new SimpleFilter(source, st)
  const outLength = Math.ceil(inLength / tempo)
  const outL = new Float32Array(outLength)
  const outR = new Float32Array(outLength)
  const chunk = 16384
  const scratch = new Float32Array(chunk * 2)
  let written = 0
  let iterations = 0

  while (written < outLength) {
    const got = filter.extract(scratch, chunk)
    if (got === 0) break
    const n = Math.min(got, outLength - written)
    for (let i = 0; i < n; i++) {
      outL[written + i] = scratch[i * 2]
      outR[written + i] = scratch[i * 2 + 1]
    }
    written += n
    if (++iterations % 12 === 0) {
      onProgress?.(written / outLength)
      await nextFrame()
    }
  }

  const out = new AudioBuffer({
    length: outLength,
    numberOfChannels: 2,
    sampleRate: buffer.sampleRate
  })
  out.copyToChannel(outL, 0)
  out.copyToChannel(outR, 1)
  onProgress?.(1)
  return out
}
