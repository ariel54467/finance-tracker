import { PERIODS } from '../utils/dates'

export default function PeriodSelector({ value, onChange }) {
  return (
    <div className="segmented full">
      {PERIODS.map((p) => (
        <button
          key={p.key}
          className={value === p.key ? 'active' : ''}
          onClick={() => onChange(p.key)}
        >
          {p.label}
        </button>
      ))}
    </div>
  )
}
