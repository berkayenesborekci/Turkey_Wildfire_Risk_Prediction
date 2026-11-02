import { useEffect, useMemo, useRef, useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { GeoJSON, LayersControl, MapContainer, TileLayer, useMap } from 'react-leaflet'
import { analyzePoint, fetchModelInfo } from '../api'
import { ClickAnalyzer, FireMarkers } from '../helpers/bufferzone'
import { calculateFireRisk, getRiskLevel } from '../helpers/fireRisk'
import { getAddressFromCoords, getWeatherData } from '../helpers/ReverseGeocoding'
import turkeyGeoJson from '../assets/turkey.json'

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
const DETAIL_TABS = ['Risk', 'Hava']
const GAUGE_RADIUS = 52
const GAUGE_CIRCUMFERENCE = 2 * Math.PI * GAUGE_RADIUS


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

export default function FireMap({ province = null }) {
  const [selectedPoint, setSelectedPoint] = useState(null)
  const [activeDetail, setActiveDetail] = useState(0)
  const touchStartX = useRef(null)
  const outsideMask = useMemo(() => buildOutsideMask(turkeyGeoJson), [])
  const [modelDate, setModelDate] = useState('')
  const analysis = useMutation({ mutationFn: ({ lat, lng, date }) => analyzePoint(lat, lng, date) })
  const modelInfo = useQuery({
    queryKey: ['model-info'],
    queryFn: fetchModelInfo,
    retry: false,
    staleTime: Infinity,
  })
  const selectedDate = modelDate || modelInfo.data?.sonTarih || ''
  const address = useQuery({
    queryKey: ['address', selectedPoint?.lat, selectedPoint?.lng],
    queryFn: () => getAddressFromCoords(selectedPoint.lat, selectedPoint.lng),
    enabled: selectedPoint !== null,
    retry: false,
    staleTime: 24 * 60 * 60 * 1000,
  })
  const weather = useQuery({
    queryKey: ['weather', selectedPoint?.lat, selectedPoint?.lng],
    queryFn: () => getWeatherData(selectedPoint.lat, selectedPoint.lng),
    enabled: selectedPoint !== null,
    retry: false,
  })

  const backendRisk = Number(analysis.data?.risk)
  const riskScore = Number.isFinite(backendRisk) ? Math.round(backendRisk) : calculateFireRisk(weather.data)
  const riskLevel = riskScore === null ? null : getRiskLevel(riskScore)

  function handlePointSelect(point) {
    setSelectedPoint(point)
    setActiveDetail(0)
    analysis.mutate({ ...point, date: selectedDate || undefined })
  }

  function handleDateChange(event) {
    const date = event.target.value
    setModelDate(date)
    if (selectedPoint && date) analysis.mutate({ ...selectedPoint, date })
  }

  function closeDetails() {
    setSelectedPoint(null)
    analysis.reset()
  }

  function addressValue(field) {
    if (address.isLoading) return 'Yükleniyor...'
    if (address.isError) return 'Adres bilgisi alınamadı'
    return address.data?.[field] || 'Bulunamadı'
  }

  return (
    <div className="map-shell">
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
          style={() => ({
            color: '#ff3b30',
            weight: 3,
            fill: false,
          })}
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

        <FireMarkers area={province} />
        <ClickAnalyzer point={selectedPoint} onPointSelect={handlePointSelect} />
      </MapContainer>

      {selectedPoint && (
        <aside className="zone-drawer" aria-labelledby="zone-drawer-title">
          <div className="drawer-heading">
            <div>
              <p className="drawer-eyebrow">BÖLGE ANALİZİ</p>
              <h2 id="zone-drawer-title">Seçilen konum</h2>
            </div>
            <button
              className="drawer-close"
              type="button"
              onClick={closeDetails}
              aria-label="Detay panelini kapat"
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="m6 6 12 12M18 6 6 18" />
              </svg>
            </button>
          </div>

          <div className="drawer-content">
            <div
              className="drawer-track"
              style={{ transform: `translateX(-${activeDetail * 100}%)` }}
              onTouchStart={(event) => {
                touchStartX.current = event.touches[0].clientX
              }}
              onTouchEnd={(event) => {
                if (touchStartX.current === null) return
                const deltaX = event.changedTouches[0].clientX - touchStartX.current
                if (Math.abs(deltaX) > 45) {
                  setActiveDetail((current) =>
                    Math.max(0, Math.min(DETAIL_TABS.length - 1, current + (deltaX < 0 ? 1 : -1))),
                  )
                }
                touchStartX.current = null
              }}
            >
              <section
                id="detail-panel-0"
                className="drawer-slide"
                role="tabpanel"
                aria-labelledby="detail-tab-0"
              >
                <div className="detail-card">
                  <div className="detail-card-heading">
                    <span className="detail-icon coordinate-icon" aria-hidden="true">
                      <svg viewBox="0 0 24 24">
                        <path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z" />
                        <circle cx="12" cy="10" r="2.5" />
                      </svg>
                    </span>
                    <div>
                      <h3>Yangın riski</h3>
                      <p>
                        {selectedPoint.lat.toFixed(4)}°, {selectedPoint.lng.toFixed(4)}°
                      </p>
                    </div>
                  </div>

                  <div className="risk-overview" aria-live="polite">
                    <div
                      className="risk-gauge"
                      role="img"
                      aria-label={
                        riskScore === null
                          ? 'Yangın riski hesaplanıyor'
                          : `Yangın riski yüzde ${riskScore}, ${riskLevel.label}`
                      }
                    >
                      <svg viewBox="0 0 118 118" aria-hidden="true">
                        <circle className="risk-gauge-track" cx="59" cy="59" r={GAUGE_RADIUS} />
                        <circle
                          className="risk-gauge-fill"
                          cx="59"
                          cy="59"
                          r={GAUGE_RADIUS}
                          stroke={riskLevel?.color}
                          strokeDasharray={GAUGE_CIRCUMFERENCE}
                          strokeDashoffset={
                            GAUGE_CIRCUMFERENCE * (1 - (riskScore ?? 0) / 100)
                          }
                        />
                      </svg>
                      <div className="risk-gauge-value">
                        <strong>{riskScore === null ? '--' : riskScore}</strong>
                        <span>%</span>
                      </div>
                    </div>
                    <p className="risk-summary">
                      {analysis.data ? (
                        <>
                          <strong style={{ color: riskLevel.color }}>{riskLevel.label}</strong> risk
                          seviyesi. Eğitilmiş modelin {analysis.data.tarih} günü için geriye dönük tahmini.
                        </>
                      ) : weather.isError ? (
                        'Hava verisi alınamadığı için risk hesaplanamadı.'
                      ) : riskScore === null ? (
                        'Risk hesaplanıyor...'
                      ) : (
                        <>
                          <strong style={{ color: riskLevel.color }}>{riskLevel.label}</strong> risk
                          seviyesi. Sıcaklık, nem, rüzgâr ve yağış verilerinden hesaplandı.
                        </>
                      )}
                    </p>
                  </div>

                  {modelInfo.data && (
                    <div className="model-box">
                      <label className="model-date">
                        <span>Model günü</span>
                        <input
                          type="date"
                          min={modelInfo.data.ilkTarih}
                          max={modelInfo.data.sonTarih}
                          value={selectedDate}
                          onChange={handleDateChange}
                        />
                      </label>
                      {analysis.isPending && <p className="model-note">Model çalışıyor...</p>}
                      {analysis.isError && (
                        <p className="model-note">
                          {analysis.error?.response?.data?.error ?? 'Model tahmini alınamadı, hava formülü kullanıldı.'}
                        </p>
                      )}
                      {analysis.data && (
                        <dl className="weather-list">
                          <div>
                            <dt>Model olasılığı</dt>
                            <dd>%{(analysis.data.olasilik * 100).toFixed(2)}</dd>
                          </div>
                          <div>
                            <dt>O gün sıralama</dt>
                            <dd>
                              {analysis.data.siralama.sira} / {analysis.data.siralama.toplam} hücre
                            </dd>
                          </div>
                          <div>
                            <dt>Gerçekte yangın</dt>
                            <dd>{analysis.data.gercekYangin ? 'Evet' : 'Hayır'}</dd>
                          </div>
                        </dl>
                      )}
                      <p className="model-note">
                        Geriye dönük model çıktısı ({modelInfo.data.donem}). Canlı tahmin değildir.
                      </p>
                    </div>
                  )}

                  <dl className="address-list">
                    <div>
                      <dt>İl</dt>
                      <dd>{addressValue('city')}</dd>
                    </div>
                    <div>
                      <dt>İlçe</dt>
                      <dd>{addressValue('district')}</dd>
                    </div>
                    <div>
                      <dt>Mahalle</dt>
                      <dd>{addressValue('neighborhood')}</dd>
                    </div>
                  </dl>
                </div>
              </section>

              <section
                id="detail-panel-1"
                className="drawer-slide"
                role="tabpanel"
                aria-labelledby="detail-tab-1"
              >
                <div className="detail-card">
                  <div className="detail-card-heading">
                    <span className="detail-icon address-icon" aria-hidden="true">
                      <svg viewBox="0 0 24 24">
                        <path d="M3 15a4 4 0 0 1 4-4h.5A6.5 6.5 0 0 1 20 9.5 4.5 4.5 0 0 1 19.5 18H7a4 4 0 0 1-4-3Z" />
                      </svg>
                    </span>
                    <div>
                      <h3>Hava koşulları</h3>
                      <p>Seçilen noktanın güncel verileri</p>
                    </div>
                  </div>
                  <dl className="weather-list" aria-live="polite">
                    {weather.isLoading && (
                      <div className="weather-message">Hava durumu yükleniyor...</div>
                    )}
                    {weather.isError && (
                      <div className="weather-message weather-error" role="alert">
                        {weather.error.message}
                      </div>
                    )}
                    {weather.data && (
                      <>
                        <div><dt>Sıcaklık</dt><dd>{weather.data.temperature} °C</dd></div>
                        <div><dt>Nem</dt><dd>{weather.data.humidity}%</dd></div>
                        <div><dt>Rüzgâr hızı</dt><dd>{weather.data.windSpeed} km/sa</dd></div>
                        <div><dt>Rüzgâr yönü</dt><dd>{weather.data.windDirection}°</dd></div>
                        <div><dt>Yağış</dt><dd>{weather.data.precipitation} mm</dd></div>
                        <div><dt>Rakım</dt><dd>{weather.data.elevation} m</dd></div>
                      </>
                    )}
                  </dl>
                </div>
              </section>
            </div>
          </div>
          <div className="drawer-pagination" role="tablist" aria-label="Detay sekmeleri">
            {DETAIL_TABS.map((label, index) => (
              <button
                key={label}
                id={`detail-tab-${index}`}
                className={`drawer-page-dot${activeDetail === index ? ' is-active' : ''}`}
                type="button"
                role="tab"
                aria-label={`${label} sekmesi`}
                aria-controls={`detail-panel-${index}`}
                aria-selected={activeDetail === index}
                tabIndex={activeDetail === index ? 0 : -1}
                onClick={() => setActiveDetail(index)}
                onKeyDown={(event) => {
                  if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
                    event.preventDefault()
                    const direction = event.key === 'ArrowRight' ? 1 : -1
                    const nextDetail =
                      (index + direction + DETAIL_TABS.length) % DETAIL_TABS.length
                    setActiveDetail(nextDetail)
                    document.getElementById(`detail-tab-${nextDetail}`)?.focus()
                  } else if (event.key === 'Home' || event.key === 'End') {
                    event.preventDefault()
                    const nextDetail = event.key === 'Home' ? 0 : DETAIL_TABS.length - 1
                    setActiveDetail(nextDetail)
                    document.getElementById(`detail-tab-${nextDetail}`)?.focus()
                  }
                }}
              />
            ))}
          </div>
        </aside>
      )}
    </div>
  )
}
