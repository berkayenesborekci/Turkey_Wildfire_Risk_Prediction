import { useEffect, useRef, useState } from 'react'
import L from 'leaflet'
import { Circle, CircleMarker, Marker, useMap, useMapEvents } from 'react-leaflet'
import { useQuery } from '@tanstack/react-query'
import { fetchActiveFires } from '../api'
import { containsPoint } from './geometry'
import { isInsideTurkey } from './turkeyArea'
import fireIconUrl from '../assets/icon.svg'



const FIRE_REFRESH_MS = 60 * 60 * 1000
const MIN_FIRE_ZOOM = 7
const MAP_REQUEST_DEBOUNCE_MS = 300
const ANALYSIS_BUFFER_METERS = 10_000
const fireMarkerIcon = L.icon({
  iconUrl: fireIconUrl,
  iconSize: [30, 30],
  iconAnchor: [15, 15],
})

function FireStatusIcon({ kind }) {
  if (kind === 'loading') {
    return <span className="fire-status-spinner" aria-hidden="true" />
  }

  if (kind === 'error') {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M12 8v5m0 3h.01M10.3 3.9 2.8 17a2 2 0 0 0 1.7 3h15a2 2 0 0 0 1.7-3l-7.5-13.1a2 2 0 0 0-3.4 0Z" />
      </svg>
    )
  }

  if (kind === 'zoom') {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="10.8" cy="10.8" r="6.8" />
        <path d="m16 16 4.5 4.5M10.8 7.5v6.6M7.5 10.8h6.6" />
      </svg>
    )
  }

  if (kind === 'empty') {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="8.5" />
        <path d="M12 11v5m0-8h.01" />
      </svg>
    )
  }

  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 21s7-6.1 7-12a7 7 0 1 0-14 0c0 5.9 7 12 7 12Z" />
      <circle cx="12" cy="9" r="2.2" />
    </svg>
  )
}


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

export function FireMarkers({ area = null, onFireSelect }) {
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
    ? { kind: 'error', message: `Yangın verisi alınamadı: ${error.message}` }
    : bbox === null
      ? { kind: 'zoom', message: 'Yangın noktalarını görmek için haritayı yakınlaştırın (zoom 7+).' }
      : isFetching
        ? { kind: 'loading', message: 'Görünür alanın yangın verileri yükleniyor...' }
        : fires.length === 0
          ? {
              kind: 'empty',
              message: area
                ? `${area.name} sınırları içinde yangın noktası bulunamadı.`
                : 'Bu görünür alanda yangın noktası bulunamadı.',
            }
          : {
              kind: 'loaded',
              message: area
                ? `${area.name}: ${fires.length} yangın noktası gösteriliyor.`
                : `${fires.length} yangın noktası gösteriliyor.`,
            }

  return (
    <>
      {fires.map((fire, index) => {
        const { lat, lng } = fire
        return (
          <Marker
            key={`${lat}-${lng}-${index}`}
            position={[lat, lng]}
            icon={fireMarkerIcon}
            eventHandlers={{
              click() {
                map.flyTo([lat, lng], Math.max(map.getZoom(), 11), { duration: 0.8 })
                onFireSelect(fire)
              },
            }}
          />
        )
      })}
      <div
        className={`fire-data-status is-${status.kind}`}
        role={isError ? 'alert' : 'status'}
        aria-live="polite"
      >
        <span className="fire-status-icon">
          <FireStatusIcon kind={status.kind} />
        </span>
        <span>{status.message}</span>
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
    <>
      <Circle
        center={[point.lat, point.lng]}
        radius={ANALYSIS_BUFFER_METERS}
        pathOptions={{
          className: 'fire-buffer-area',
          color: '#e54832',
          weight: 2,
          opacity: 0.8,
          dashArray: '7 8',
          fillColor: '#e54832',
          fillOpacity: 0.12,
        }}
      />
      <CircleMarker
        center={[point.lat, point.lng]}
        radius={7}
        pathOptions={{
          className: 'fire-buffer-center',
          color: '#fff',
          weight: 3,
          fillColor: '#e54832',
          fillOpacity: 1,
        }}
      />
    </>
  )
}
