// Money is local. The app used to hold exactly two currencies, which quietly shut
// out everyone whose money sits in a third, so the catalogue below is broad and
// the user picks the handful they actually use (`settings.currencies`). Every
// picker in the app shows only those — a list of sixty is not a usable toggle.
//
// `fraction` is how many decimals the currency really uses: 0 for the rupiah, yen
// and dong, 2 for dollars and euros, 3 for the Gulf dinars. Showing a dinar with
// two decimals is a wrong number, not a styling choice.
//
// `regions` lets a locale like fr-FR find the euro; a currency without it is
// matched by the region in its own locale.
//
// Taiwan is kept as NTD rather than the ISO code TWD because that is what the
// ledger has always stored, and renaming it now would orphan existing data.
export const CURRENCIES = {
  USD: { symbol: '$', label: 'US dollar', locale: 'en-US', fraction: 2 },
  EUR: {
    symbol: '€',
    label: 'Euro',
    locale: 'de-DE',
    fraction: 2,
    regions: ['DE', 'FR', 'IT', 'ES', 'NL', 'BE', 'AT', 'PT', 'IE', 'FI', 'GR', 'SK', 'SI', 'LT', 'LV', 'EE', 'LU', 'CY', 'MT', 'HR'],
  },
  GBP: { symbol: '£', label: 'British pound', locale: 'en-GB', fraction: 2 },
  JPY: { symbol: '¥', label: 'Japanese yen', locale: 'ja-JP', fraction: 0 },
  CNY: { symbol: '¥', label: 'Chinese yuan', locale: 'zh-CN', fraction: 2 },
  IDR: { symbol: 'Rp', label: 'Indonesian rupiah', locale: 'id-ID', fraction: 0 },
  NTD: { symbol: 'NT$', label: 'New Taiwan dollar', locale: 'zh-TW', fraction: 0 },
  INR: { symbol: '₹', label: 'Indian rupee', locale: 'en-IN', fraction: 2 },
  PHP: { symbol: '₱', label: 'Philippine peso', locale: 'en-PH', fraction: 2 },
  VND: { symbol: '₫', label: 'Vietnamese dong', locale: 'vi-VN', fraction: 0 },
  THB: { symbol: '฿', label: 'Thai baht', locale: 'th-TH', fraction: 2 },
  MYR: { symbol: 'RM', label: 'Malaysian ringgit', locale: 'ms-MY', fraction: 2 },
  SGD: { symbol: 'S$', label: 'Singapore dollar', locale: 'en-SG', fraction: 2 },
  KRW: { symbol: '₩', label: 'South Korean won', locale: 'ko-KR', fraction: 0 },
  HKD: { symbol: 'HK$', label: 'Hong Kong dollar', locale: 'zh-HK', fraction: 2 },
  AUD: { symbol: 'A$', label: 'Australian dollar', locale: 'en-AU', fraction: 2 },
  CAD: { symbol: 'C$', label: 'Canadian dollar', locale: 'en-CA', fraction: 2 },
  NZD: { symbol: 'NZ$', label: 'New Zealand dollar', locale: 'en-NZ', fraction: 2 },
  CHF: { symbol: 'CHF', label: 'Swiss franc', locale: 'de-CH', fraction: 2 },
  SEK: { symbol: 'kr', label: 'Swedish krona', locale: 'sv-SE', fraction: 2 },
  NOK: { symbol: 'kr', label: 'Norwegian krone', locale: 'nb-NO', fraction: 2 },
  DKK: { symbol: 'kr', label: 'Danish krone', locale: 'da-DK', fraction: 2 },
  PLN: { symbol: 'zł', label: 'Polish złoty', locale: 'pl-PL', fraction: 2 },
  CZK: { symbol: 'Kč', label: 'Czech koruna', locale: 'cs-CZ', fraction: 2 },
  HUF: { symbol: 'Ft', label: 'Hungarian forint', locale: 'hu-HU', fraction: 0 },
  RON: { symbol: 'lei', label: 'Romanian leu', locale: 'ro-RO', fraction: 2 },
  TRY: { symbol: '₺', label: 'Turkish lira', locale: 'tr-TR', fraction: 2 },
  RUB: { symbol: '₽', label: 'Russian ruble', locale: 'ru-RU', fraction: 2 },
  UAH: { symbol: '₴', label: 'Ukrainian hryvnia', locale: 'uk-UA', fraction: 2 },
  ILS: { symbol: '₪', label: 'Israeli shekel', locale: 'he-IL', fraction: 2 },
  AED: { symbol: 'AED', label: 'UAE dirham', locale: 'ar-AE', fraction: 2 },
  SAR: { symbol: 'SAR', label: 'Saudi riyal', locale: 'ar-SA', fraction: 2 },
  QAR: { symbol: 'QAR', label: 'Qatari riyal', locale: 'ar-QA', fraction: 2 },
  KWD: { symbol: 'KD', label: 'Kuwaiti dinar', locale: 'ar-KW', fraction: 3 },
  BHD: { symbol: 'BD', label: 'Bahraini dinar', locale: 'ar-BH', fraction: 3 },
  JOD: { symbol: 'JD', label: 'Jordanian dinar', locale: 'ar-JO', fraction: 3 },
  IQD: { symbol: 'IQD', label: 'Iraqi dinar', locale: 'ar-IQ', fraction: 0 },
  EGP: { symbol: 'E£', label: 'Egyptian pound', locale: 'ar-EG', fraction: 2 },
  MAD: { symbol: 'DH', label: 'Moroccan dirham', locale: 'ar-MA', fraction: 2 },
  NGN: { symbol: '₦', label: 'Nigerian naira', locale: 'en-NG', fraction: 2 },
  GHS: { symbol: '₵', label: 'Ghanaian cedi', locale: 'en-GH', fraction: 2 },
  KES: { symbol: 'KSh', label: 'Kenyan shilling', locale: 'en-KE', fraction: 2 },
  TZS: { symbol: 'TSh', label: 'Tanzanian shilling', locale: 'sw-TZ', fraction: 0 },
  UGX: { symbol: 'USh', label: 'Ugandan shilling', locale: 'en-UG', fraction: 0 },
  ETB: { symbol: 'Br', label: 'Ethiopian birr', locale: 'am-ET', fraction: 2 },
  ZAR: { symbol: 'R', label: 'South African rand', locale: 'en-ZA', fraction: 2 },
  BRL: { symbol: 'R$', label: 'Brazilian real', locale: 'pt-BR', fraction: 2 },
  MXN: { symbol: 'Mex$', label: 'Mexican peso', locale: 'es-MX', fraction: 2 },
  ARS: { symbol: 'AR$', label: 'Argentine peso', locale: 'es-AR', fraction: 2 },
  CLP: { symbol: 'CLP$', label: 'Chilean peso', locale: 'es-CL', fraction: 0 },
  COP: { symbol: 'COL$', label: 'Colombian peso', locale: 'es-CO', fraction: 0 },
  PEN: { symbol: 'S/', label: 'Peruvian sol', locale: 'es-PE', fraction: 2 },
  PKR: { symbol: '₨', label: 'Pakistani rupee', locale: 'en-PK', fraction: 0 },
  BDT: { symbol: '৳', label: 'Bangladeshi taka', locale: 'bn-BD', fraction: 2 },
  LKR: { symbol: 'Rs', label: 'Sri Lankan rupee', locale: 'si-LK', fraction: 2 },
  NPR: { symbol: 'Rs', label: 'Nepalese rupee', locale: 'ne-NP', fraction: 2 },
  KHR: { symbol: '៛', label: 'Cambodian riel', locale: 'km-KH', fraction: 0 },
  MMK: { symbol: 'K', label: 'Myanmar kyat', locale: 'my-MM', fraction: 0 },
  LAK: { symbol: '₭', label: 'Lao kip', locale: 'lo-LA', fraction: 0 },
}

