type Props = {
  on: boolean
  onChange: (on: boolean) => void
  label: string
  hint?: string
}

export function Toggle({ on, onChange, label, hint }: Props) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      className={`toggle-row ${on ? 'is-on' : ''}`}
      onClick={() => onChange(!on)}
    >
      <span className="toggle-row__text">
        <span>{label}</span>
        {hint ? <small>{hint}</small> : null}
      </span>
      <span className="toggle" aria-hidden>
        <span className="toggle__knob" />
      </span>
    </button>
  )
}

type SegmentedProps<T extends string> = {
  value: T
  options: { value: T; label: string }[]
  onChange: (value: T) => void
  label: string
}

export function Segmented<T extends string>({ value, options, onChange, label }: SegmentedProps<T>) {
  return (
    <div className="segmented" role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          className={value === o.value ? 'is-active' : ''}
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}
