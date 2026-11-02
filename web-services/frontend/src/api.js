import axios from 'axios'

export async function fetchActiveFires(bbox, signal) {
  const { data } = await axios.get('/api/yanginlar', {
    params: { bbox },
    signal,
  })
  return normalizeFireResponse(data)
}

function normalizeFireResponse(payload) {
  if (Array.isArray(payload)) return payload
  if (!payload || typeof payload !== 'object') return []

  // Support common API envelopes such as { data: [...] } and GeoJSON.
  if (Array.isArray(payload.features)) {
    return payload.features.map((feature) => ({
      ...feature.properties,
      latitude: feature.geometry?.coordinates?.[1],
      longitude: feature.geometry?.coordinates?.[0],
    }))
  }

  for (const key of ['data', 'results', 'fires', 'yanginlar']) {
    if (payload[key] !== undefined) return normalizeFireResponse(payload[key])
  }

  // A single fire record is also accepted.
  if (payload.latitude != null || payload.lat != null) return [payload]
  return []
}

export async function analyzePoint(lat, lng, date) {
  const { data } = await axios.post('/api/analyze', { lat, lng, date })
  return data
}

export async function fetchModelInfo() {
  const { data } = await axios.get('/api/model-bilgi')
  return data
}
