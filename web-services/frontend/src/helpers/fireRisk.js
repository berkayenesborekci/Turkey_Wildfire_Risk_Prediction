// Seviyeler backend'deki yüzdelik sınırlarından gelir: doğrulama yılındaki (2024) tüm
// hücre-günlerin en riskli %1'i "Çok yüksek", sonraki %4'ü "Yüksek", sonraki %15'i "Orta".
export const RISK_LEVELS = [
  { limit: 25, label: 'Düşük', color: '#24a66a', note: "Yılın kare-günlerinin %80'i bu seviyede" },
  { limit: 50, label: 'Orta', color: '#e0a21a', note: "Yılın en riskli %20'lik kare-günleri içinde" },
  { limit: 75, label: 'Yüksek', color: '#e5762f', note: "Yılın en riskli %5'lik kare-günleri içinde" },
  { limit: 101, label: 'Çok yüksek', color: '#e54832', note: "Yılın en riskli %1'lik kare-günleri içinde" },
]

export function getRiskLevel(score) {
  return RISK_LEVELS.find((level) => score < level.limit) ?? RISK_LEVELS[RISK_LEVELS.length - 1]
}
