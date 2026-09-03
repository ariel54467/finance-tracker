import { useData } from '../context/DataContext'
import { CURRENCY_CODES } from '../utils/currency'

export default function CurrencyToggle() {
  const { currency, setCurrency } = useData()
  return (
    <div className="segmented currency-toggle">
      {CURRENCY_CODES.map((code) => (
        <button
          key={code}
          className={currency === code ? 'active' : ''}
          onClick={() => setCurrency(code)}
        >
          {code}
        </button>
      ))}
    </div>
  )
}
