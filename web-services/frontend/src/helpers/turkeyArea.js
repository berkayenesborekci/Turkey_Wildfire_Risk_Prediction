import turkeyGeoJson from '../assets/turkey.json'
import { buildPolygons, containsPoint } from './geometry'

// Sınır poligonları bir kez hazırlanır.
const TURKEY_POLYGONS = buildPolygons(turkeyGeoJson)

export function isInsideTurkey(lat, lng) {
  return containsPoint(TURKEY_POLYGONS, lat, lng)
}
