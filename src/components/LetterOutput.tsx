import { useEffect, useState } from 'react'
import { downloadLetterPdf } from '../lib/letterPdf'
import type { LetterEdit } from '../lib/paRequest'
import { useCopyToClipboard } from '../lib/clipboard'

/**
 * The finished letter: a live preview that follows the form, an optional edit step for final
 * wording, and the copy / PDF exports. Once edited, form changes stop overwriting the text
 * until the prescriber asks to rebuild it.
 */
export function LetterOutput({
  text,
  drug,
  kind,
  incomplete,
  faxCover,
  edit,
  onEdit,
}: {
  /** The generated letter. */
  text: string
  drug: string
  /** "PA request", "appeal letter", ... used in button names and the file name. */
  kind: string
  /** Gaps remain: exports are labeled as drafts. */
  incomplete: boolean
  /** Page-1 fax cover, offered as a PDF option when the plan publishes a fax number. */
  faxCover?: string
  /** The hand-edited text, held by the worksheet so it outlives this component. */
  edit: LetterEdit | null
  onEdit: (edit: LetterEdit | null) => void
}) {
  const edited = edit?.text ?? null
  // The generated text the edit started from: if the form has moved on since, say so.
  const base = edit?.base ?? ''
  const [editing, setEditing] = useState(false)
  const [withCover, setWithCover] = useState(Boolean(faxCover))
  const [pdfError, setPdfError] = useState(false)
  const { copied, copy, reset } = useCopyToClipboard()
  const final = edited ?? text
  const stale = edited !== null && base !== text

  // A changed letter is no longer the copied one. (`reset` is recreated each render.)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => reset(), [final])

  const label = incomplete ? `incomplete draft` : kind
  return (
    <div className="letter-out">
      <div className="letter-out__head">
        <p className="pa-section letter-out__title">{editing ? 'Edit the letter' : 'Letter preview'}</p>
        <button
          type="button"
          className="desk-action"
          aria-pressed={editing}
          onClick={() => {
            if (!editing && edited === null) onEdit({ text, base: text })
            setEditing((e) => !e)
          }}
        >
          {editing ? 'Done editing' : 'Edit text'}
        </button>
      </div>
      {stale ? (
        <p className="letter-out__stale" role="status">
          You edited this text, so changes in the form above are not in it.{' '}
          <button type="button" className="link-btn" onClick={() => { onEdit(null); setEditing(false) }}>
            Rebuild from the form
          </button>
        </p>
      ) : null}
      {editing ? (
        <textarea
          className="appeal-panel__field letter-out__edit"
          rows={18}
          value={final}
          spellCheck
          onChange={(e) => onEdit({ text: e.target.value, base: edit ? edit.base : text })}
          aria-label={`Editable ${kind} for ${drug}`}
        />
      ) : (
        <pre className="pa-builder__letter" tabIndex={0} aria-label={`${kind} preview for ${drug}`}>{final}</pre>
      )}
      <div className="pa-builder__actions">
        <button
          type="button"
          className={`copy-btn${copied ? ' copy-btn--done' : ''}`}
          onClick={() => copy(final)}
          aria-label={`Copy ${label} for ${drug}`}
        >
          <span aria-hidden="true">{copied ? '✓ Copied' : incomplete ? 'Copy incomplete draft' : `Copy ${kind}`}</span>
          <span className="sr-only" aria-live="polite">
            {copied ? 'Copied to clipboard' : ''}
          </span>
        </button>
        <button
          type="button"
          className="copy-btn"
          onClick={() => {
            setPdfError(false)
            const body = withCover && faxCover ? `${faxCover}\f${final}` : final
            downloadLetterPdf(body, `${incomplete ? 'Incomplete draft' : kind} — ${drug}`).catch(() => setPdfError(true))
          }}
          aria-label={`Download ${label} for ${drug} as PDF`}
        >
          {incomplete ? 'Incomplete draft PDF' : 'Download PDF'}
        </button>
        {faxCover ? (
          <label className="pa-toggle letter-out__cover">
            <input type="checkbox" checked={withCover} onChange={(e) => setWithCover(e.target.checked)} />
            <span>Fax cover sheet as page 1</span>
          </label>
        ) : null}
      </div>
      {pdfError ? (
        <p className="appeal-panel__error" role="alert">
          PDF download failed. Check your connection, or copy the text instead.
        </p>
      ) : null}
    </div>
  )
}
