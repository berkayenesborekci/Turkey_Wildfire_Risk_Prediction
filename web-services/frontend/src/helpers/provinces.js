import provinceGeoJson from '../assets/tr.json'
import { buildPolygons, getLeafletBounds } from './geometry'

// tr.json'daki adlar eksik/yanlış yazılmış (ör. "K. Maras", "Zinguldak"), bu yüzden
// gösterim adlarını plaka koduna göre tutuyoruz.
const PROVINCE_NAMES = {
  TR01: 'Adana', TR02: 'Adıyaman', TR03: 'Afyonkarahisar', TR04: 'Ağrı', TR05: 'Amasya',
  TR06: 'Ankara', TR07: 'Antalya', TR08: 'Artvin', TR09: 'Aydın', TR10: 'Balıkesir',
  TR11: 'Bilecik', TR12: 'Bingöl', TR13: 'Bitlis', TR14: 'Bolu', TR15: 'Burdur',
  TR16: 'Bursa', TR17: 'Çanakkale', TR18: 'Çankırı', TR19: 'Çorum', TR20: 'Denizli',
  TR21: 'Diyarbakır', TR22: 'Edirne', TR23: 'Elazığ', TR24: 'Erzincan', TR25: 'Erzurum',
  TR26: 'Eskişehir', TR27: 'Gaziantep', TR28: 'Giresun', TR29: 'Gümüşhane', TR30: 'Hakkâri',
  TR31: 'Hatay', TR32: 'Isparta', TR33: 'Mersin', TR34: 'İstanbul', TR35: 'İzmir',
  TR36: 'Kars', TR37: 'Kastamonu', TR38: 'Kayseri', TR39: 'Kırklareli', TR40: 'Kırşehir',
  TR41: 'Kocaeli', TR42: 'Konya', TR43: 'Kütahya', TR44: 'Malatya', TR45: 'Manisa',
  TR46: 'Kahramanmaraş', TR47: 'Mardin', TR48: 'Muğla', TR49: 'Muş', TR50: 'Nevşehir',
  TR51: 'Niğde', TR52: 'Ordu', TR53: 'Rize', TR54: 'Sakarya', TR55: 'Samsun',
  TR56: 'Siirt', TR57: 'Sinop', TR58: 'Sivas', TR59: 'Tekirdağ', TR60: 'Tokat',
  TR61: 'Trabzon', TR62: 'Tunceli', TR63: 'Şanlıurfa', TR64: 'Uşak', TR65: 'Van',
  TR66: 'Yozgat', TR67: 'Zonguldak', TR68: 'Aksaray', TR69: 'Bayburt', TR70: 'Karaman',
  TR71: 'Kırıkkale', TR72: 'Batman', TR73: 'Şırnak', TR74: 'Bartın', TR75: 'Ardahan',
  TR76: 'Iğdır', TR77: 'Yalova', TR78: 'Karabük', TR79: 'Kilis', TR80: 'Osmaniye',
  TR81: 'Düzce',
}

// Günlük kullanımdaki kısa adlar da aramada bulunsun.
const PROVINCE_ALIASES = {
  TR03: ['Afyon'],
  TR27: ['Antep'],
  TR31: ['Antakya'],
  TR33: ['İçel'],
  TR46: ['Maraş'],
  TR63: ['Urfa'],
}

const TURKISH_FOLD = {
  ı: 'i', İ: 'i', I: 'i', ş: 's', Ş: 's', ğ: 'g', Ğ: 'g',
  ü: 'u', Ü: 'u', ö: 'o', Ö: 'o', ç: 'c', Ç: 'c',
  â: 'a', Â: 'a', î: 'i', Î: 'i', û: 'u', Û: 'u',
}

// "Şanlıurfa" ile "sanliurfa" aynı sayılsın diye Türkçe karakterleri sadeleştirir.
export function normalizeName(text) {
  return String(text ?? '')
    .replace(/[ıİIşŞğĞüÜöÖçÇâÂîÎûÛ]/g, (character) => TURKISH_FOLD[character])
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
}

export const PROVINCES = (provinceGeoJson.features ?? [])
  .map((feature) => {
    const id = feature.properties?.id
    const name = PROVINCE_NAMES[id] ?? feature.properties?.name ?? id
    const polygons = buildPolygons(feature)
    const keywords = [name, feature.properties?.name, ...(PROVINCE_ALIASES[id] ?? [])]
      .filter(Boolean)
      .map(normalizeName)

    return { id, name, feature, polygons, bounds: getLeafletBounds(polygons), keywords }
  })
  .sort((a, b) => a.name.localeCompare(b.name, 'tr'))

export function searchProvinces(query, limit = 6) {
  const needle = normalizeName(query)
  if (!needle) return []

  return PROVINCES.map((province) => {
    const starts = province.keywords.some((keyword) => keyword.startsWith(needle))
    const includes = province.keywords.some((keyword) => keyword.includes(needle))
    return { province, score: starts ? 0 : includes ? 1 : 2 }
  })
    .filter((match) => match.score < 2)
    .sort((a, b) => a.score - b.score || a.province.name.localeCompare(b.province.name, 'tr'))
    .slice(0, limit)
    .map((match) => match.province)
}
