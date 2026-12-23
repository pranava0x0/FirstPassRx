import { brandCash, cashNote, costPlusPrice, costPlusUrl, goodRxPrice, goodRxUrl, hasCashLinkRule, pricesCapturedAt } from '../lib/cash'
import { copayProgramFor } from '../lib/copayPrograms'

const money = (n: number) => '$' + n.toLocaleString('en-US', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 })

/** `brand`: a plan requires this product as the brand, so only the brand's own price may show. */
export function CashBlock({ labels, brand }: { labels: string[]; brand?: string }) {
  // Cash prices key on the drug name; different labels can resolve to the same rule, so
  // de-duplicate by what is shown.
  const rows = new Map<string, { vendor: string; price: string; quantity: string; date: string | null; url: string; note?: string | null }>()
  const brandOnly = brand ? brandCash(brand) : null
  if (brand && brandOnly?.goodRx) rows.set('g', { vendor: 'GoodRx', price: money(brandOnly.goodRx.price), quantity: brandOnly.goodRx.quantity, date: brandOnly.goodRx.capturedAt ?? brandOnly.capturedAt, url: brandOnly.goodRxHref, note: cashNote(brand) })
  for (const label of brand ? [] : labels) {
    if (!hasCashLinkRule(label)) continue
    // The label is also the strength: one that names another strength gets that strength's price or none.
    const g = goodRxPrice(label, label)
    const c = costPlusPrice(label, label)
    const captured = pricesCapturedAt(label)
    if (g) rows.set(`g${g.price}${g.quantity}`, { vendor: 'GoodRx', price: money(g.price), quantity: g.quantity, date: g.capturedAt ?? captured, url: goodRxUrl(label, label), note: g.quantity === goodRxPrice(label)?.quantity ? cashNote(label) : null })
    const cpUrl = costPlusUrl(label, label)
    if (c && cpUrl) rows.set(`c${c.price}${c.quantity}`, { vendor: 'Cost Plus Drugs', price: money(c.price), quantity: c.quantity, date: c.capturedAt ?? captured, url: cpUrl })
  }
  return (
    <div className="med-cash">
      <h4>Cash price, without insurance</h4>
      {rows.size ? (
        <ul>
          {[...rows.values()].map((r) => (
            <li key={r.vendor + r.price + r.quantity}>
              <a href={r.url} target="_blank" rel="noopener noreferrer">
                {r.vendor}: <span className="mono">{r.price}</span> for {r.quantity} ↗
              </a>{' '}
              <span className="med-note">as of {r.date ?? 'unknown date'}; live price may differ.{r.note && ' ' + r.note}</span>
            </li>
          ))}
        </ul>
      ) : brandOnly ? (
        <p className="med-note">
          No captured cash price for brand {brand}.{' '}
          <a href={brandOnly.goodRxHref} target="_blank" rel="noopener noreferrer">
            Check the brand on GoodRx ↗
          </a>
        </p>
      ) : (
        <p className="med-note">No captured cash price for these listings.</p>
      )}
    </div>
  )
}

/** The manufacturer's copay card for this drug, if we hold one. `note` says when no commercial plan is in view. */
export function CopayBlock({ label, note }: { label: string; note: string }) {
  const copay = copayProgramFor(label)
  if (!copay) return null
  return (
    <div className="med-cash">
      <h4>Manufacturer copay card</h4>
      <p>
        <a href={copay.url} target="_blank" rel="noopener noreferrer">
          {copay.name} ↗
        </a>
        {note}
      </p>
      <p className="med-note">
        {copay.terms} Per{' '}
        <a href={copay.sourceUrl} target="_blank" rel="noopener noreferrer">
          {copay.sourceLabel} ↗
        </a>
        , read {copay.capturedAt}.
      </p>
    </div>
  )
}
