import {
  DEFAULT_SETTINGS,
  MAX_DECAY_SECONDS,
  MAX_LOW_BAND_DECIBELS,
  MAX_PITCH_SEMITONES,
  MAX_PLAYBACK_RATE,
  MAX_PRE_DELAY_SECONDS,
  MAX_REVERB_WET_MIX,
  MIN_DECAY_SECONDS,
  MIN_LOW_BAND_DECIBELS,
  MIN_PITCH_SEMITONES,
  MIN_PLAYBACK_RATE,
  MIN_PRE_DELAY_SECONDS,
  MIN_REVERB_WET_MIX
} from '@shared/dsp'
import { useAppStore } from '../../store/appStore'
import { Slider } from '../controls/Slider'
import { Segmented, Toggle } from '../controls/Toggle'
import { Icon } from '../ui/Icon'

const EQ_LABELS: Record<string, string> = {
  low: 'Low',
  lowmid: 'Low mid',
  highmid: 'High mid',
  high: 'High'
}

const fmtHz = (hz: number) => (hz >= 1000 ? `${(hz / 1000).toFixed(hz % 1000 ? 1 : 0)}k` : `${Math.round(hz)}`)

type Props = {
  onExport: () => void
  onBatch: () => void
  canExport: boolean
  canBatch: boolean
}

export function EffectsPanel({ onExport, onBatch, canExport, canBatch }: Props) {
  const settings = useAppStore((s) => s.settings)
  const setSettings = useAppStore((s) => s.setSettings)
  const exportFormat = useAppStore((s) => s.exportFormat)
  const setExportFormat = useAppStore((s) => s.setExportFormat)
  const exportProgress = useAppStore((s) => s.exportProgress)
  const busy = Boolean(exportProgress?.active)
  const d = DEFAULT_SETTINGS

  return (
    <aside className="panel effects" aria-label="Effects">
      <div className="panel__head">
        <h2>Effects</h2>
      </div>

      <div className="effects__scroll">
        <section className="fx-group">
          <h3>Speed &amp; pitch</h3>
          <Slider
            label="Speed"
            min={MIN_PLAYBACK_RATE}
            max={MAX_PLAYBACK_RATE}
            step={0.01}
            value={settings.playbackRate}
            defaultValue={1}
            origin={1}
            displayValue={`${settings.playbackRate.toFixed(2)}×`}
            onChange={(playbackRate) => setSettings({ playbackRate })}
          />
          <Toggle
            on={settings.preservesPitch}
            onChange={(preservesPitch) => setSettings({ preservesPitch })}
            label="Keep original pitch"
            hint={settings.preservesPitch ? 'Tempo changes, key stays' : 'Pitch follows speed (classic slowed)'}
          />
          <Slider
            label="Pitch shift"
            min={MIN_PITCH_SEMITONES}
            max={MAX_PITCH_SEMITONES}
            step={1}
            value={settings.pitchSemitones}
            defaultValue={0}
            origin={0}
            displayValue={`${settings.pitchSemitones > 0 ? '+' : ''}${settings.pitchSemitones} st`}
            onChange={(pitchSemitones) => setSettings({ pitchSemitones })}
          />
        </section>

        <section className="fx-group">
          <h3>Reverb</h3>
          <Slider
            label="Amount"
            min={MIN_REVERB_WET_MIX}
            max={MAX_REVERB_WET_MIX}
            step={0.01}
            value={settings.reverbWetMix}
            defaultValue={d.reverbWetMix}
            editScale={100}
            displayValue={`${Math.round(settings.reverbWetMix * 100)}%`}
            onChange={(reverbWetMix) => setSettings({ reverbWetMix })}
          />
          <Slider
            label="Room size"
            min={MIN_DECAY_SECONDS}
            max={MAX_DECAY_SECONDS}
            step={0.1}
            value={settings.decaySeconds}
            defaultValue={d.decaySeconds}
            displayValue={`${settings.decaySeconds.toFixed(1)} s`}
            onChange={(decaySeconds) => setSettings({ decaySeconds })}
          />
          <Slider
            label="Pre-delay"
            min={MIN_PRE_DELAY_SECONDS}
            max={MAX_PRE_DELAY_SECONDS}
            step={0.005}
            value={settings.preDelaySeconds}
            defaultValue={d.preDelaySeconds}
            editScale={1000}
            displayValue={`${Math.round(settings.preDelaySeconds * 1000)} ms`}
            onChange={(preDelaySeconds) => setSettings({ preDelaySeconds })}
          />
        </section>

        <section className="fx-group">
          <h3>Tone</h3>
          <Slider
            label="Bass boost"
            min={MIN_LOW_BAND_DECIBELS}
            max={MAX_LOW_BAND_DECIBELS}
            step={0.5}
            value={settings.lowBandDecibels}
            defaultValue={0}
            displayValue={`+${settings.lowBandDecibels.toFixed(1)} dB`}
            onChange={(lowBandDecibels) => setSettings({ lowBandDecibels })}
          />
          <div className="eq">
            {settings.eqBands.map((band, index) => (
              <Slider
                key={band.id}
                label={`${EQ_LABELS[band.id] ?? band.id} · ${fmtHz(band.frequency)} Hz`}
                min={-12}
                max={12}
                step={0.5}
                value={band.gain}
                defaultValue={0}
                origin={0}
                displayValue={`${band.gain > 0 ? '+' : ''}${band.gain.toFixed(1)} dB`}
                onChange={(gain) => {
                  const eqBands = useAppStore
                    .getState()
                    .settings.eqBands.map((b, i) => (i === index ? { ...b, gain } : b))
                  setSettings({ eqBands })
                }}
              />
            ))}
          </div>
        </section>
      </div>

      <div className="export">
        <div className="export__row">
          <Segmented
            label="Export format"
            value={exportFormat}
            onChange={setExportFormat}
            options={[
              { value: 'mp3', label: 'MP3' },
              { value: 'wav', label: 'WAV' }
            ]}
          />
          <button
            type="button"
            className="btn btn--ghost btn--sm"
            onClick={onBatch}
            disabled={!canBatch || busy}
            title="Export every track in the library with these settings"
          >
            <Icon name="stack" size={15} />
            Export all
          </button>
        </div>

        {busy && exportProgress ? (
          <div className="export__progress" role="status">
            <div className="export__progress-label">
              <span>{exportProgress.label}</span>
              <span>{Math.round(exportProgress.progress * 100)}%</span>
            </div>
            <div className="bar">
              <div className="bar__fill" style={{ width: `${exportProgress.progress * 100}%` }} />
            </div>
          </div>
        ) : (
          <button
            type="button"
            className="btn btn--primary btn--block"
            onClick={onExport}
            disabled={!canExport}
            title="Ctrl+E"
          >
            <Icon name="download" size={17} />
            Export {exportFormat.toUpperCase()}
          </button>
        )}
      </div>
    </aside>
  )
}
