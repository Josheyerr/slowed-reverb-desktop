import { useEffect, useRef, useState } from 'react'
import { useAppStore } from '../../store/appStore'
import { formatTime, stripExt } from '../library/LibraryPanel'
import { PresetsBar } from '../effects/PresetsBar'
import { Icon } from '../ui/Icon'

type Props = {
  analyser: AnalyserNode | null
  duration: number
  /** Live playhead in source seconds (read every frame, no re-render). */
  getTime: () => number
  onSeek: (time: number) => void
  onBrowse: () => void
}

export function WaveformPanel({ analyser, duration, getTime, onSeek, onBrowse }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const hoverRef = useRef<number | null>(null)
  const [hover, setHover] = useState<{ x: number; t: number } | null>(null)
  const scrubbing = useRef(false)

  const track = useAppStore((s) => s.tracks.find((t) => t.id === s.activeTrackId) ?? null)
  const rate = useAppStore((s) => (s.abBypass ? 1 : s.settings.playbackRate))
  const abBypass = useAppStore((s) => s.abBypass)
  const peaks = track?.peaks ?? null

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    let raf = 0
    const freq = new Uint8Array(analyser?.frequencyBinCount ?? 0)
    const styles = getComputedStyle(canvas)
    const cPlayed = styles.getPropertyValue('--wave-played').trim() || '#b69cff'
    const cPlayed2 = styles.getPropertyValue('--wave-played-2').trim() || '#ffb38a'
    const cIdle = styles.getPropertyValue('--wave-idle').trim() || 'rgba(255,255,255,.28)'

    let lastKey = ''

    const draw = () => {
      const dpr = window.devicePixelRatio || 1
      const rect = canvas.getBoundingClientRect()
      const w = Math.max(1, Math.floor(rect.width * dpr))
      const h = Math.max(1, Math.floor(rect.height * dpr))
      const playing = useAppStore.getState().isPlaying
      // Skip redraws while idle and nothing changed (saves CPU when paused).
      const key = `${w}x${h}|${getTime().toFixed(3)}|${hoverRef.current}`
      if (!playing && key === lastKey) {
        raf = requestAnimationFrame(draw)
        return
      }
      lastKey = key
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w
        canvas.height = h
      }
      ctx.clearRect(0, 0, w, h)
      const mid = h / 2

      if (!peaks || !peaks.length || duration <= 0) {
        ctx.fillStyle = cIdle
        ctx.fillRect(0, mid - dpr / 2, w, dpr)
        raf = requestAnimationFrame(draw)
        return
      }

      let energy = 0
      if (analyser && playing) {
        analyser.getByteFrequencyData(freq)
        let sum = 0
        for (let i = 0; i < 64 && i < freq.length; i++) sum += freq[i]
        energy = (sum / (64 * 255)) * 0.12
      }

      const t = getTime()
      const playX = (t / duration) * w
      const barStep = 3 * dpr
      const barW = 2 * dpr
      const bars = Math.floor(w / barStep)
      const grad = ctx.createLinearGradient(0, 0, w, 0)
      grad.addColorStop(0, cPlayed)
      grad.addColorStop(1, cPlayed2)

      for (let i = 0; i < bars; i++) {
        const start = Math.floor((i / bars) * peaks.length)
        const end = Math.max(start + 1, Math.floor(((i + 1) / bars) * peaks.length))
        let amp = 0
        for (let j = start; j < end; j++) if (peaks[j] > amp) amp = peaks[j]
        const x = i * barStep
        const played = x + barW / 2 <= playX
        const boost = played && x > playX - 40 * dpr ? energy : 0
        const bh = Math.max(dpr, Math.min(1, amp * (1 + boost)) * (mid - 4 * dpr))
        ctx.fillStyle = played ? grad : cIdle
        ctx.beginPath()
        ctx.roundRect(x, mid - bh, barW, bh * 2, barW / 2)
        ctx.fill()
      }

      // playhead
      ctx.fillStyle = '#fff'
      ctx.fillRect(Math.round(playX - dpr / 2), 0, Math.max(1, dpr), h)

      const hx = hoverRef.current
      if (hx !== null) {
        ctx.fillStyle = 'rgba(255,255,255,0.35)'
        ctx.fillRect(Math.round(hx * dpr), 0, Math.max(1, dpr), h)
      }

      raf = requestAnimationFrame(draw)
    }

    raf = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(raf)
  }, [analyser, peaks, duration, getTime])

  const timeAt = (clientX: number, el: HTMLElement) => {
    const rect = el.getBoundingClientRect()
    const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width))
    return { x: ratio * rect.width, t: ratio * duration }
  }

  const empty = !track
  const processed = duration > 0 ? duration / rate : 0

  return (
    <section className="panel stage" aria-label="Now editing">
      <header className="stage__head">
        {track ? (
          <>
            <div className="stage__title">
              <span className="eyebrow">{abBypass ? 'Original (A/B)' : 'Now editing'}</span>
              <h1 title={track.name}>{stripExt(track.name)}</h1>
            </div>
            {duration > 0 ? (
              <div className="stage__lengths" aria-label="Track length">
                <span>
                  <small>Original</small>
                  {formatTime(duration)}
                </span>
                <span className="arrow" aria-hidden>→</span>
                <span className="is-accent">
                  <small>Remix · {rate.toFixed(2)}×</small>
                  {formatTime(processed)}
                </span>
              </div>
            ) : null}
          </>
        ) : (
          <div className="stage__title">
            <span className="eyebrow">Get started</span>
            <h1>Add a song to remix</h1>
          </div>
        )}
      </header>

      <div className={`wave ${empty ? 'is-empty' : ''} ${track?.loading ? 'is-loading' : ''}`}>
        {empty ? (
          <button type="button" className="wave__empty" onClick={onBrowse}>
            <Icon name="plus" size={20} />
            <span>Drop an audio or video file here, or click to browse</span>
          </button>
        ) : null}
        {track?.loading ? <div className="wave__loading">Decoding audio…</div> : null}
        {track?.error ? <div className="wave__loading is-error">{track.error}</div> : null}
        <canvas
          ref={canvasRef}
          className="wave__canvas"
          onPointerDown={(e) => {
            if (!duration || e.button !== 0) return
            scrubbing.current = true
            e.currentTarget.setPointerCapture(e.pointerId)
            onSeek(timeAt(e.clientX, e.currentTarget).t)
          }}
          onPointerMove={(e) => {
            if (!duration) return
            const p = timeAt(e.clientX, e.currentTarget)
            hoverRef.current = p.x
            setHover(p)
            if (scrubbing.current) onSeek(p.t)
          }}
          onPointerUp={(e) => {
            scrubbing.current = false
            e.currentTarget.releasePointerCapture(e.pointerId)
          }}
          onPointerLeave={() => {
            hoverRef.current = null
            setHover(null)
          }}
        />
        {hover && duration > 0 ? (
          <div className="wave__tip" style={{ left: hover.x }}>
            {formatTime(hover.t / rate)}
          </div>
        ) : null}
      </div>

      <PresetsBar />
    </section>
  )
}
