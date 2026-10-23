import { useRef, useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { GeoJSON, LayersControl, MapContainer, TileLayer } from 'react-leaflet'
import { analyzePoint } from '../api'
import { ClickAnalyzer, FireMarkers } from '../helpers/bufferzone'
import { getAddressFromCoords, getWeatherData } from '../helpers/ReverseGeocoding'
import turkeyGeoJson from '../assets/turkey.json'

const TURKEY_BOUNDS = [
  [35.8, 25.6],
  [42.2, 44.8],
]

export default function FireMap() {
  const [selectedPoint, setSelectedPoint] = useState(null)
  const [activeDetail, setActiveDetail] = useState(0)
  const touchStartX = useRef(null)
  const analysis = useMutation({ mutationFn: ({ lat, lng }) => analyzePoint(lat, lng) })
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

  function handlePointSelect(point) {
    setSelectedPoint(point)
    setActiveDetail(0)
    analysis.mutate(point)
  }

  function closeDetails() {
    setSelectedPoint(null)
    analysis.reset()
  }

  return (
    <div className="map-shell">
      <MapContainer bounds={TURKEY_BOUNDS} style={{ height: '100%', width: '100%' }}>
        <LayersControl position="bottomleft">
          <LayersControl.BaseLayer checked name="Uydu (Esri World Imagery)">
            <TileLayer
              attribution="Tiles &copy; Esri"
              url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
            />
          </LayersControl.BaseLayer>
          <LayersControl.BaseLayer name="Fiziki (OpenTopoMap)">
            <TileLayer
              attribution="&copy; OpenTopoMap (CC-BY-SA)"
              url="https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png"
            />
          </LayersControl.BaseLayer>
        </LayersControl>

        <GeoJSON
          data={turkeyGeoJson}
          style={() => ({
            color: '#ff3b30',
            weight: 3,
            fillOpacity: 0,
          })}
        />

        <FireMarkers />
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
                    Math.max(0, Math.min(2, current + (deltaX < 0 ? 1 : -1))),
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
                      <h3>Koordinatlar</h3>
                      <p>Haritada seçilen nokta</p>
                    </div>
                  </div>
                  <dl className="coordinate-list">
                    <div>
                      <dt>Enlem</dt>
                      <dd>{selectedPoint.lat.toFixed(5)}°</dd>
                    </div>
                    <div>
                      <dt>Boylam</dt>
                      <dd>{selectedPoint.lng.toFixed(5)}°</dd>
                    </div>
                  </dl>
                  <dl className="address-list">
                    <div>
                      <dt>İl</dt>
                      <dd>
                        {address.isLoading
                          ? 'Yükleniyor...'
                          : address.isError
                            ? 'Adres bilgisi alınamadı'
                            : address.data?.city || 'Bulunamadı'}
                      </dd>
                    </div>
                    <div>
                      <dt>İlçe</dt>
                      <dd>
                        {address.isLoading
                          ? 'Yükleniyor...'
                          : address.isError
                            ? 'Adres bilgisi alınamadı'
                            : address.data?.district || 'Bulunamadı'}
                      </dd>
                    </div>
                    <div>
                      <dt>Mahalle</dt>
                      <dd>
                        {address.isLoading
                          ? 'Yükleniyor...'
                          : address.isError
                            ? 'Adres bilgisi alınamadı'
                            : address.data?.neighborhood || 'Bulunamadı'}
                      </dd>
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

              <section
                id="detail-panel-2"
                className="drawer-slide"
                role="tabpanel"
                aria-labelledby="detail-tab-2"
              >
                <div className="detail-card analysis-card" aria-live="polite">
                  <div className="detail-card-heading">
                    <span className="detail-icon analysis-icon" aria-hidden="true">
                      <svg viewBox="0 0 24 24">
                        <path d="M12 3v2m0 14v2M3 12h2m14 0h2M5.64 5.64l1.42 1.42m9.88 9.88 1.42 1.42m0-12.72-1.42 1.42m-9.88 9.88-1.42 1.42" />
                        <circle cx="12" cy="12" r="5" />
                      </svg>
                    </span>
                    <div>
                      <h3>Analiz sonucu</h3>
                      <p>Seçilen nokta için değerlendirme</p>
                    </div>
                  </div>
                  {analysis.isPending && (
                    <p className="analysis-message">
                      <span className="loading-indicator" aria-hidden="true" />
                      Bölge analiz ediliyor...
                    </p>
                  )}
                  {analysis.isError && (
                    <p className="analysis-message analysis-error" role="alert">
                      Analiz sırasında hata oluştu: {analysis.error.message}
                    </p>
                  )}
                  {analysis.isSuccess && (
                    <>
                      <p className="analysis-message">{analysis.data.message}</p>
                      {analysis.data.received_at && (
                        <p className="analysis-timestamp">
                          İstek zamanı: {new Date(analysis.data.received_at).toLocaleString('tr-TR')}
                        </p>
                      )}
                    </>
                  )}
                </div>
              </section>
            </div>
          </div>
          <div className="drawer-pagination" role="tablist" aria-label="Detay sekmeleri">
            {['Konum', 'Hava', 'Analiz'].map((label, index) => (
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
                    const nextDetail = (index + direction + 3) % 3
                    setActiveDetail(nextDetail)
                    document.getElementById(`detail-tab-${nextDetail}`)?.focus()
                  } else if (event.key === 'Home' || event.key === 'End') {
                    event.preventDefault()
                    const nextDetail = event.key === 'Home' ? 0 : 2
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
