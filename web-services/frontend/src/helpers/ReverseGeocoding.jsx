export async function getAddressFromCoords(lat, lon) {
  const params = new URLSearchParams({
    lat: String(lat),
    lon: String(lon),
    format: 'json',
    addressdetails: '1',
    'accept-language': 'tr',
  })
  const response = await fetch(`https://nominatim.openstreetmap.org/reverse?${params}`)

  if (!response.ok) {
    throw new Error(`Adres bilgisi alınamadı (${response.status}).`)
  }

  const data = await response.json()
  const address = data.address ?? {}

  return {
    city: address.city || address.province || address.state || null,
    district: address.county || address.town || address.city_district || address.district || null,
    neighborhood:
      address.neighbourhood || address.suburb || address.quarter || address.village || null,
  }
}

export async function getWeatherData(lat, lon) {
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,relative_humidity_2m,wind_speed_10m,wind_direction_10m,precipitation&elevation=nan`

  const response = await fetch(url)
  if (!response.ok) {
    throw new Error(`Hava durumu bilgisi alınamadı (${response.status}).`)
  }

  const data = await response.json()

  return {
    latitude: lat,
    longitude: lon,
    temperature: data.current.temperature_2m,
    humidity: data.current.relative_humidity_2m,
    windSpeed: data.current.wind_speed_10m,
    windDirection: data.current.wind_direction_10m,
    precipitation: data.current.precipitation,
    elevation: data.elevation
  }
}



export default getAddressFromCoords