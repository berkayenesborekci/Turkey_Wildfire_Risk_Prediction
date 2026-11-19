import { useRef } from 'react'
import DrawerHeader from './DrawerHeader'
import DrawerPagination from './DrawerPagination'
import RiskDetails from './RiskDetails'
import WeatherDetails from './WeatherDetails'

function FireDetailsDrawer({
  selectedPoint,
  onClose,
  activeDetail,
  onDetailChange,
  riskScore,
  riskLevel,
  analysis,
  weather,
  modelInfo,
  selectedDate,
  onDateChange,
  address,
}) {
  const touchStartX = useRef(null)

  function handleTouchEnd(event) {
    if (touchStartX.current === null) return
    const deltaX = event.changedTouches[0].clientX - touchStartX.current
    if (Math.abs(deltaX) > 45) {
      onDetailChange(Math.max(0, Math.min(1, activeDetail + (deltaX < 0 ? 1 : -1))))
    }
    touchStartX.current = null
  }

  return (
    <aside className="zone-drawer" aria-labelledby="zone-drawer-title">
      <DrawerHeader onClose={onClose} />
      <div className="drawer-content">
        <div
          className="drawer-track"
          style={{ transform: `translateX(-${activeDetail * 100}%)` }}
          onTouchStart={(event) => {
            touchStartX.current = event.touches[0].clientX
          }}
          onTouchEnd={handleTouchEnd}
        >
          <section
            id="detail-panel-0"
            className="drawer-slide"
            role="tabpanel"
            aria-labelledby="detail-tab-0"
          >
            <RiskDetails
              selectedPoint={selectedPoint}
              riskScore={riskScore}
              riskLevel={riskLevel}
              analysis={analysis}
              weather={weather}
              modelInfo={modelInfo}
              selectedDate={selectedDate}
              onDateChange={onDateChange}
              address={address}
            />
          </section>
          <section
            id="detail-panel-1"
            className="drawer-slide"
            role="tabpanel"
            aria-labelledby="detail-tab-1"
          >
            <WeatherDetails weather={weather} />
          </section>
        </div>
      </div>
      <DrawerPagination activeDetail={activeDetail} onSelect={onDetailChange} />
    </aside>
  )
}

export default FireDetailsDrawer
