function pad(value) {
  return String(value).padStart(2, '0')
}

function isLeapYear(year) {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0
}

// Model geriye dönük çalıştığı için bugünün tahmini yok. Dönem içinde bugünün takvim
// gününe denk gelen en son tarih seçilir (örneğin 2 Aralık 2026 için 2 Aralık 2025),
// böylece kışın yaz gününün riski gösterilmez.
export function defaultModelDate(first, last, today = new Date()) {
  if (!first || !last) return ''

  const month = today.getMonth() + 1
  const day = today.getDate()
  for (let year = Number(last.slice(0, 4)); year >= Number(first.slice(0, 4)); year -= 1) {
    const safeDay = month === 2 && day === 29 && !isLeapYear(year) ? 28 : day
    const candidate = `${year}-${pad(month)}-${pad(safeDay)}`
    if (candidate >= first && candidate <= last) return candidate
  }
  return last
}

const DATE_FORMAT = new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' })

export function formatModelDate(date) {
  if (!date) return ''
  const [year, month, day] = date.split('-').map(Number)
  return DATE_FORMAT.format(new Date(year, month - 1, day))
}
