import { cloneElement, isValidElement, useId } from 'react'

// Form rows, with the label actually attached to what it labels.
//
// The app used to render `<label>Amount</label>` beside an unrelated `<input>`.
// Visually that reads fine, but the two were never connected: tapping the word
// did nothing, and a screen reader announced an unnamed edit box. Both of these
// tie them together properly.

// One label, one control. The child is a function so it can take the generated
// id: <Field label="Amount">{(id) => <input id={id} />}</Field>
export function Field({ label, hint, children, style }) {
  const id = useId()
  const hintId = hint ? `${id}-hint` : undefined
  const control = children(id, hintId)

  // A hint sitting under an input is read by sighted users and lost on everyone
  // else, so it is attached to the control rather than merely placed near it.
  // A control that sets its own aria-describedby is left as it is.
  const described =
    hintId && isValidElement(control) && !control.props['aria-describedby']
      ? cloneElement(control, { 'aria-describedby': hintId })
      : control

  return (
    <div className="field" style={style}>
      <label htmlFor={id}>{label}</label>
      {described}
      {hint && (
        <p className="field-hint" id={hintId}>
          {hint}
        </p>
      )}
    </div>
  )
}

// A label over a set of controls — chips, segmented buttons, colour swatches.
// A single <label> can't name several controls at once, so the set is announced
// as a named group and each control carries its own pressed state.
export function FieldGroup({ label, hint, children, className = '', style }) {
  const id = useId()
  return (
    <div className="field" style={style}>
      <span className="field-label" id={id}>
        {label}
      </span>
      <div className={className} role="group" aria-labelledby={id}>
        {children}
      </div>
      {hint && <p className="field-hint">{hint}</p>}
    </div>
  )
}
