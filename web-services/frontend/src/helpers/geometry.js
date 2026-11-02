// GeoJSON poligonları için ortak yardımcılar: nokta testi, sınır kutusu.

// Bir geometriyi { outer, holes, bbox } parçalarına ayırır. Feature,
// FeatureCollection veya ham geometri kabul eder.
export function buildPolygons(input) {
  const polygons = []

  for (const geometry of collectGeometries(input)) {
    const parts =
      geometry.type === 'Polygon'
        ? [geometry.coordinates]
        : geometry.type === 'MultiPolygon'
          ? geometry.coordinates
          : []

    for (const [outer, ...holes] of parts) {
      polygons.push({ outer, holes, bbox: getRingBbox(outer) })
    }
  }

  return polygons
}

function collectGeometries(input) {
  if (!input) return []
  if (input.type === 'FeatureCollection') {
    return (input.features ?? []).map((feature) => feature.geometry).filter(Boolean)
  }
  if (input.type === 'Feature') return input.geometry ? [input.geometry] : []
  return [input]
}

function getRingBbox(ring) {
  let west = Infinity
  let south = Infinity
  let east = -Infinity
  let north = -Infinity

  for (const [lng, lat] of ring) {
    if (lng < west) west = lng
    if (lng > east) east = lng
    if (lat < south) south = lat
    if (lat > north) north = lat
  }

  return { west, south, east, north }
}

// Işın atma (ray casting) yöntemiyle noktanın halka içinde olup olmadığını bulur.
function ringContains(ring, lat, lng) {
  let inside = false

  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [lngI, latI] = ring[i]
    const [lngJ, latJ] = ring[j]

    if (
      latI > lat !== latJ > lat &&
      lng < ((lngJ - lngI) * (lat - latI)) / (latJ - latI) + lngI
    ) {
      inside = !inside
    }
  }

  return inside
}

export function containsPoint(polygons, lat, lng) {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return false

  for (const { outer, holes, bbox } of polygons) {
    if (lng < bbox.west || lng > bbox.east || lat < bbox.south || lat > bbox.north) continue
    if (!ringContains(outer, lat, lng)) continue
    if (holes.some((hole) => ringContains(hole, lat, lng))) continue
    return true
  }

  return false
}

// Leaflet'in beklediği [[güney, batı], [kuzey, doğu]] biçiminde sınır kutusu.
export function getLeafletBounds(polygons) {
  let west = Infinity
  let south = Infinity
  let east = -Infinity
  let north = -Infinity

  for (const { bbox } of polygons) {
    if (bbox.west < west) west = bbox.west
    if (bbox.south < south) south = bbox.south
    if (bbox.east > east) east = bbox.east
    if (bbox.north > north) north = bbox.north
  }

  return [
    [south, west],
    [north, east],
  ]
}
