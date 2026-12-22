import { useMemo, useState } from 'react'
import type { GuideView } from '../lib/formulary'
import { OUTCOME_LABEL, OUTCOME_ORDER, classPeers, type ClassPeer } from '../lib/medicationMap'
import { OUTCOME_GLYPH } from './outcomeGlyph'

const SHOWN = 12

function Counts({ peer }: { peer: ClassPeer }) {
  return (
    <span className="med-counts">
      {OUTCOME_ORDER.filter((o) => peer.counts[o] > 0).map((o) => (
        <span key={o}>
          <span aria-hidden="true">{OUTCOME_GLYPH[o]}</span> {OUTCOME_LABEL[o]}: {peer.counts[o]} of {peer.plans} plans
        </span>
      ))}
    </span>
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
            <ul>
              {(all ? peers : peers.slice(0, SHOWN)).map((p) => (
                <li key={p.key}>
                  {p.inCatalog ? (
                    <button type="button" onClick={() => onPick(p.name)}>
                      <strong>{p.name}</strong>
                      <Counts peer={p} />
                    </button>
                  ) : (
                    <p>
                      <strong>{p.name}</strong>
                      <Counts peer={p} />
                    </p>
                  )}
                </li>
              ))}
            </ul>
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
