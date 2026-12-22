import type { DecisionClock, PaRules, StepTherapyLaw } from '../lib/paRules'
import { COMMERCIAL_NO_RULE, DEEMED_APPROVED_NOTE, DEEMED_GRANTED_NOTE, ERISA_CAVEAT, STEP_GROUNDS_HINT } from '../lib/paRulesCopy'

function Cite({ citation, url }: { citation: string; url: string }) {
  return (
    <a href={url} target="_blank" rel="noopener noreferrer">
      {citation} &#8599;
    </a>
  )
}

/**
 * The plan's decision deadline under the rule that binds it, and for a step barrier the state's
 * step-therapy law. Renders nothing until the rules file loads.
 */
export function PaLawNotes({
  rules,
  clock,
  stepLaw,
  commercial,
  groundsHint = STEP_GROUNDS_HINT,
}: {
  rules: PaRules | null
  /** The clock that applies to this barrier (clockFor): undefined when the plan's rule does not cover it. */
  clock?: DecisionClock
  stepLaw?: StepTherapyLaw
  commercial: boolean
  /** The default points at the worksheet's drugs-tried rows; a view without them passes its own. */
  groundsHint?: string
}) {
  if (!rules) return null
  if (!clock && !commercial && !stepLaw) return null
  return (
    <div className="pa-law">
      {clock ? (
        <p className="pa-builder__clock" data-testid="pa-decision-deadline">
          <b>Decision deadline:</b> {clock.standardDeadline}
          {clock.urgentDeadline ? `; urgent or expedited: ${clock.urgentDeadline}` : ''}
          {clock.emergencySupply ? `; ${clock.emergencySupply}` : ''}. {clock.label}, <Cite citation={clock.citation} url={clock.url} />.
          {clock.startsNote ? ` ${clock.startsNote}` : ''}
          {clock.deemedGranted ? ` ${DEEMED_GRANTED_NOTE}` : ''}
          {clock.condition ? ` ${clock.condition}` : ''}
          {clock.erisaCaveat ? ` ${ERISA_CAVEAT}` : ''}
        </p>
      ) : commercial ? (
        <p className="pa-builder__clock">{COMMERCIAL_NO_RULE}</p>
      ) : null}
      {stepLaw ? (
        <div className="pa-builder__clock" data-testid="pa-step-law">
          {stepLaw.noRepeat ? (
            <p>
              <b>Step already tried:</b> <Cite citation={stepLaw.citation} url={stepLaw.url} />: “{stepLaw.quote}” It
              reaches the required drug, or another in the same pharmacologic class with a similar efficacy and side-effect
              profile or the same mechanism of action, used under this or an earlier plan and stopped for lack of effect,
              an adverse event or a contraindication; document that trial.
              {stepLaw.condition ? ` ${stepLaw.condition}` : ''}
            </p>
          ) : stepLaw.ban ? (
            <p>
              <b>Step-therapy law:</b> <Cite citation={stepLaw.citation} url={stepLaw.url} />: “{stepLaw.quote}”
            </p>
          ) : (
            <>
              <p>
                <b>Step-therapy law:</b> <Cite citation={stepLaw.citation} url={stepLaw.url} />
                {stepLaw.standardDeadline ? `. Deadline: ${stepLaw.standardDeadline}` : ''}
                {stepLaw.urgentDeadline ? `; urgent: ${stepLaw.urgentDeadline}` : ''}.
                {stepLaw.deemedApproved ? ` ${DEEMED_APPROVED_NOTE}` : ''}
                {stepLaw.condition ? ` ${stepLaw.condition}` : ''}
              </p>
              {stepLaw.grounds.length ? (
                <>
                  <p className="pa-law__hint">{groundsHint}</p>
                  <ul className="pa-law__grounds">
                    {stepLaw.grounds.map((g) => (
                      <li key={g}>{g}</li>
                    ))}
                  </ul>
                </>
              ) : null}
            </>
          )}
          {stepLaw.erisaCaveat && !clock?.erisaCaveat ? <p className="pa-law__hint">{ERISA_CAVEAT}</p> : null}
        </div>
      ) : null}
    </div>
  )
}
