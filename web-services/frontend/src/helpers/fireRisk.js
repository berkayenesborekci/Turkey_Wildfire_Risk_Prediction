const RISK_LEVELS = [
  { limit: 25, label: 'Düşük', color: '#24a66a' },
  { limit: 50, label: 'Orta', color: '#e0a21a' },
  { limit: 75, label: 'Yüksek', color: '#e5762f' },
  { limit: 101, label: 'Çok yüksek', color: '#e54832' },
]

export function getRiskLevel(score) {
  return RISK_LEVELS.find((level) => score < level.limit) ?? RISK_LEVELS[RISK_LEVELS.length - 1]
}
