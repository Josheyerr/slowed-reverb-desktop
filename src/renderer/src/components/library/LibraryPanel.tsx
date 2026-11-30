import { memo, useMemo, useState } from 'react'
import { useAppStore, type LibraryTrack } from '../../store/appStore'
import { Icon } from '../ui/Icon'

type Props = {
  onBrowse: () => void
  onImportUrl: (url: string) => Promise<void>
  hasDesktop: boolean
}

export function LibraryPanel({ onBrowse, onImportUrl, hasDesktop }: Props) {
  const tracks = useAppStore((s) => s.tracks)
  const activeTrackId = useAppStore((s) => s.activeTrackId)
  const setActiveTrack = useAppStore((s) => s.setActiveTrack)
  const removeTrack = useAppStore((s) => s.removeTrack)

  const [url, setUrl] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const submitUrl = async () => {
    const trimmed = url.trim()
    if (!trimmed || busy) return
    setError(null)
    setBusy(true)
    try {
      await onImportUrl(trimmed)
      setUrl('')
    } catch (err) {
      setError(cleanError(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <aside className="panel library" aria-label="Library">
      <div className="panel__head">
        <h2>
          Library
          {tracks.length ? <span className="count">{tracks.length}</span> : null}
        </h2>
        <button type="button" className="btn btn--soft btn--sm" onClick={onBrowse}>
          <Icon name="plus" size={15} />
          Add files
        </button>
      </div>

      {hasDesktop ? (
        <form
          className={`url-field ${error ? 'has-error' : ''}`}
          onSubmit={(e) => {
            e.preventDefault()
            void submitUrl()
          }}
        >
          <Icon name="link" size={15} />
          <input
            type="url"
            placeholder="Paste a YouTube or TikTok link"
            value={url}
            disabled={busy}
            onChange={(e) => {
              setUrl(e.target.value)
              if (error) setError(null)
            }}
            aria-label="YouTube or TikTok link"
          />
          <button type="submit" className="url-field__go" disabled={busy || !url.trim()}>
            {busy ? <span className="spinner" aria-label="Downloading" /> : 'Get'}
          </button>
        </form>
      ) : null}
      {error ? <p className="url-error" role="alert">{error}</p> : null}
      {busy ? <p className="url-status">Downloading audio… this can take a moment.</p> : null}

      {tracks.length === 0 ? (
        <button type="button" className="library__empty" onClick={onBrowse}>
          <span className="library__empty-icon">
            <Icon name="music" size={22} />
          </span>
          <strong>Drop songs anywhere</strong>
          <span>or click to browse — MP3, WAV, FLAC, M4A, video files and more</span>
        </button>
      ) : (
        <ul className="track-list">
          {tracks.map((track) => (
            <TrackRow
              key={track.id}
              track={track}
              active={track.id === activeTrackId}
              onSelect={setActiveTrack}
              onRemove={removeTrack}
            />
          ))}
        </ul>
      )}
    </aside>
  )
}

const TrackRow = memo(function TrackRow({
  track,
  active,
  onSelect,
  onRemove
}: {
  track: LibraryTrack
  active: boolean
  onSelect: (id: string) => void
  onRemove: (id: string) => void
}) {
  const thumb = useMemo(() => peaksToPath(track.peaks), [track.peaks])

  return (
    <li className={`track ${active ? 'is-active' : ''} ${track.error ? 'is-error' : ''}`}>
      <button
        type="button"
        className="track__main"
        onClick={() => onSelect(track.id)}
        aria-current={active}
        title={track.error ? track.error : track.name}
      >
        <span className="track__thumb" aria-hidden>
          {track.loading ? (
            <span className="spinner" />
          ) : thumb ? (
            <svg viewBox="0 0 48 24" preserveAspectRatio="none">
              <path d={thumb} />
            </svg>
          ) : (
            <Icon name="music" size={14} />
          )}
        </span>
        <span className="track__text">
          <span className="track__name">{stripExt(track.name)}</span>
          <span className="track__meta">
            {track.loading
              ? 'Decoding…'
              : track.error
                ? `Couldn't open — ${track.error}`
                : formatTime(track.duration)}
          </span>
        </span>
      </button>
      <button
        type="button"
        className="track__remove"
        onClick={() => onRemove(track.id)}
        aria-label={`Remove ${track.name}`}
        title="Remove"
      >
        <Icon name="close" size={14} />
      </button>
    </li>
  )
})

const peaksToPath = (peaks: Float32Array | null): string | null => {
  if (!peaks || !peaks.length) return null
  const bars = 24
  const per = peaks.length / bars
  let d = ''
  for (let i = 0; i < bars; i++) {
    let max = 0
    for (let j = Math.floor(i * per); j < Math.floor((i + 1) * per); j++) {
      if (peaks[j] > max) max = peaks[j]
    }
    const h = Math.max(1, Math.min(1, max) * 11)
    const x = i * 2 + 0.5
    d += `M${x} ${12 - h}V${12 + h}`
  }
  return d
}

const cleanError = (err: unknown): string => {
  const raw =
    err instanceof Error
      ? err.message
      : typeof err === 'object' && err && 'message' in err
        ? String((err as { message: unknown }).message)
        : 'Download failed'
  // Electron prefixes IPC errors with "Error invoking remote method '…': Error: "
  const msg = raw.replace(/^Error invoking remote method '[^']+':\s*(Error:\s*)?/i, '')
  return msg.split('\n')[0].slice(0, 160)
}

export const stripExt = (name: string): string => name.replace(/\.[a-z0-9]{1,5}$/i, '')

export function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00'
  const total = Math.floor(seconds)
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  const ss = s.toString().padStart(2, '0')
  return h > 0 ? `${h}:${m.toString().padStart(2, '0')}:${ss}` : `${m}:${ss}`
}

export const basename = (filePath: string): string => {
  const parts = filePath.replace(/\\/g, '/').split('/')
  return parts[parts.length - 1] || filePath
}
