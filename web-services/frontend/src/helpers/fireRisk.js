const RISK_LEVELS = [
  { limit: 25, label: 'Düşük', color: '#24a66a' },
  { limit: 50, label: 'Orta', color: '#e0a21a' },
  { limit: 75, label: 'Yüksek', color: '#e5762f' },
  { limit: 101, label: 'Çok yüksek', color: '#e54832' },
]

function scale(value, min, max) {
  if (!Number.isFinite(value)) return 0
  return Math.max(0, Math.min(1, (value - min) / (max - min)))
}

// Hava koşullarından kaba bir yangın riski üretir: sıcaklık ve rüzgâr riski
// artırır, nem ve yağış düşürür.
export function calculateFireRisk(weather) {
  if (!weather) return null

  const heat = scale(weather.temperature, 5, 38)
  const dryness = 1 - scale(weather.humidity, 15, 80)
  const wind = scale(weather.windSpeed, 2, 45)
  const rainDamping = 1 - scale(weather.precipitation, 0, 5)

  const score = (0.35 * heat + 0.35 * dryness + 0.3 * wind) * rainDamping
  return Math.round(score * 100)
}

export function getRiskLevel(score) {
  return RISK_LEVELS.find((level) => score < level.limit) ?? RISK_LEVELS[RISK_LEVELS.length - 1]
}
