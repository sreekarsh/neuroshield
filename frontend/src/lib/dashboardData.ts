export type RangeKey = '24h' | '7d' | '30d'
export type Severity = 'Critical' | 'High' | 'Medium' | 'Low'
export type ThreatStatus = 'Investigating' | 'Blocked' | 'Monitoring' | 'Resolved'
export type NetMode = 'all' | 'normal' | 'malicious'

export interface DistributionEntry {
  name: string
  fraction: number
  color: string
}

export interface RangeData {
  total: number
  malicious: number
  active: number
  critical: number
  resolved: number
  dNormal: string
  dMal: string
  dActive: string
  netPoints: number
  netLabel: string
  peakLabel: string
  dist: DistributionEntry[]
  seed: number
}

export interface Feature {
  name: string
  value: number
  color: string
}

export interface Threat {
  id: string
  type: string
  ip: string
  severity: Severity
  confidence: number
  status: ThreatStatus
  time: string
  feats: Feature[]
}

export interface NetPoint {
  normal: number
  mal: number
}

export interface NetSeries {
  points: NetPoint[]
  labels: string[]
  peakLabel: string
  subLabel: string
}

export interface DonutSlice {
  name: string
  pct: number
  cnt: number
  color: string
}

export interface PlatformUser {
  name: string
  email: string
  role: 'Admin' | 'Analyst' | 'Viewer'
  status: 'Active' | 'Invited' | 'Suspended'
  lastLogin: string
  sessions: number
  risk: 'Low' | 'Medium' | 'High'
  twofa: boolean
  ini: string
}

export const RANGES: Record<RangeKey, RangeData> = {
  '24h': {
    total: 12847,
    malicious: 127,
    active: 12,
    critical: 4,
    resolved: 115,
    dNormal: '+3.2%',
    dMal: '+12.4%',
    dActive: '+2',
    netPoints: 24,
    netLabel: 'per hour',
    peakLabel: 'Peak traffic 14:00',
    dist: [
      { name: 'DoS Attacks', fraction: 0.45, color: '#22D3EE' },
      { name: 'Brute Force', fraction: 0.32, color: '#A78BFA' },
      { name: 'Reconnaissance', fraction: 0.18, color: '#F59E0B' },
      { name: 'Other', fraction: 0.05, color: '#64748B' },
    ],
    seed: 11,
  },
  '7d': {
    total: 86412,
    malicious: 863,
    active: 34,
    critical: 11,
    resolved: 829,
    dNormal: '+1.8%',
    dMal: '+6.1%',
    dActive: '+5',
    netPoints: 28,
    netLabel: 'per 6 hours',
    peakLabel: 'Peak traffic Thu 02:00',
    dist: [
      { name: 'DoS Attacks', fraction: 0.41, color: '#22D3EE' },
      { name: 'Brute Force', fraction: 0.29, color: '#A78BFA' },
      { name: 'Reconnaissance', fraction: 0.22, color: '#F59E0B' },
      { name: 'Other', fraction: 0.08, color: '#64748B' },
    ],
    seed: 42,
  },
  '30d': {
    total: 342891,
    malicious: 3104,
    active: 58,
    critical: 23,
    resolved: 3046,
    dNormal: '+4.6%',
    dMal: '-2.3%',
    dActive: '+9',
    netPoints: 30,
    netLabel: 'per day',
    peakLabel: 'Peak traffic Nov 18',
    dist: [
      { name: 'DoS Attacks', fraction: 0.38, color: '#22D3EE' },
      { name: 'Brute Force', fraction: 0.31, color: '#A78BFA' },
      { name: 'Reconnaissance', fraction: 0.21, color: '#F59E0B' },
      { name: 'Other', fraction: 0.10, color: '#64748B' },
    ],
    seed: 97,
  },
}

