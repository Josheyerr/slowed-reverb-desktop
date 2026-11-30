import { useCallback, useEffect, useRef, useState } from 'react'

type Props = {
  value: number
  min: number
  max: number
  step?: number
  onChange: (value: number) => void
  label: string
  displayValue: string
  disabled?: boolean
  /** Value restored on double-click. */
  defaultValue?: number
  /** Draw the fill from this value (e.g. 0 for ±dB sliders). */
  origin?: number
  /**
   * Scale applied when typing a value (e.g. 100 for 0–1 → percent,
   * 1000 for seconds → ms). Defaults to 1.
   */
  editScale?: number
}

const decimalsForStep = (step: number): number => {
  if (step >= 1) return 0
  const s = step.toString()
  if (s.includes('e-')) return Number(s.split('e-')[1]) || 2
  const i = s.indexOf('.')
  return i >= 0 ? s.length - i - 1 : 2
}

export function Slider({
  value,
  min,
  max,
  step = 0.01,
  onChange,
  label,
  displayValue,
  disabled,
  defaultValue,
  origin,
  editScale = 1
}: Props) {
  const trackRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState('')
  const [dragging, setDragging] = useState(false)
  const span = max - min || 1
  const pct = (v: number) => Math.min(1, Math.max(0, (v - min) / span)) * 100
  const percent = pct(value)
  const originPct = pct(origin ?? min)
  const fillLeft = Math.min(originPct, percent)
  const fillWidth = Math.abs(percent - originPct)
  const changed = defaultValue !== undefined && Math.abs(value - defaultValue) > step / 2

  const snap = useCallback(
    (n: number) => {
      let next = step ? Math.round((n - min) / step) * step + min : n
      next = Number(next.toFixed(decimalsForStep(step)))
      return Math.min(max, Math.max(min, next))
    },
    [max, min, step]
  )

  const emit = useCallback(
    (n: number) => {
      const next = snap(n)
      if (next !== value) onChange(next)
    },
    [onChange, snap, value]
  )

  const updateFromClientX = (clientX: number) => {
    const el = trackRef.current
    if (!el || disabled) return
    const { left, width } = el.getBoundingClientRect()
    const ratio = Math.min(1, Math.max(0, (clientX - left) / width))
    emit(min + ratio * span)
  }

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (disabled || e.button !== 0) return
    e.currentTarget.setPointerCapture(e.pointerId)
    e.currentTarget.focus()
    setDragging(true)
    updateFromClientX(e.clientX)
  }

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return
    updateFromClientX(e.clientX)
  }

  const endDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId)
    }
    setDragging(false)
  }

  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (disabled) return
    const big = (max - min) / 10
    const delta: Record<string, number> = {
      ArrowRight: step,
      ArrowUp: step,
      ArrowLeft: -step,
      ArrowDown: -step,
      PageUp: big,
      PageDown: -big
    }
    if (e.key in delta) {
      e.preventDefault()
      e.stopPropagation()
      emit(value + delta[e.key] * (e.shiftKey ? 10 : 1))
    } else if (e.key === 'Home') {
      e.preventDefault()
      emit(min)
    } else if (e.key === 'End') {
      e.preventDefault()
      emit(max)
    }
  }

  const startEdit = () => {
    if (disabled) return
    const d = decimalsForStep(step * editScale)
    setDraft(Number((value * editScale).toFixed(d)).toString())
    setEditing(true)
  }

  useEffect(() => {
    if (!editing) return
    inputRef.current?.focus()
    inputRef.current?.select()
  }, [editing])

  const commitEdit = () => {
    setEditing(false)
    const cleaned = draft.trim().replace(/[^\d.+\-eE]/g, '')
    const parsed = Number(cleaned)
    if (!cleaned || !Number.isFinite(parsed)) return
    emit(parsed / editScale)
  }

  return (
    <div className={`slider-field ${disabled ? 'is-disabled' : ''}`}>
      <div className="slider-field__meta">
        <span className="slider-field__label">
          {label}
          {changed ? (
            <button
              type="button"
              className="slider-field__reset"
              title="Reset to default"
              onClick={() => defaultValue !== undefined && onChange(defaultValue)}
            >
              reset
            </button>
          ) : null}
        </span>
        {editing ? (
          <input
            ref={inputRef}
            className="slider-field__input"
            type="text"
            inputMode="decimal"
            value={draft}
            aria-label={`${label} value`}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={commitEdit}
            onKeyDown={(e) => {
              e.stopPropagation()
              if (e.key === 'Enter') {
                e.preventDefault()
                commitEdit()
              } else if (e.key === 'Escape') {
                e.preventDefault()
                setEditing(false)
              }
            }}
          />
        ) : (
          <button
            type="button"
            className="slider-field__value"
            onClick={startEdit}
            title="Click to type a value"
            disabled={disabled}
          >
            {displayValue}
          </button>
        )}
      </div>
      <div
        className={`slider ${dragging ? 'is-dragging' : ''}`}
        ref={trackRef}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onKeyDown={onKeyDown}
        onDoubleClick={() => defaultValue !== undefined && onChange(defaultValue)}
        role="slider"
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={value}
        aria-valuetext={displayValue}
        aria-label={label}
        aria-disabled={disabled}
        tabIndex={disabled ? -1 : 0}
      >
        <div className="slider__track">
          <div
            className="slider__fill"
            style={{ left: `${fillLeft}%`, width: `${fillWidth}%` }}
          />
          {origin !== undefined ? (
            <div className="slider__origin" style={{ left: `${originPct}%` }} />
          ) : null}
          <div className="slider__handle" style={{ left: `${percent}%` }} />
        </div>
      </div>
    </div>
  )
}
