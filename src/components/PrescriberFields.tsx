import { useState } from 'react'
import { usePrescriber } from '../lib/prescriber'
import type { Prescriber } from '../lib/paRequest'

const FIELDS: [keyof Prescriber, string, string, boolean?][] = [
  ['name', 'Name', 'e.g. Dr. Ana Ruiz'],
  ['credentials', 'Credentials', 'MD, DO, NP, PA-C'],
  ['npi', 'NPI', '10 digits'],
  ['practice', 'Practice', 'Clinic name and city', true],
  ['phone', 'Phone (for the reviewer)', 'Direct line'],
  ['fax', 'Fax', 'For the decision'],
  ['p2p', 'Peer-to-peer availability', 'e.g. weekdays 12–1 pm', true],
]

/**
 * The prescriber's letterhead, typed once and kept on this device for every letter.
 * Collapsed to one summary line once filled.
 */
export function PrescriberFields() {
  const [p, set] = usePrescriber()
  const filled = p.name.trim() !== '' && p.npi.trim() !== ''
  const npiOk = p.npi.trim() === '' || /^\d{10}$/.test(p.npi.replace(/\s/g, ''))
  // Open state is decided once, on mount: tying it to `filled` would close the panel around the
  // field being typed in the moment the first NPI digit lands.
  const [open, setOpen] = useState(() => !filled)
  return (
    <details className="pa-prescriber" open={open} onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>
        {filled
          ? `From: ${[p.name, p.credentials].filter((x) => x.trim()).join(', ')} · NPI ${p.npi}`
          : 'Your details for the letter (saved on this device)'}
      </summary>
      <div className="pa-builder__grid">
        {FIELDS.map(([key, label, placeholder, wide]) => (
          <label key={key} className={`pa-field${wide ? ' pa-field--wide' : ''}`}>
            <span>{label}</span>
            <input
              value={p[key]}
              onChange={(e) => set({ [key]: e.target.value })}
              placeholder={placeholder}
              autoComplete="off"
              inputMode={key === 'npi' || key === 'phone' || key === 'fax' ? 'tel' : undefined}
              aria-invalid={key === 'npi' && !npiOk ? true : undefined}
            />
          </label>
        ))}
      </div>
      {!npiOk ? <p className="pa-field__hint pa-field__hint--warn">An NPI is 10 digits.</p> : null}
      <p className="pa-field__hint">
        Prescriber details only, stored in this browser so every letter has them. Never patient data.{' '}
        <button type="button" className="link-btn" onClick={() => set({ name: '', credentials: '', npi: '', practice: '', phone: '', fax: '', p2p: '' })}>
          Forget my details
        </button>
      </p>
    </details>
  )
}
