import { describe, expect, it } from 'vitest'
import {
  activeCurrencies,
  currencyInfo,
  currencyLabel,
  currencyStep,
  currencySymbol,
  formatMoney,
  localeCurrency,
  CURRENCIES,
  CURRENCY_CODES,
} from './currency'

describe('the catalogue', () => {
  it('covers more than the two currencies the app shipped with', () => {
    expect(CURRENCY_CODES.length).toBeGreaterThan(40)
    expect(CURRENCIES.USD).toBeTruthy()
    expect(CURRENCIES.EUR).toBeTruthy()
  })

  it('keeps the codes the ledger already uses, so old data still reads', () => {
    expect(CURRENCIES.IDR).toBeTruthy()
    expect(CURRENCIES.NTD).toBeTruthy()
    expect(currencySymbol('IDR')).toBe('Rp')
    expect(currencySymbol('NTD')).toBe('NT$')
  })

  it('gives every currency a name, a symbol and a locale', () => {
    for (const [code, info] of Object.entries(CURRENCIES)) {
      expect(info.label, code).toBeTruthy()
      expect(info.symbol, code).toBeTruthy()
      expect(info.locale, code).toMatch(/^[a-z]{2}-[A-Z]{2}$/)
      expect([0, 2, 3], code).toContain(info.fraction)
    }
  })
})

describe('formatMoney', () => {
  it('uses no decimals where the currency has none', () => {
    expect(formatMoney(1250000, 'IDR')).toBe('Rp 1.250.000')
    expect(formatMoney(1234, 'JPY')).toBe('¥ 1,234')
  })

  it('shows cents where the currency has them', () => {
    expect(formatMoney(3400.5, 'USD')).toBe('$ 3,400.50')
  })

  it('shows three decimals for the Gulf dinars', () => {
    expect(formatMoney(12.345, 'KWD')).toBe('KD 12.345')
  })

  it('writes digits in Latin script, whatever the locale', () => {
    // An English interface showing "١٢" leaves the reader unable to read a balance.
    for (const code of ['SAR', 'EGP', 'BDT', 'NPR', 'MMK', 'IQD']) {
      expect(formatMoney(1234, code), code).toMatch(/[0-9]/)
      expect(formatMoney(1234, code), code).not.toMatch(/[٠-٩۰-۹]/)
    }
  })

  it('keeps the minus sign in front of the symbol', () => {
    expect(formatMoney(-500, 'USD')).toBe('-$ 500.00')
  })

  it('renders an unknown code as itself rather than as some other currency', () => {
    // Quietly formatting an unknown code as rupiah would state a wrong number.
    expect(currencyInfo('ZZZ').symbol).toBe('ZZZ')
    expect(currencyLabel('ZZZ')).toBe('ZZZ')
    expect(formatMoney(10, 'ZZZ')).toContain('ZZZ')
  })

  it('treats junk as zero rather than printing NaN', () => {
    expect(formatMoney(undefined, 'USD')).toBe('$ 0.00')
    expect(formatMoney('abc', 'USD')).toBe('$ 0.00')
  })
})

describe('currencyStep', () => {
  it('steps by the smallest unit the currency actually has', () => {
    expect(currencyStep('IDR')).toBe(1)
    expect(currencyStep('USD')).toBe(0.01)
    expect(currencyStep('KWD')).toBe(0.001)
  })
})

describe('localeCurrency', () => {
  it('reads the region out of the locale', () => {
    expect(localeCurrency(['en-GB'])).toBe('GBP')
    expect(localeCurrency(['id-ID'])).toBe('IDR')
    expect(localeCurrency(['zh-TW'])).toBe('NTD')
    expect(localeCurrency(['en-NG'])).toBe('NGN')
  })

  it('finds the euro from any country that uses it', () => {
    expect(localeCurrency(['fr-FR'])).toBe('EUR')
    expect(localeCurrency(['pt-PT'])).toBe('EUR')
    expect(localeCurrency(['de-DE'])).toBe('EUR')
  })

  it('falls back rather than guessing from a language alone', () => {
    expect(localeCurrency(['en'])).toBe('USD')
    expect(localeCurrency([])).toBe('USD')
    expect(localeCurrency([''])).toBe('USD')
  })

  it('tries each locale in turn', () => {
    expect(localeCurrency(['xx', 'en-KE'])).toBe('KES')
  })
})

describe('activeCurrencies', () => {
  it('uses what the person chose, in the order they chose it', () => {
    expect(activeCurrencies({ currencies: ['PHP', 'USD'] })).toEqual(['PHP', 'USD'])
  })

  it('reads the accounts of anyone who was here before the setting existed', () => {
    // Nothing to migrate: their two currencies keep working exactly as before.
    const accounts = [{ currency: 'NTD' }, { currency: 'IDR' }, { currency: 'IDR' }]
    expect(activeCurrencies({}, accounts)).toEqual(['IDR', 'NTD'])
  })

  it('ignores codes it cannot format', () => {
    expect(activeCurrencies({ currencies: ['USD', 'NOPE'] })).toEqual(['USD'])
  })

  it('never returns an empty list, because every screen needs one', () => {
    expect(activeCurrencies({}, []).length).toBe(1)
    expect(activeCurrencies({ currencies: [] }, []).length).toBe(1)
  })

  it('keeps an account in an unrecognised currency visible', () => {
    // Better an odd-looking code than a balance the user can no longer find.
    expect(activeCurrencies({}, [{ currency: 'XYZ' }])).toEqual(['XYZ'])
  })
})
