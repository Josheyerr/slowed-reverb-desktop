import {
  applyRemixSettings,
  buildEffectGraph,
  updateConvolverImpulse,
  type EffectGraph,
  type RemixSettings
} from '@shared/dsp'
import { PitchShifter } from 'soundtouchjs'
import { pitchTempoFor } from './pitchTempo'

/**
 * Live preview engine.
 *
 * - Linked pitch (classic "slowed"): AudioBufferSourceNode.playbackRate.
 * - "Keep original pitch" or a semitone offset: SoundTouch (PitchShifter).
 *
 * Playback position is tracked as `offset` (source seconds) at context time
 * `startedAt`; whenever the speed changes mid-play the pair is re-based so the
 * playhead never jumps.
 */
export class AudioEngine {
  private ctx: AudioContext
  private graph: EffectGraph | null = null
  private graphPromise: Promise<void> | null = null
  private source: AudioBufferSourceNode | null = null
  private shifter: PitchShifter | null = null
  private settings: RemixSettings
  private bypass = false
  private buf: AudioBuffer | null = null
  private playing = false
  private startedAt = 0
  private offset = 0
  private rate = 1
  private appliedDecay: number
  private appliedPreDelay: number
  private irTimer: number | null = null
  private irGeneration = 0
  private onEndedCallback: (() => void) | null = null
  private analyser: AnalyserNode
  private volumeGain: GainNode
  private disposed = false

  constructor(settings: RemixSettings) {
    this.ctx = new AudioContext({ latencyHint: 'playback' })
    this.settings = settings
    this.appliedDecay = settings.decaySeconds
    this.appliedPreDelay = settings.preDelaySeconds
    this.analyser = this.ctx.createAnalyser()
    this.analyser.fftSize = 2048
    this.analyser.smoothingTimeConstant = 0.8
    this.volumeGain = this.ctx.createGain()
    this.analyser.connect(this.volumeGain)
    this.volumeGain.connect(this.ctx.destination)
  }

  get context(): AudioContext {
    return this.ctx
  }

  get analyserNode(): AnalyserNode {
    return this.analyser
  }

  get isPlaying(): boolean {
    return this.playing
  }

  get isDisposed(): boolean {
    return this.disposed
  }

  get duration(): number {
    return this.buf?.duration ?? 0
  }

  get buffer(): AudioBuffer | null {
    return this.buf
  }

  /** Position in source-track seconds. */
  get currentTime(): number {
    if (!this.playing) return this.offset
    const elapsed = (this.ctx.currentTime - this.startedAt) * this.rate
    return Math.min(this.offset + elapsed, this.duration)
  }

  onEnded(cb: (() => void) | null): void {
    this.onEndedCallback = cb
  }

  private targetRate(): number {
    return this.bypass ? 1 : this.settings.playbackRate
  }

  private needsSoundTouch(): boolean {
    if (this.bypass) return false
    return (
      this.settings.preservesPitch ||
      Math.abs(this.settings.pitchSemitones) > 0.001
    )
  }

  initGraph(): Promise<void> {
    if (this.graph) return Promise.resolve()
    if (!this.graphPromise) {
      this.graphPromise = buildEffectGraph(this.ctx, this.settings).then((graph) => {
        if (this.disposed) {
          graph.dispose()
          return
        }
        this.graph = graph
        graph.output.connect(this.analyser)
        applyRemixSettings(graph, this.settings, this.bypass)
        this.appliedDecay = this.settings.decaySeconds
        this.appliedPreDelay = this.settings.preDelaySeconds
      })
    }
    return this.graphPromise
  }

  setVolume(volume: number): void {
    const v = Math.min(1, Math.max(0, volume))
    this.volumeGain.gain.setTargetAtTime(v, this.ctx.currentTime, 0.015)
  }

  async loadBuffer(buffer: AudioBuffer): Promise<void> {
    this.stopNodes()
    this.playing = false
    this.buf = buffer
    this.offset = 0
    await this.initGraph()
  }

  unload(): void {
    this.stopNodes()
    this.playing = false
    this.buf = null
    this.offset = 0
  }

