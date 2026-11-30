import { useEffect, useRef, useState } from 'react'
import { useAppStore } from '../../store/appStore'
import { builtinPresetList, createCustomPreset } from '@shared/presets'
import { PRESETS } from '@shared/dsp'
import type { RemixSettings } from '@shared/dsp'
import { Icon } from '../ui/Icon'
import { useToast } from '../ui/Toast'

const describe = (s: RemixSettings): string => {
  const parts = [`${s.playbackRate.toFixed(2)}×`]
  if (s.reverbWetMix > 0) parts.push(`${Math.round(s.reverbWetMix * 100)}% reverb`)
  if (s.lowBandDecibels > 0) parts.push(`+${s.lowBandDecibels.toFixed(0)} dB bass`)
  if (s.pitchSemitones) parts.push(`${s.pitchSemitones > 0 ? '+' : ''}${s.pitchSemitones} st`)
  if (parts.length === 1 && s.playbackRate === 1) return 'No effects'
  return parts.join(' · ')
}

export function PresetsBar() {
  const activePresetId = useAppStore((s) => s.activePresetId)
  const customPresets = useAppStore((s) => s.customPresets)
  const applyBuiltinPreset = useAppStore((s) => s.applyBuiltinPreset)
  const applyCustomPreset = useAppStore((s) => s.applyCustomPreset)
  const upsertCustomPreset = useAppStore((s) => s.upsertCustomPreset)
  const deleteCustomPreset = useAppStore((s) => s.deleteCustomPreset)

  const { pushToast } = useToast()
  const [saving, setSaving] = useState(false)
  const [name, setName] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (saving) inputRef.current?.focus()
  }, [saving])

  const commit = () => {
    const trimmed = name.trim()
    if (!trimmed) return
    upsertCustomPreset(createCustomPreset(trimmed, useAppStore.getState().settings))
    setSaving(false)
    setName('')
  }

  return (
    <div className="presets" aria-label="Presets">
      <div className="presets__head">
        <h2>Presets</h2>
        {activePresetId === null ? <span className="presets__dirty">Custom settings</span> : null}
      </div>
      <div className="presets__grid">
        {builtinPresetList.map((p) => (
          <button
            key={p.id}
            type="button"
            className={`preset preset--${p.id} ${activePresetId === p.id ? 'is-active' : ''}`}
            onClick={() => applyBuiltinPreset(p.id)}
            aria-pressed={activePresetId === p.id}
          >
            <strong>{p.name}</strong>
            <span>{describe(PRESETS[p.id])}</span>
          </button>
        ))}

        {customPresets.map((p) => (
          <div
            key={p.key}
            className={`preset preset--custom ${activePresetId === p.key ? 'is-active' : ''}`}
          >
            <button
              type="button"
              className="preset__apply"
              onClick={() => applyCustomPreset(p.key)}
              aria-pressed={activePresetId === p.key}
            >
              <strong>{p.name}</strong>
              <span>{describe(p)}</span>
            </button>
            <button
              type="button"
              className="preset__delete"
              aria-label={`Delete preset ${p.name}`}
              title="Delete preset"
              onClick={() => {
                const wasActive = useAppStore.getState().activePresetId === p.key
                deleteCustomPreset(p.key)
                pushToast({
                  message: `Deleted preset “${p.name}”`,
                  actionLabel: 'Undo',
                  onAction: () => {
                    const current = useAppStore.getState().activePresetId
                    upsertCustomPreset(p)
                    if (!wasActive) useAppStore.setState({ activePresetId: current })
                  }
                })
              }}
            >
              <Icon name="close" size={12} />
            </button>
          </div>
        ))}

        {saving ? (
          <form
            className="preset preset--form"
            onSubmit={(e) => {
              e.preventDefault()
              commit()
            }}
          >
            <input
              ref={inputRef}
              value={name}
              maxLength={40}
              placeholder="Preset name"
              aria-label="Preset name"
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => {
                e.stopPropagation()
                if (e.key === 'Escape') {
                  setSaving(false)
                  setName('')
                }
              }}
            />
            <div className="preset__form-actions">
              <button type="submit" className="btn btn--primary btn--xs" disabled={!name.trim()}>
                Save
              </button>
              <button
                type="button"
                className="btn btn--ghost btn--xs"
                onClick={() => {
                  setSaving(false)
                  setName('')
                }}
              >
                Cancel
              </button>
            </div>
          </form>
        ) : (
          <button type="button" className="preset preset--add" onClick={() => setSaving(true)}>
            <Icon name="plus" size={16} />
            <span>Save current as preset</span>
          </button>
        )}
      </div>
    </div>
  )
}
