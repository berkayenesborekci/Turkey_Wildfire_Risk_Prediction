import { useEffect, useRef, useState } from 'react'
import { CircleMarker, Popup, useMap, useMapEvents } from 'react-leaflet'
import { useQuery } from '@tanstack/react-query'
import { fetchActiveFires } from '../api'



const FIRE_REFRESH_MS = 60 * 60 * 1000
const MIN_FIRE_ZOOM = 7
const MAP_REQUEST_DEBOUNCE_MS = 300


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

export function FireMarkers() {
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
  const fires = Array.isArray(data) ? data : []
  const status = isError
    ? `Yangın verisi alınamadı: ${error.message}`
    : bbox === null
      ? 'Yangın noktaları için haritayı yakınlaştırın (zoom 7+).'
      : isFetching
        ? 'Görünür alanın yangın verileri yükleniyor...'
        : fires.length === 0
          ? 'Bu görünür alanda yangın noktası bulunamadı.'
          : `${fires.length} yangın noktası gösteriliyor.`

  return (
    <>
      {fires.filter((fire) => {
        const lat = Number(fire.latitude ?? fire.lat)
        const lng = Number(fire.longitude ?? fire.lng)
        return Number.isFinite(lat) && Number.isFinite(lng)
      }).map((fire, index) => {
        const lat = Number(fire.latitude ?? fire.lat)
        const lng = Number(fire.longitude ?? fire.lng)
        return (
          <CircleMarker
            key={`${lat}-${lng}-${index}`}
            center={[lat, lng]}
            radius={7}
            pathOptions={{ color: '#fff', weight: 1, fillColor: '#ff3b30', fillOpacity: 0.9 }}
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
          </CircleMarker>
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
