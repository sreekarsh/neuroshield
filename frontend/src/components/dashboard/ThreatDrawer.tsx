import { useEffect } from 'react'
import { explainFor, type Threat } from '@/lib/dashboardData'

interface Props {
  threat: Threat | null
  onClose: () => void
  onBlock: (threat: Threat) => void
  onResolve: (threat: Threat) => void
}

const severityClass = (severity: string) => `sev-${severity.toLowerCase()}`
const statusClass = (status: string) => `st-${status.toLowerCase()}`

function geolocation(ip: string) {
  if (ip.startsWith('185.')) return 'Netherlands · Amsterdam'
  if (ip.startsWith('91.')) return 'Germany · Frankfurt'
  return 'Unknown · VPN exit'
}

export default function ThreatDrawer({ threat, onClose, onBlock, onResolve }: Props) {
  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', handleKey)
    return () => document.removeEventListener('keydown', handleKey)
  }, [onClose])

  return (
    <>
      <div className={`overlay ${threat ? 'open' : ''}`} onClick={onClose} />
      <aside className={`drawer ${threat ? 'open' : ''}`} aria-label="Threat details">
        {threat && (
          <>
            <div className="drawer-head">
              <div>
                <h2>{threat.type}</h2>
                <p>
                  {threat.id} · detected {threat.time} · source {threat.ip}
                </p>
              </div>
              <button className="icon-btn" type="button" aria-label="Close" onClick={onClose}>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                  <path d="M18 6L6 18M6 6l12 12" />
                </svg>
              </button>
            </div>

            <div style={{ display: 'flex', gap: 8, marginBottom: 16, flexWrap: 'wrap' }}>
              <span className={`pill ${severityClass(threat.severity)}`}>
                <i />
                {threat.severity} severity
              </span>
              <span className={`pill ${statusClass(threat.status)}`}>{threat.status}</span>
              <span className="pill" style={{ background: 'rgba(34,211,238,.12)', color: '#67E8F9' }}>
                AI confidence {threat.confidence}%
              </span>
            </div>

            <div className="kv">
              <div>
                <small>THREAT ID</small>
                <b className="mono">{threat.id}</b>
              </div>
              <div>
                <small>SOURCE IP</small>
                <b className="mono">{threat.ip}</b>
              </div>
              <div>
                <small>ATTACK TYPE</small>
                <b>{threat.type}</b>
              </div>
              <div>
                <small>GEOLOCATION</small>
                <b>{geolocation(threat.ip)}</b>
              </div>
            </div>

            <h4>WHY THE AI FLAGGED THIS</h4>
            <div>
              {threat.feats.map((feature) => (
                <div className="feat" key={feature.name}>
                  <span style={{ color: 'var(--muted)' }}>{feature.name}</span>
                  <span className="bar">
                    <i style={{ width: `${feature.value}%`, background: feature.color }} />
                  </span>
                  <span className="v">{feature.value}%</span>
                </div>
              ))}
            </div>

            <h4>EXPLANATION</h4>
            <div className="ai-box" dangerouslySetInnerHTML={{ __html: explainFor(threat) }} />

            <div className="actions">
              <button className="btn" type="button" onClick={() => onBlock(threat)}>
                Block Source IP
              </button>
              <button className="btn ghost" type="button" onClick={() => onResolve(threat)}>
                Mark Resolved
              </button>
            </div>
          </>
        )}
      </aside>
    </>
  )
}
