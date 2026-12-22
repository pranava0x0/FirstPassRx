import { Fragment, useMemo, useState } from 'react'
import type { GuideView } from '../lib/formulary'
import { OUTCOME_LABEL, OUTCOME_ORDER, classPeers, type ClassPeer } from '../lib/medicationMap'
import { OUTCOME_SHORT, lc } from './outcomeGlyph'

const SHOWN = 12

/** Lets a long combination name wrap after each slash rather than mid-word. */
const wrappable = (name: string) =>
  name.split('/').map((part, i) => (
    <Fragment key={i}>
      {i > 0 && (
        <>
          /<wbr />
        </>
      )}
      {part}
    </Fragment>
  ))

/** Same columns as the outcome table above it, one row per product. */
function PeerTable({ peers, label, onPick }: { peers: ClassPeer[]; label: string; onPick: (name: string) => void }) {
  return (
    <div className="med-outcomes-wrap">
      <table className="med-outcomes med-outcomes--peers">
        <caption className="sr-only">Plans by outcome for the other products in the class of {label}</caption>
        <thead>
          <tr>
            <th scope="col">Product</th>
            {OUTCOME_ORDER.map((o) => (
              <th key={o} scope="col" title={OUTCOME_LABEL[o]}>
                {OUTCOME_SHORT[o]}
                <span className="sr-only"> ({OUTCOME_LABEL[o]})</span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {peers.map((p) => (
            <tr key={p.key}>
              <th scope="row">
                {p.inCatalog ? (
                  <button type="button" onClick={() => onPick(p.name)}>
                    {wrappable(p.name)}
                  </button>
                ) : (
                  wrappable(p.name)
                )}
              </th>
              {OUTCOME_ORDER.map((o) => (
                <td key={o} aria-label={`${p.name}, ${lc(OUTCOME_LABEL[o])}: ${p.counts[o]} of ${p.plans} plans`}>
                  <span className={`med-outcomes__n med-outcomes__n--${o}`}>{p.counts[o]}</span>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/** The other products in this drug's classes. Computed only once opened: a class can hold 100+ products. */
export function ClassPeers({
  label,
  scopes,
  guides,
  names,
  onPick,
}: {
  label: string
  scopes: readonly string[]
  guides: readonly GuideView[]
  names: readonly string[]
  onPick: (name: string) => void
}) {
  const [open, setOpen] = useState(false)
  const [all, setAll] = useState(false)
  const peers = useMemo(() => (open ? classPeers(label, scopes, guides, names) : null), [open, label, scopes, guides, names])
  return (
    <details className="med-peers" onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>Others in this class</summary>
      {peers &&
        (peers.length ? (
          <>
            <p className="med-note">
              {peers.length} other products, counted over the same {peers[0]!.plans} plans, most plans with no barrier first. A
              plan that does not list a product counts as unconfirmed.
            </p>
            <PeerTable peers={all ? peers : peers.slice(0, SHOWN)} label={label} onPick={onPick} />
            {peers.length > SHOWN && (
              <button type="button" aria-expanded={all} onClick={() => setAll(!all)}>
                {all ? `Show top ${SHOWN}` : `Show all ${peers.length}`}
              </button>
            )}
          </>
        ) : (
          <p className="med-note">No other product is listed in this class.</p>
        ))}
    </details>
  )
}