const THREAT_POOL: Array<[string, string, Severity, number, ThreatStatus, string]> = [
  ['DoS Attack', '185.220.101.47', 'Critical', 97, 'Investigating', '18 min ago'],
  ['Brute Force', '91.203.66.14', 'High', 94, 'Blocked', '42 min ago'],
  ['Port Reconnaissance', '103.75.190.88', 'Medium', 88, 'Monitoring', '1 h ago'],
  ['Credential Stuffing', '45.155.204.9', 'High', 92, 'Investigating', '1 h ago'],
  ['DDoS Flood', '193.32.162.71', 'Critical', 98, 'Blocked', '2 h ago'],
  ['SQL Injection Attempt', '77.247.181.30', 'High', 91, 'Monitoring', '2 h ago'],
  ['Anomalous DNS Tunneling', '168.119.214.55', 'Medium', 85, 'Monitoring', '3 h ago'],
  ['Privilege Escalation', '212.47.239.104', 'Critical', 96, 'Investigating', '3 h ago'],
  ['Malware C2 Beacon', '89.234.157.201', 'Critical', 95, 'Blocked', '4 h ago'],
  ['Slowloris Attack', '64.74.98.112', 'Medium', 83, 'Resolved', '5 h ago'],
  ['SSH Password Spray', '118.193.44.77', 'High', 90, 'Resolved', '6 h ago'],
  ['API Rate Abuse', '203.0.113.44', 'Low', 78, 'Resolved', '7 h ago'],
]

export const USERS: PlatformUser[] = [
  { name: 'Sarah Mitchell', email: 's.mitchell@client.com', role: 'Admin', status: 'Active', lastLogin: '12 min ago', sessions: 3, risk: 'Low', twofa: true, ini: 'SM' },
  { name: 'James Carter', email: 'j.carter@client.com', role: 'Analyst', status: 'Active', lastLogin: '28 min ago', sessions: 2, risk: 'Low', twofa: true, ini: 'JC' },
  { name: 'Priya Nair', email: 'p.nair@client.com', role: 'Analyst', status: 'Active', lastLogin: '1 h ago', sessions: 4, risk: 'Low', twofa: true, ini: 'PN' },
  { name: 'David Osei', email: 'd.osei@client.com', role: 'Admin', status: 'Active', lastLogin: '2 h ago', sessions: 1, risk: 'Medium', twofa: true, ini: 'DO' },
  { name: 'Lena Hoffmann', email: 'l.hoffmann@client.com', role: 'Analyst', status: 'Invited', lastLogin: '—', sessions: 0, risk: 'Low', twofa: false, ini: 'LH' },
  { name: 'Marcus Webb', email: 'm.webb@client.com', role: 'Viewer', status: 'Active', lastLogin: '3 h ago', sessions: 2, risk: 'Low', twofa: true, ini: 'MW' },
  { name: 'Aisha Khan', email: 'a.khan@client.com', role: 'Analyst', status: 'Suspended', lastLogin: '2 d ago', sessions: 0, risk: 'High', twofa: false, ini: 'AK' },
  { name: 'Tom Becker', email: 't.becker@client.com', role: 'Viewer', status: 'Active', lastLogin: '5 h ago', sessions: 1, risk: 'Medium', twofa: true, ini: 'TB' },
]