  /** Apply new settings and/or A/B bypass without interrupting playback when possible. */
  updateSettings(settings: RemixSettings, bypass = this.bypass): void {
    const wasST = this.needsSoundTouch()
    const time = this.currentTime
    this.settings = settings
    this.bypass = bypass

    if (this.graph) applyRemixSettings(this.graph, settings, bypass)
    this.scheduleImpulseUpdate()

    if (!this.playing || !this.buf) {
      this.rate = this.targetRate()
      return
    }

    // Switching between BufferSource ↔ SoundTouch needs a new source node.
    if (wasST !== this.needsSoundTouch()) {
      this.startNodes(time)
      return
    }

    // Same path: re-base the clock, then retune in place.
    this.offset = time
    this.startedAt = this.ctx.currentTime
    this.rate = this.targetRate()
    if (this.shifter) {
      this.applyShifterParams(this.shifter)
    } else if (this.source) {
      this.source.playbackRate.setValueAtTime(this.rate, this.ctx.currentTime)
    }
  }

  /** Regenerating the reverb IR is expensive — debounce and drop stale results. */
  private scheduleImpulseUpdate(): void {
    const { decaySeconds, preDelaySeconds } = this.settings
    if (
      decaySeconds === this.appliedDecay &&
      preDelaySeconds === this.appliedPreDelay
    ) {
      return
    }
    if (this.irTimer !== null) window.clearTimeout(this.irTimer)
    this.irTimer = window.setTimeout(() => {
      this.irTimer = null
      const graph = this.graph
      if (!graph || this.disposed) return
      const gen = ++this.irGeneration
      const d = this.settings.decaySeconds
      const p = this.settings.preDelaySeconds
      void updateConvolverImpulse(graph, this.ctx, d, p).then(() => {
        if (gen !== this.irGeneration) return
        this.appliedDecay = d
        this.appliedPreDelay = p
      })
    }, 160)
  }

  private applyShifterParams(shifter: PitchShifter): void {
    const { tempo, pitch } = pitchTempoFor(this.settings, this.bypass)
    shifter.tempo = tempo
    shifter.pitch = pitch
  }

  async play(fromOffset?: number): Promise<void> {
    if (!this.buf) return
    await this.initGraph()
    if (!this.graph || this.disposed) return
    if (this.ctx.state === 'suspended') await this.ctx.resume()

    let offset = fromOffset ?? this.offset
    if (this.duration > 0 && offset >= this.duration - 0.05) offset = 0
    this.startNodes(offset)
  }

  private startNodes(offset: number): void {
    const buffer = this.buf
    const graph = this.graph
    if (!buffer || !graph) return
    this.stopNodes()
    this.offset = Math.max(0, Math.min(offset, buffer.duration))
    this.rate = this.targetRate()

    const finish = (): void => {
      this.stopNodes()
      this.playing = false
      this.offset = this.duration
      this.onEndedCallback?.()
    }

    if (this.needsSoundTouch()) {
      const shifter = new PitchShifter(this.ctx, buffer, 4096, () => {
        if (this.shifter === shifter) finish()
      })
      this.applyShifterParams(shifter)
      if (this.offset > 0 && buffer.duration > 0) {
        // Setter takes a 0–1 fraction (the getter returns 0–100).
        shifter.percentagePlayed = this.offset / buffer.duration
      }
      shifter.on('play', (detail: { percentagePlayed: number }) => {
        if (this.shifter === shifter && detail.percentagePlayed >= 99.9) finish()
      })
      shifter.connect(graph.input)
      this.shifter = shifter
    } else {
      const source = this.ctx.createBufferSource()
      source.buffer = buffer
      source.playbackRate.value = this.rate
      source.connect(graph.input)
      source.onended = () => {
        if (this.source === source) finish()
      }
      source.start(0, this.offset)
      this.source = source
    }

    this.startedAt = this.ctx.currentTime
    this.playing = true
  }

  pause(): void {
    if (!this.playing) return
    const t = this.currentTime
    this.stopNodes()
    this.offset = t
    this.playing = false
  }

  async seek(time: number): Promise<void> {
    const clamped = Math.max(0, Math.min(time, this.duration))
    if (this.playing) {
      this.startNodes(clamped)
    } else {
      this.offset = clamped
    }
  }

  private stopNodes(): void {
    if (this.source) {
      const s = this.source
      this.source = null
      s.onended = null
      try {
        s.stop()
      } catch {
        // already stopped
      }
      s.disconnect()
    }
    if (this.shifter) {
      const sh = this.shifter
      this.shifter = null
      try {
        sh.off()
        sh.disconnect()
      } catch {
        // ignore
      }
    }
  }

  async dispose(): Promise<void> {
    if (this.disposed) return
    this.disposed = true
    if (this.irTimer !== null) window.clearTimeout(this.irTimer)
    this.unload()
    this.graph?.dispose()
    this.graph = null
    await this.ctx.close().catch(() => undefined)
  }
}
