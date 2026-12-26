import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { getDefaultGuideView, GuideProvider } from './formulary'
import { preferredLabel } from './medicationEntries.mjs'
import { cellFor, outcomeOf, planPick } from './medicationMap'
import { coverageUnconfirmed } from './paRequest'
import { pickStatus } from './stateView'
import { ResultCard } from '../components/ResultCard'
import type { FormularyRecord } from '../types/formulary'
const guide=getDefaultGuideView()
const base=guide.getRecord('masshealth','saba')!
const incomplete: FormularyRecord={...base,verification:'partial',sourceCompleteness:{status:'unverified',reason:'The source collection is unreconciled; missing entries are unknown.',sourceIds:base.sourceIds}}
describe('source completeness is separate from specific source-backed listings',()=>{
  it('makes an absent product unknown in the shared comparison/map status',()=>{
    const cell=cellFor(guide,incomplete,base.classId,'not-a-known-drug')
    expect(cell.status).toBe('unknown')
    expect(cell.restriction).toMatch(/unreconciled/)
    expect(outcomeOf(cell.status)).toBe('unconfirmed')
  })
  it('keeps a known listing while withholding a class-wide negative',()=>{
    expect(cellFor(guide,incomplete,base.classId,preferredLabel(base.preferredAgent)).status).toBe('preferred')
    const reference={...incomplete,noCoveredAgent:true}
    expect(coverageUnconfirmed(reference)).toBe(true)
    expect(pickStatus(guide,reference)).toBe('unknown')
    expect(planPick(reference)).toMatchObject({reason:incomplete.sourceCompleteness!.reason})
  })
  it('never says no drug is covered from an unreconciled collection',()=>{
    render(<GuideProvider value={guide}><ResultCard record={{...incomplete,noCoveredAgent:true}} payer={guide.payers[0]!} panelId="coverage" labelId="title" /></GuideProvider>)
    expect(screen.getByRole('heading',{name:'Collected list is incomplete'})).toBeVisible()
    expect(screen.queryByText(/no drug in this class is covered/i)).not.toBeInTheDocument()
  })
})
