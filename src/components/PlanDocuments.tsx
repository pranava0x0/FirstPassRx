import { useMemo } from 'react'
import { OUTCOME_LABEL, OUTCOME_ORDER, planDocuments, type MedMap } from '../lib/medicationMap'
import { OUTCOME_GLYPH } from './outcomeGlyph'

export function PlanDocuments({ map }: { map: MedMap }) {
  const rows = useMemo(() => planDocuments(map), [map])
  if (!rows.length) return null
  return (
    <details className="med-docs">
      <summary>National and multi-state lists ({rows.length})</summary>
      <p className="med-note">Plans in our data that are read from one document in two or more states.</p>
      <ul>
        {rows.map((d) => (
          <li key={d.url}>
            <p>
              <a href={d.url} target="_blank" rel="noopener noreferrer">
                {d.name} ↗
              </a>
            </p>
            <p className="med-note">
              {d.states.length} states: {d.states.join(', ')}
            </p>
            <p className="med-counts">
              {OUTCOME_ORDER.filter((o) => d.counts[o] > 0).map((o) => (
                <span key={o}>
                  <span aria-hidden="true">{OUTCOME_GLYPH[o]}</span> {OUTCOME_LABEL[o]}: {d.counts[o]} of {d.plans} plans
                </span>
              ))}
            </p>
          </li>
        ))}
      </ul>
    </details>
  )
}
