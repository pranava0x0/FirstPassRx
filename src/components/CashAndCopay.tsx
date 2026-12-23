import { brandCash, cashNote, costPlusPrice, costPlusUrl, goodRxPrice, goodRxUrl, hasCashLinkRule, pricesCapturedAt } from '../lib/cash'
import { copayProgramFor } from '../lib/copayPrograms'

const money = (n: number) => '$' + n.toLocaleString('en-US', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 })

type CashRow = { vendor: string; price: string; quantity: string; date: string | null; url: string; note?: string | null }

/** The price rows for these listings. */
function listingRows(labels: string[]): Map<string, CashRow> {
  // Cash prices key on the drug name; different labels can resolve to the same rule, so
  // de-duplicate by what is shown.
  const rows = new Map<string, CashRow>()
  for (const label of labels) {
    if (!hasCashLinkRule(label)) continue
    // The label is also the strength: one that names another strength gets that strength's price or none.
    const g = goodRxPrice(label, label)
    const c = costPlusPrice(label, label)
    const captured = pricesCapturedAt(label)
    if (g) rows.set(`g${g.price}${g.quantity}`, { vendor: 'GoodRx', price: money(g.price), quantity: g.quantity, date: g.capturedAt ?? captured, url: goodRxUrl(label, label), note: g.quantity === goodRxPrice(label)?.quantity ? cashNote(label) : null })
    const cpUrl = costPlusUrl(label, label)
    if (c && cpUrl) rows.set(`c${c.price}${c.quantity}`, { vendor: 'Cost Plus Drugs', price: money(c.price), quantity: c.quantity, date: c.capturedAt ?? captured, url: cpUrl })
  }
  return rows
}

function PriceList({ rows }: { rows: Map<string, CashRow> }) {
  return (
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
  )
}

/** The brand's own captured price, or a link to the brand with no price. Never the generic's. */
function BrandPrice({ brand }: { brand: string }) {
  const cash = brandCash(brand)
  if (cash.goodRx)
    return (
      <PriceList
        rows={new Map([['g', { vendor: 'GoodRx', price: money(cash.goodRx.price), quantity: cash.goodRx.quantity, date: cash.goodRx.capturedAt ?? cash.capturedAt, url: cash.goodRxHref, note: cashNote(brand) }]])}
      />
    )
  return (
    <p className="med-note">
      No captured cash price for brand {brand}.{' '}
      <a href={cash.goodRxHref} target="_blank" rel="noopener noreferrer">
        Check the brand on GoodRx ↗
      </a>
    </p>
  )
}

/**
 * `brand`: a plan requires this product as the brand. Alone, only the brand's own price may show. With
 * `brandPlans`, other plans do not require it: their listings' prices show, then the brand's, saying which
 * plans it binds (see cashScope).
 */
export function CashBlock({ labels, brand, brandPlans }: { labels: string[]; brand?: string; brandPlans?: string[] }) {
  const open = !brand || !!brandPlans
  const rows = listingRows(open ? labels : [])
  return (
    <div className="med-cash">
      <h4>Cash price, without insurance</h4>
      {open && (rows.size ? <PriceList rows={rows} /> : <p className="med-note">No captured cash price for these listings.</p>)}
      {brand && brandPlans && (
        <p className="med-note">
          {brandPlans.join(', ')} {brandPlans.length === 1 ? 'requires' : 'require'} brand {brand}, not its generic. For a fill on{' '}
          {brandPlans.length === 1 ? 'that plan' : 'those plans'}, use the brand price.
        </p>
      )}
      {brand && <BrandPrice brand={brand} />}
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
