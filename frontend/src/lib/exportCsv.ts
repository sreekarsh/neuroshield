import type { RangeKey, Threat } from '@/lib/dashboardData'

export function createThreatCsv(rows: Threat[], range: RangeKey) {
  const header = ['Threat ID', 'Type', 'Source IP', 'Severity', 'AI Confidence', 'Status', 'Detected']
  const lines = [
    header,
    ...rows.map((threat) => [
      threat.id,
      threat.type,
      threat.ip,
      threat.severity,
      `${threat.confidence}%`,
      threat.status,
      threat.time,
    ]),
  ]
  const csv = lines.map((line) => line.map((value) => `"${value}"`).join(',')).join('\n')
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }))
  const link = document.createElement('a')
  link.href = url
  link.download = `neuroshield-threats-${range}.csv`
  link.click()
  URL.revokeObjectURL(url)
}
