function formatNumber(value, digits) {
  return new Intl.NumberFormat('tr-TR', { maximumFractionDigits: digits }).format(value)
}

// 0.0213 -> "%2,1", 0.0006 -> "%0,06"
export function formatProbability(probability, precise = false) {
  const value = probability * 100
  if (value > 0 && value < 0.01) return "%0,01'den az"
  return `%${formatNumber(value, precise || value < 1 ? 2 : 1)}`
}

function formatTimes(ratio) {
  if (ratio >= 100) {
    const magnitude = 10 ** (Math.floor(Math.log10(ratio)) - 1)
    return formatNumber(Math.round(ratio / magnitude) * magnitude, 0)
  }
  return formatNumber(ratio, ratio >= 10 ? 0 : 1)
}

// Olasılık, test dönemindeki ortalama hücre-gün yangın oranıyla karşılaştırılır.
export function describeRatio(probability, average) {
  if (!average) return null
  const ratio = probability / average
  if (ratio >= 1.5) return `Türkiye ortalamasının ${formatTimes(ratio)} katı`
  if (ratio > 1 / 1.5) return 'Türkiye ortalaması civarında'
  return `Türkiye ortalamasından ${formatTimes(1 / ratio)} kat düşük`
}

// 231 / 8107 -> "en riskli %3", 6214 / 8107 -> "en az riskli %24"
export function describeDailyRank(rank, total) {
  const topShare = (rank / total) * 100
  if (topShare <= 50) return `en riskli %${Math.max(1, Math.ceil(topShare))}`
  return `en az riskli %${Math.max(1, Math.ceil(((total - rank + 1) / total) * 100))}`
}

export function formatCount(value) {
  return formatNumber(value, 0)
}

// Zaten 0-100 olan payları yazar: 82.6 -> "%82,6"
export function formatShare(value) {
  return `%${formatNumber(value, 1)}`
}
