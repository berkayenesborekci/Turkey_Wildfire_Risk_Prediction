import { useEffect, useMemo, useRef } from 'react'
import { GeoJSON, LayersControl, MapContainer, TileLayer, useMap } from 'react-leaflet'
import { ClickAnalyzer, FireMarkers } from '../../helpers/bufferzone'
import turkeyGeoJson from '../../assets/turkey.json'

const TURKEY_BOUNDS = [
  [35.8, 25.6],
  [42.2, 44.8],
]
const TURKEY_FOCUS_FILL = '#f6f3eb'
const WORLD_RING = [
  [-180, -85],
  [180, -85],
  [180, 85],
  [-180, 85],
  [-180, -85],
]

function buildOutsideMask(geoJson) {
  const holes = []

  for (const feature of geoJson.features ?? []) {
    const geometry = feature.geometry
    if (!geometry) continue
    if (geometry.type === 'Polygon') {
      holes.push(geometry.coordinates[0])
    } else if (geometry.type === 'MultiPolygon') {
      for (const polygon of geometry.coordinates) {
        holes.push(polygon[0])
      }
    }
  }

  return {
    type: 'Feature',
    properties: {},
    geometry: { type: 'Polygon', coordinates: [WORLD_RING, ...holes] },
  }
}

function ProvinceFocus({ province }) {
  const map = useMap()
  const hasFocused = useRef(false)

  useEffect(() => {
    if (province) {
      hasFocused.current = true
      map.flyToBounds(province.bounds, { padding: [48, 48], duration: 0.9 })
    } else if (hasFocused.current) {
      hasFocused.current = false
      map.flyToBounds(TURKEY_BOUNDS, { duration: 0.9 })
    }
  }, [province, map])

  return null
}

export default function MapView({ province, selectedPoint, onPointSelect, onFireSelect }) {
  const outsideMask = useMemo(() => buildOutsideMask(turkeyGeoJson), [])

  return (
    <MapContainer
      bounds={TURKEY_BOUNDS}
      maxBounds={TURKEY_BOUNDS}
      maxBoundsViscosity={1.0}
      style={{ height: '100%', width: '100%' }}
    >
      <LayersControl position="bottomleft">
        <LayersControl.BaseLayer checked name="Uydu (Esri World Imagery)">
          <TileLayer
            attribution="Tiles &copy; Esri"
            bounds={TURKEY_BOUNDS}
            url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
          />
        </LayersControl.BaseLayer>
        <LayersControl.BaseLayer name="Fiziki (OpenTopoMap)">
          <TileLayer
            attribution="&copy; OpenTopoMap (CC-BY-SA)"
            bounds={TURKEY_BOUNDS}
            url="https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png"
          />
        </LayersControl.BaseLayer>
      </LayersControl>

      <GeoJSON
        data={outsideMask}
        interactive={false}
        style={() => ({
          stroke: false,
          fillColor: TURKEY_FOCUS_FILL,
          fillOpacity: 1,
          fillRule: 'evenodd',
        })}
      />
      <GeoJSON
        data={turkeyGeoJson}
        interactive={false}
        style={() => ({ color: '#ff3b30', weight: 3, fill: false })}
      />

      <ProvinceFocus province={province} />

      {province && (
        <>
          <GeoJSON
            key={`${province.id}-halo`}
            data={province.feature}
            interactive={false}
            style={() => ({
              className: 'province-outline-halo',
              color: '#e54832',
              weight: 10,
              opacity: 0.25,
              fill: false,
            })}
          />
          <GeoJSON
            key={province.id}
            data={province.feature}
            interactive={false}
            style={() => ({
              className: 'province-outline',
              color: '#e54832',
              weight: 3,
              dashArray: '10 8',
              fill: false,
            })}
          />
        </>
      )}

      <FireMarkers area={province} onFireSelect={onFireSelect} />
      <ClickAnalyzer point={selectedPoint} onPointSelect={onPointSelect} />
    </MapContainer>
  )
}
