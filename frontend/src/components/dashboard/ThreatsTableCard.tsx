import { useMemo, useState } from 'react'
import { type Severity, type Threat } from '@/lib/dashboardData'
import { cn } from '@/lib/utils'

interface Props {
  threats: Threat[]
  title: string
  subtitle: string
  limit?: number
  highlightId?: string | null
  updated?: Date
  onSelect: (threat: Threat) => void
  onExport: (rows: Threat[]) => void
  notify?: (message: string, err?: boolean) => void
  footerNote?: string
  className?: string
}

type SortKey = 'id' | 'type' | 'ip' | 'severity' | 'confidence' | 'status' | 'time'

const COLUMNS: Array<{ key: SortKey; label: string }> = [
  { key: 'id', label: 'THREAT ID' },
  { key: 'type', label: 'TYPE' },
  { key: 'ip', label: 'SOURCE IP' },
  { key: 'severity', label: 'SEVERITY' },
  { key: 'confidence', label: 'AI CONFIDENCE' },
  { key: 'status', label: 'STATUS' },
  { key: 'time', label: 'DETECTED' },
]

const severityClass = (severity: string) => `sev-${severity.toLowerCase()}`
const statusClass = (status: string) => `st-${status.toLowerCase()}`

export default function ThreatsTableCard({
  threats,
  title,
  subtitle,
  limit,
  highlightId,
  updated,
  onSelect,
  onExport,
  notify,
  footerNote,
  className,
}: Props) {
  const [query, setQuery] = useState('')
  const [sevFilter, setSevFilter] = useState<'all' | Severity>('all')
  const [sortKey, setSortKey] = useState<SortKey | null>(null)
  const [sortAsc, setSortAsc] = useState(false)

  const filtered = useMemo(() => {
    const normalized = query.toLowerCase()
    const list = threats.filter((threat) => {
      const matchesQuery = !normalized || `${threat.id} ${threat.type} ${threat.ip}`.toLowerCase().includes(normalized)
      const matchesSeverity = sevFilter === 'all' || threat.severity === sevFilter
      return matchesQuery && matchesSeverity
    })
    if (!sortKey) return list
    return [...list].sort((a, b) => {
      const comparison = String(a[sortKey]).localeCompare(String(b[sortKey]), undefined, { numeric: true })
      return comparison * (sortAsc ? 1 : -1)
    })
  }, [threats, query, sevFilter, sortKey, sortAsc])

  const visible = limit ? filtered.slice(0, limit) : filtered

  const toggleSort = (key: SortKey) => {
    const nextAsc = sortKey === key ? !sortAsc : true
    setSortKey(key)
    setSortAsc(nextAsc)
    notify?.(`Sorted by ${key} ${nextAsc ? 'ascending' : 'descending'}`)
  }

  const updatedLabel = updated
    ? `Updated ${updated.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}`
    : footerNote

  return (
    <div className={cn('card table-card', className)}>
      <div className="card-head relative before:absolute before:inset-x-0 before:top-[-1px] before:h-[2px] before:bg-gradient-to-r from-indigo-500/40 via-indigo-500/20 to-transparent" style={{ flexWrap: 'wrap' }}>
        <div>
          <h3>{title}</h3>
          <p>{subtitle}</p>
        </div>
        <div className="table-tools">
          <label className="search focus-within:border-primary/50 focus-within:ring-2 focus-within:ring-primary/15">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <circle cx="11" cy="11" r="7" />
              <path d="M21 21l-4.3-4.3" />
            </svg>
            <input
              type="text"
              placeholder="Search IP, type, ID…"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </label>
          <button
            type="button"
            className={cn('chip sev-chip', sevFilter === 'all' ? 'active' : '', 'transition-colors')}
            onClick={() => setSevFilter('all')}
          >
            All
          </button>
          {(['Critical', 'High', 'Medium'] as Severity[]).map((severity) => (
            <button
              key={severity}
              type="button"
              className={cn('chip sev-chip', sevFilter === severity ? 'active' : '', 'transition-colors')}
              onClick={() => setSevFilter(severity)}
            >
              {severity}
            </button>
          ))}
          <button className="btn ghost" type="button" onClick={() => onExport(filtered)}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4M7 10l5 5 5-5M12 15V3" />
            </svg>
            Export CSV
          </button>
        </div>
      </div>

      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              {COLUMNS.map((column) => (
                <th
                  key={column.key}
                  className="sortable"
                  onClick={() => toggleSort(column.key)}
                >
                  {column.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {visible.length ? (
              visible.map((threat) => (
                <tr
                  key={threat.id}
                  className={threat.id === highlightId ? 'new-row' : undefined}
                  onClick={() => onSelect(threat)}
                >
                  <td className="mono">{threat.id}</td>
                  <td>
                    <b style={{ fontWeight: 600 }}>{threat.type}</b>
                  </td>
                  <td className="mono">{threat.ip}</td>
                  <td>
                    <span className={`pill ${severityClass(threat.severity)}`}>
                      <i />
                      {threat.severity}
                    </span>
                  </td>
                  <td>
                    <span className="conf">
                      <span className="conf-bar">
                        <i style={{ width: `${threat.confidence}%` }} />
                      </span>
                      <b>{threat.confidence}%</b>
                    </span>
                  </td>
                  <td>
                    <span className={`pill ${statusClass(threat.status)}`}>{threat.status}</span>
                  </td>
                  <td style={{ color: 'var(--muted)' }}>{threat.time}</td>
                </tr>
              ))
            ) : (
              <tr className="empty-row">
                <td colSpan={7}>No threats match your filters. Try clearing the search.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="table-foot">
        <span>
          Showing {visible.length} of {filtered.length} threats
        </span>
        {updatedLabel && <span>{updatedLabel}</span>}
      </div>
    </div>
  )
}