// Every code the app can format. This is the catalogue, not the user's own set —
// for that, see activeCurrencies().
export const CURRENCY_CODES = Object.keys(CURRENCIES)

// Used when nothing else is known: a first run in a region the catalogue doesn't
// cover still has to show a working app rather than an error.
export const FALLBACK_CURRENCY = 'USD'

// An unknown code still has to render. Printing it as its own symbol with two
// decimals is honest; quietly formatting it as some other currency is not.
export function currencyInfo(code) {
  const known = CURRENCIES[code]
  if (known) return { code, ...known }
  const text = String(code || FALLBACK_CURRENCY)
  return { code: text, symbol: text, label: text, locale: undefined, fraction: 2 }
}

// The catalogue picks each currency's own locale for its grouping and decimal
// marks — "Rp 1.250.000", not "Rp 1,250,000". Digits are a separate question: the
// app's words are in English, so ar-KW rendering 12.345 as "١٢٫٣٤٥" would leave
// most readers unable to read their own balance. Latin digits, local separators.
function numberLocale(locale) {
  return locale ? `${locale}-u-nu-latn` : undefined
}

// Formats a number with the currency symbol, e.g. "Rp 1.250.000" / "$ 3,400.50".
export function formatMoney(amount, code) {
  const cfg = currencyInfo(code)
  const value = Number(amount) || 0
  const formatted = new Intl.NumberFormat(numberLocale(cfg.locale), {
    minimumFractionDigits: cfg.fraction,
    maximumFractionDigits: cfg.fraction,
  }).format(Math.abs(value))
  const sign = value < 0 ? '-' : ''
  return `${sign}${cfg.symbol} ${formatted}`
}

