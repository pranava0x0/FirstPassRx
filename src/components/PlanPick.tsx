import type { PlanPick } from '../lib/medicationMap'

const SHOWN = 6

const listed = (names: string[]) =>
  names.slice(0, SHOWN).join('; ') + (names.length > SHOWN ? ` and ${names.length - SHOWN} more` : '')

/** "This plan's pick in this class", with a link to that cell in "By plan". */
export function PlanPickLine({ pick, guideId, payerId, classId, where }: { pick: PlanPick | null; guideId: string; payerId: string; classId: string; /** Plan (and class) named for screen readers, so repeated links differ. */ where?: string }) {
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
      {!!pick.otherForm && (
        <p className="med-note">
          {pick.otherForm} more with no PA or step {pick.otherForm === 1 ? 'is' : 'are'} listed in another form or device, not shown here.
        </p>
      )}
      {(!('reason' in pick) || pick.alternatives.length > 0) && <p className="med-note">A different drug, form or device needs a new prescription.</p>}
      <a href={href}>
        Open this class in By plan{where && <span className="sr-only">: {where}</span>}
      </a>
    </div>
  )
}
