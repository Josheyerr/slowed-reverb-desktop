import { useAppStore } from '../../store/appStore'
import { formatTime } from '../library/LibraryPanel'
import { Icon } from '../ui/Icon'

type Props = {
  duration: number
  onPlayPause: () => void
  onRestart: () => void
  onSeek: (t: number) => void
}

export function PlayerBar({ duration, onPlayPause, onRestart, onSeek }: Props) {
  const ready = useAppStore((s) => {
    const t = s.tracks.find((x) => x.id === s.activeTrackId)
    return Boolean(t && !t.loading && !t.error && t.duration > 0)
  })
  const isPlaying = useAppStore((s) => s.isPlaying)
  const currentTime = useAppStore((s) => s.currentTime)
  const volume = useAppStore((s) => s.volume)
  const setVolume = useAppStore((s) => s.setVolume)
  const abBypass = useAppStore((s) => s.abBypass)
  const setAbBypass = useAppStore((s) => s.setAbBypass)
  const rate = useAppStore((s) => (s.abBypass ? 1 : s.settings.playbackRate))

  const t = Math.min(currentTime, duration || 0)
  const pct = duration > 0 ? (t / duration) * 100 : 0
  const volIcon = volume <= 0.001 ? 'mute' : volume < 0.5 ? 'volumeLow' : 'volume'

  return (
    <footer className="player">
      <div className="player__left">
        <button
          type="button"
          className={`ab ${abBypass ? 'is-on' : ''}`}
          onClick={() => setAbBypass(!abBypass)}
          aria-pressed={abBypass}
          title="Hold a quick comparison with the untouched song (B)"
        >
          <span className={!abBypass ? 'is-active' : ''}>Remix</span>
          <span className={abBypass ? 'is-active' : ''}>Original</span>
        </button>
      </div>

      <div className="player__center">
        <div className="player__buttons">
          <button
            type="button"
            className="icon-btn"
            onClick={onRestart}
            disabled={!ready}
            aria-label="Back to start"
            title="Back to start (Home)"
          >
            <Icon name="restart" size={17} />
          </button>
          <button
            type="button"
            className="play"
            onClick={onPlayPause}
            disabled={!ready}
            aria-label={isPlaying ? 'Pause' : 'Play'}
            title={isPlaying ? 'Pause (Space)' : 'Play (Space)'}
          >
            <Icon name={isPlaying ? 'pause' : 'play'} size={22} />
          </button>
        </div>
        <div className="player__timeline">
          <span className="time">{formatTime(t / rate)}</span>
          <input
            type="range"
            className="range range--seek"
            min={0}
            max={duration || 1}
            step={0.01}
            value={t}
            disabled={!ready}
            aria-label="Seek"
            style={{ '--pct': `${pct}%` } as React.CSSProperties}
            onChange={(e) => onSeek(Number(e.target.value))}
            onKeyDown={(e) => e.stopPropagation()}
          />
          <span className="time time--muted">{formatTime(duration / rate)}</span>
        </div>
      </div>

      <div className="player__right">
        <button
          type="button"
          className="icon-btn"
          onClick={() => setVolume(volume > 0.001 ? 0 : 0.9)}
          aria-label={volume > 0.001 ? 'Mute' : 'Unmute'}
          title="Preview volume (doesn't affect exports)"
        >
          <Icon name={volIcon} size={18} />
        </button>
        <input
          type="range"
          className="range range--volume"
          min={0}
          max={1}
          step={0.01}
          value={volume}
          aria-label="Preview volume"
          title={`${Math.round(volume * 100)}%`}
          style={{ '--pct': `${volume * 100}%` } as React.CSSProperties}
          onChange={(e) => setVolume(Number(e.target.value))}
          onKeyDown={(e) => e.stopPropagation()}
        />
      </div>
    </footer>
  )
}
