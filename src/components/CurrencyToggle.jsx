import { useData } from '../context/DataContext'
import { currencyLabel } from '../utils/currency'

export default function CurrencyToggle() {
  const { currency, currencies, setCurrency } = useData()

  // Nothing to toggle when you only keep money in one currency — and most people
  // do. Showing a single dead button just asks a question with one answer.
  if (currencies.length < 2) return null

  return (
    <div className="segmented currency-toggle" role="group" aria-label="Currency">
      {currencies.map((code) => (
        <button
          type="button"
          key={code}
          className={currency === code ? 'active' : ''}
          aria-pressed={currency === code}
          title={currencyLabel(code)}
          onClick={() => setCurrency(code)}
        >
          {code}
        </button>
      ))}
    </div>
  )
}
