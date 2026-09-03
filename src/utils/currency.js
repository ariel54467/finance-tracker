export const CURRENCIES = {
  IDR: { code: 'IDR', symbol: 'Rp', label: 'Rupiah', locale: 'id-ID', fraction: 0 },
  NTD: { code: 'NTD', symbol: 'NT$', label: 'New Taiwan $', locale: 'zh-TW', fraction: 0 },
}

export const CURRENCY_CODES = Object.keys(CURRENCIES)

// Formats a number with the currency symbol, e.g. "Rp 1.250.000" / "NT$ 3,400".
export function formatMoney(amount, code) {
  const cfg = CURRENCIES[code] || CURRENCIES.IDR
  const value = Number(amount) || 0
  const formatted = new Intl.NumberFormat(cfg.locale, {
    minimumFractionDigits: cfg.fraction,
    maximumFractionDigits: cfg.fraction,
  }).format(Math.abs(value))
  const sign = value < 0 ? '-' : ''
  return `${sign}${cfg.symbol} ${formatted}`
}

// Compact form for chart axes, e.g. 1250000 -> "1.3M".
export function formatCompact(amount, code) {
  const cfg = CURRENCIES[code] || CURRENCIES.IDR
  const value = Number(amount) || 0
  return new Intl.NumberFormat(cfg.locale, {
    notation: 'compact',
    maximumFractionDigits: 1,
  }).format(value)
}

export function currencySymbol(code) {
  return (CURRENCIES[code] || CURRENCIES.IDR).symbol
}
