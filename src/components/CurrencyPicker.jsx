import { useData } from '../context/DataContext'
import { currencyLabel } from '../utils/currency'
import { FieldGroup } from './Field'

// Which currency this thing is in. Only ever offers the currencies the person
// actually uses, and disappears entirely when that is just one — most people keep
// their money in a single currency and shouldn't have to answer a question that
// has one possible answer. The form still records that currency; it just stops
// asking.
export default function CurrencyPicker({ value, onChange, label = 'Currency' }) {
  const { currencies } = useData()
  if (currencies.length < 2) return null

  return (
    <FieldGroup label={label} className="segmented full">
      {currencies.map((c) => (
        <button
          type="button"
          key={c}
          className={value === c ? 'active' : ''}
          aria-pressed={value === c}
          title={currencyLabel(c)}
          onClick={() => onChange(c)}
        >
          {c}
        </button>
      ))}
    </FieldGroup>
  )
}
