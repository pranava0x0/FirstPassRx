import type { PlanPick } from '../lib/medicationMap'

const SHOWN = 6

const listed = (names: string[]) =>
  names.slice(0, SHOWN).join('; ') + (names.length > SHOWN ? ` and ${names.length - SHOWN} more` : '')

/** "This plan's pick in this class", with a link to that cell in "By plan". */
export function PlanPickLine({ pick, guideId, payerId, classId }: { pick: PlanPick | null; guideId: string; payerId: string; classId: string }) {
  if (!pick) return null
  const href = '?' + new URLSearchParams({ guide: guideId, plan: payerId, class: classId }).toString()
  return (
    <div className="med-pick">
      {'reason' in pick ? (
        <>
          <p>{pick.reason}</p>
          {pick.alternatives.length > 0 && <p className="med-note">Listed with no barrier: {listed(pick.alternatives)}</p>}
        </>
      ) : (
        <>
          <p>
            <strong>This plan’s pick in this class:</strong> {pick.name}
            {pick.tier && <> · {pick.tier}</>}
          </p>
          {pick.restriction && <p className="med-note">{pick.restriction}</p>}
          {pick.alternatives.length > 0 && (
            <p className="med-note">
              Also listed with no PA or step: {listed(pick.alternatives)}
            </p>
          )}
        </>
      )}
      <a href={href}>Open this class in By plan</a>
    </div>
  )
}