// Compact form for chart axes, e.g. 1250000 -> "1.3M".
export function formatCompact(amount, code) {
  const cfg = currencyInfo(code)
  return new Intl.NumberFormat(numberLocale(cfg.locale), {
    notation: 'compact',
    maximumFractionDigits: 1,
  }).format(Number(amount) || 0)
}

export function currencySymbol(code) {
  return currencyInfo(code).symbol
}

export function currencyLabel(code) {
  return currencyInfo(code).label
}

// The smallest amount this currency can be typed in: 1 rupiah, 0.01 dollars.
// Stepping a rupiah input by one hundredth is just noise on the way to a total.
export function currencyStep(code) {
  const { fraction } = currencyInfo(code)
  return fraction > 0 ? 1 / 10 ** fraction : 1
}

// Region -> code, built from the catalogue itself so there is only one list to keep.
const BY_REGION = (() => {
  const map = new Map()
  for (const [code, info] of Object.entries(CURRENCIES)) {
    const regions = info.regions || [String(info.locale).split('-').pop()]
    for (const region of regions) if (!map.has(region)) map.set(region, code)
  }
  return map
})()

// A reasonable guess at the currency of whoever just opened the app, so a first
// run isn't a quiz. Only ever a default — Settings is where it gets corrected.
export function localeCurrency(locales) {
  const candidates = locales
    ? [].concat(locales)
    : typeof navigator === 'undefined'
      ? []
      : [...(navigator.languages || []), navigator.language]

  for (const locale of candidates) {
    if (!locale) continue
    const region = String(locale).split('-').pop().toUpperCase()
    if (region.length === 2 && BY_REGION.has(region)) return BY_REGION.get(region)
  }
  return FALLBACK_CURRENCY
}

// The currencies this user actually deals in, in the order they chose.
//
// Falls back to the currencies their accounts are already held in, which keeps
// anyone who signed up before this setting existed exactly where they were, with
// nothing to migrate. Always returns at least one code, because every screen has
// to have something to show.
export function activeCurrencies(settings = {}, accounts = []) {
  const chosen = Array.isArray(settings.currencies)
    ? settings.currencies.filter((c) => CURRENCIES[c])
    : []
  if (chosen.length) return [...new Set(chosen)]

  const held = [...new Set(accounts.map((a) => a.currency).filter(Boolean))]
  if (held.length) {
    const known = held.filter((c) => CURRENCIES[c])
    const unknown = held.filter((c) => !CURRENCIES[c])
    // Catalogue order, so the toggle doesn't reshuffle when an account is added.
    known.sort((a, b) => CURRENCY_CODES.indexOf(a) - CURRENCY_CODES.indexOf(b))
    return [...known, ...unknown]
  }

  return [localeCurrency()]
}
