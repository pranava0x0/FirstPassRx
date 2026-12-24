import { GlossaryTerm } from './GlossaryTerm'

interface Props {
  brand: string
  payerName: string
  genericBase: string
  /** Singular product noun for this guide, e.g. "inhaler" / "medication". */
  unitNoun: string
}

/** Brand-Over-Generic caution. Rendered only when the plan favours the brand:
 * the generic needs approval, or (some commercial lists) sits on a costlier tier. */
export function BoglBanner({ brand, payerName, genericBase, unitNoun }: Props) {
  return (
    <div className="bogl">
      <span className="bogl__glyph" aria-hidden="true">
        &#9888;
      </span>
      <div>
        <h4>Ask for the brand name</h4>
        <p className="bogl__body">
          For {payerName}, ask for <b>{brand}</b>. The generic {genericBase} {unitNoun} may cost
          more or need extra insurance approval first.
        </p>
        <p className="bogl__subtext">
          {payerName} has a <GlossaryTerm match="BOGL">brand-over-generic rule</GlossaryTerm> for
          this {unitNoun}: the brand is the easier path, even though a generic exists.
        </p>
      </div>
    </div>
  )
}
