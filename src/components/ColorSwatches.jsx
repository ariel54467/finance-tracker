import { PALETTE } from '../utils/constants'

// Colour names, so the choice can be heard as well as seen. A swatch that only
// says "#3b6fd4" is no help to anyone who can't see it, and colour-blind users
// get the name instead of guessing between two of the blues.
const NAMES = {
  '#3b6fd4': 'Blue',
  '#4f7ee0': 'Bright blue',
  '#6f97f0': 'Light blue',
  '#2fa97a': 'Green',
  '#36b888': 'Mint',
  '#e06a6a': 'Red',
  '#ef8181': 'Coral',
  '#e8a13c': 'Amber',
  '#9b7ede': 'Purple',
  '#5bbcd6': 'Sky',
  '#d46fa8': 'Pink',
  '#7d8aa0': 'Grey',
}

export function colorName(hex) {
  return NAMES[hex] || hex
}

// These were `<span onClick>`: invisible to the keyboard, unreachable by a screen
// reader, and impossible to tab to. Real buttons, with a name and a pressed state.
export default function ColorSwatches({ value, onChange, colors = PALETTE }) {
  return (
    <div className="color-swatches">
      {colors.map((c) => (
        <button
          type="button"
          key={c}
          className={`swatch ${value === c ? 'active' : ''}`}
          style={{ background: c }}
          aria-pressed={value === c}
          aria-label={colorName(c)}
          title={colorName(c)}
          onClick={() => onChange(c)}
        />
      ))}
    </div>
  )
}
