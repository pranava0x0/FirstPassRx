import { medMapCsv, medMapCsvName } from '../lib/medMapCsv'
import type { MedMap } from '../lib/medicationMap'

export function DownloadCsv({ map }: { map: MedMap }) {
  function download() {
    const url = URL.createObjectURL(new Blob([medMapCsv(map)], { type: 'text/csv;charset=utf-8' }))
    const a = document.createElement('a')
    a.href = url
    a.download = medMapCsvName(map)
    document.body.appendChild(a)
    a.click()
    a.remove()
    URL.revokeObjectURL(url)
  }
  return (
    <p>
      <button type="button" onClick={download}>
        Download CSV
      </button>{' '}
      <span className="med-note">One row per plan and class.</span>
    </p>
  )
}