export function mulberry(seed: number): () => number {
  return function () {
    seed |= 0
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function formatNum(n: number): string {
  return n.toLocaleString('en-US')
}

export function cloneRange(range: RangeKey): RangeData {
  const data = RANGES[range]
  return { ...data, dist: data.dist.map((entry) => ({ ...entry })) }
}

export function makeFeats(type: string, rnd: () => number): Feature[] {
  const palettes: Record<string, Array<[string, number, string]>> = {
    'DoS Attack': [
      ['Request rate', 96, '#F87171'],
      ['Packet volume', 91, '#FB923C'],
      ['Source diversity', 74, '#F59E0B'],
      ['Payload entropy', 58, '#A78BFA'],
      ['Geo anomaly', 44, '#22D3EE'],
    ],
    'Brute Force': [
      ['Failed logins', 95, '#F87171'],
      ['Login velocity', 89, '#FB923C'],
      ['Password pattern', 81, '#F59E0B'],
      ['Device change', 63, '#A78BFA'],
      ['Time-of-day anomaly', 52, '#22D3EE'],
    ],
  }
  const base =
    palettes[type] ?? [
      ['Traffic volume', 86, '#FB923C'],
      ['Behavioral deviation', 80, '#F59E0B'],
      ['Known IOC match', 68, '#A78BFA'],
      ['Payload entropy', 61, '#22D3EE'],
      ['Geo anomaly', 47, '#60A5FA'],
    ]
  return base.map(([name, value, color]) => ({
    name,
    value: Math.max(20, Math.min(99, value + Math.round((rnd() - 0.5) * 8))),
    color,
  }))
}

export function explainFor(threat: Threat): string {
  const map: Record<string, string> = {
    'DoS Attack': `Traffic from ${threat.ip} reached <b>14,200 requests/minute</b> — 38× the baseline for this source — with SYN packets dominating the flow. The pattern matches volumetric exhaustion: legitimate clients are being starved while the flood sustains.`,
    'Brute Force': `<b>312 failed login attempts</b> against 14 accounts in 9 minutes from ${threat.ip}, using a rotating user-agent list. No successful authentication followed, but the velocity and targeting are consistent with credential guessing.`,
    'Port Reconnaissance': `A sequential sweep of <b>1,024 ports</b> from ${threat.ip} in under 4 minutes, with banner-grabbing probes on open services. This fingerprinting behaviour typically precedes a targeted exploit attempt.`,
  }
  return (
    map[threat.type] ??
    `The behaviour from ${threat.ip} deviates sharply from its 30-day baseline across volume, timing and payload structure. Combined, these signals match a known ${threat.type.toLowerCase()} pattern with high confidence.`
  )
}

export function buildThreats(range: RangeKey): Threat[] {
  const rnd = mulberry(RANGES[range].seed * 7 + 3)
  return THREAT_POOL.map(([type, ip, severity, confidence, status, time], index) => ({
    id: `THR-${String(2400 + index * 7 + Math.floor(rnd() * 5)).padStart(4, '0')}`,
    type,
    ip,
    severity,
    confidence: Math.min(99, Math.max(72, confidence + Math.round((rnd() - 0.5) * 4))),
    status,
    time,
    feats: makeFeats(type, rnd),
  }))
}

export function buildLiveThreat(id: number): Threat {
  const rnd = Math.random
  const [type, ip, severity, confidence] = THREAT_POOL[Math.floor(rnd() * THREAT_POOL.length)]
  return {
    id: `THR-${id}`,
    type,
    ip,
    severity,
    confidence,
    status: 'Investigating',
    time: 'just now',
    feats: makeFeats(type, rnd),
  }
}

export function buildNetworkData(range: RangeKey): NetSeries {
  const data = RANGES[range]
  const rnd = mulberry(data.seed * 31)
  const count = data.netPoints
  const base = data.total / count
  const points: NetPoint[] = []
  const labels: string[] = []

  for (let i = 0; i < count; i += 1) {
    const wave = 1 + 0.35 * Math.sin((i / count) * Math.PI * 2.2) + (rnd() - 0.5) * 0.22
    const dayFactor = range === '24h' ? 0.55 + 0.65 * Math.max(0, Math.sin((i / 24) * Math.PI)) : 1
    const normal = Math.max(40, Math.round(base * wave * dayFactor * 0.985))
    const mal = Math.max(
      2,
      Math.round(normal * (data.malicious / data.total) * (1.6 + rnd() * 2.2) * (i % 7 === 3 ? 2.1 : 1)),
    )
    points.push({ normal, mal })
    labels.push(
      range === '24h'
        ? `${String(i).padStart(2, '0')}:00`
        : range === '7d'
          ? `Day ${1 + Math.floor(i / 4)} · ${(i % 4) * 6}:00`
          : `Day ${i + 1}`,
    )
  }

  return {
    points,
    labels,
    peakLabel: data.peakLabel,
    subLabel: `Events analyzed ${data.netLabel}`,
  }
}

export function donutSlices(data: RangeData): DonutSlice[] {
  const total = data.malicious
  let acc = 0
  return data.dist.map((entry, index) => {
    const cnt = index === data.dist.length - 1 ? total - acc : Math.round(total * entry.fraction)
    acc += cnt
    return {
      name: entry.name,
      pct: total > 0 ? Math.round((cnt / total) * 100) : 0,
      cnt,
      color: entry.color,
    }
  })
}
