import { PERIODS } from '../utils/dates'

export default function PeriodSelector({ value, onChange }) {
  return (
    <div className="segmented full" role="group" aria-label="Time period">
      {PERIODS.map((p) => (
        <button
          type="button"
          key={p.key}
          className={value === p.key ? 'active' : ''}
          aria-pressed={value === p.key}
          onClick={() => onChange(p.key)}
        >
          {p.label}
        </button>
      ))}
    </div>
  )
}
