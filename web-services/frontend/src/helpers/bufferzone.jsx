import { useEffect, useRef, useState } from 'react'
import L from 'leaflet'
import { CircleMarker, Marker, Popup, useMap, useMapEvents } from 'react-leaflet'
import { useQuery } from '@tanstack/react-query'
import { fetchActiveFires } from '../api'
import { containsPoint } from './geometry'
import { isInsideTurkey } from './turkeyArea'
import fireIconUrl from '../assets/icon.svg'



const FIRE_REFRESH_MS = 60 * 60 * 1000
const MIN_FIRE_ZOOM = 7
const MAP_REQUEST_DEBOUNCE_MS = 300
const fireMarkerIcon = L.icon({
  iconUrl: fireIconUrl,
  iconSize: [30, 30],
  iconAnchor: [15, 15],
  popupAnchor: [0, -15],
})


function getVisibleBbox(map) {
  if (map.getZoom() < MIN_FIRE_ZOOM) return null

  const bounds = map.getBounds()
  const roundDown = (value) => Math.floor(value * 10) / 10
  const roundUp = (value) => Math.ceil(value * 10) / 10

  return [
    roundDown(bounds.getWest()),
    roundDown(bounds.getSouth()),
    roundUp(bounds.getEast()),
    roundUp(bounds.getNorth()),
  ].map((coordinate) => coordinate.toFixed(1)).join(',')
}

export function FireMarkers({ area = null }) {
  const map = useMap()
  const [bbox, setBbox] = useState(null)
  const requestTimer = useRef(null)

  useMapEvents({
    moveend() {
      clearTimeout(requestTimer.current)
      requestTimer.current = setTimeout(() => {
        setBbox(getVisibleBbox(map))
      }, MAP_REQUEST_DEBOUNCE_MS)
    },
  })

  useEffect(() => () => clearTimeout(requestTimer.current), [])

  const { data, error, isError, isFetching } = useQuery({
    queryKey: ['active-fires', bbox],
    queryFn: ({ signal }) => fetchActiveFires(bbox, signal),
    enabled: bbox !== null,
    staleTime: FIRE_REFRESH_MS,
    refetchInterval: FIRE_REFRESH_MS,
  })
  // Sunucu kutu (bbox) bazlı filtreliyor; sınır dışında kalan noktaları burada eliyoruz.
  const fires = (Array.isArray(data) ? data : [])
    .map((fire) => ({
      ...fire,
      lat: Number(fire.latitude ?? fire.lat),
      lng: Number(fire.longitude ?? fire.lng),
    }))
    .filter((fire) => isInsideTurkey(fire.lat, fire.lng))
    // Bir il seçiliyse yalnızca o ilin sınırları içindeki noktalar kalır.
    .filter((fire) => !area || containsPoint(area.polygons, fire.lat, fire.lng))
  const status = isError
    ? `Yangın verisi alınamadı: ${error.message}`
    : bbox === null
      ? 'Yangın noktaları için haritayı yakınlaştırın (zoom 7+).'
      : isFetching
        ? 'Görünür alanın yangın verileri yükleniyor...'
        : fires.length === 0
          ? area
            ? `${area.name} sınırları içinde yangın noktası bulunamadı.`
            : 'Bu görünür alanda yangın noktası bulunamadı.'
          : area
            ? `${area.name}: ${fires.length} yangın noktası gösteriliyor.`
            : `${fires.length} yangın noktası gösteriliyor.`

  return (
    <>
      {fires.map((fire, index) => {
        const { lat, lng } = fire
        return (
          <Marker
            key={`${lat}-${lng}-${index}`}
            position={[lat, lng]}
            icon={fireMarkerIcon}
          >
            <Popup>
              <strong>Yangın potansiyeli</strong>
              <br />
              Tarih: {fire.acq_date} {fire.acq_time}
              <br />
              Güven: {fire.confidence}
              <br />
              Uydu: {fire.satellite}
              {fire.frp != null && (
                <>
                  <br />
                  FRP: {fire.frp} MW
                </>
              )}
            </Popup>
          </Marker>
        )
      })}
      <div className={`fire-data-status${isError ? ' is-error' : ''}`} role={isError ? 'alert' : 'status'} aria-live="polite">
        {status}
      </div>
    </>
  )
}

export function ClickAnalyzer({ point, onPointSelect }) {
  useMapEvents({
    click(e) {
      // Türkiye sınırları dışındaki tıklamalar yok sayılır.
      if (!isInsideTurkey(e.latlng.lat, e.latlng.lng)) return
      onPointSelect({ lat: e.latlng.lat, lng: e.latlng.lng })
    },
  })

  if (!point) return null

  return (
    <CircleMarker
      center={[point.lat, point.lng]}
      radius={20}
      pathOptions={{ color: '#007aff', fillColor: '#007aff', fillOpacity: 0.6 }}
    />
  )
}
