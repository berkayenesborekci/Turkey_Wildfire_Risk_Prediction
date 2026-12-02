import { useRef } from 'react'
import DrawerHeader from './DrawerHeader'
import DrawerPagination from './DrawerPagination'
import { DETAIL_TABS } from './detailTabs'
import ModelDetails from './ModelDetails'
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
      const next = activeDetail + (deltaX < 0 ? 1 : -1)
      onDetailChange(Math.max(0, Math.min(DETAIL_TABS.length - 1, next)))
    }
    touchStartX.current = null
  }

  const slides = [
    <RiskDetails
      key="risk"
      selectedPoint={selectedPoint}
      riskScore={riskScore}
      riskLevel={riskLevel}
      analysis={analysis}
      address={address}
    />,
    <ModelDetails
      key="model"
      modelInfo={modelInfo}
      selectedDate={selectedDate}
      onDateChange={onDateChange}
      analysis={analysis}
    />,
    <WeatherDetails key="weather" weather={weather} />,
  ]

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
          {slides.map((slide, index) => (
            <section
              key={slide.key}
              id={`detail-panel-${index}`}
              className="drawer-slide"
              role="tabpanel"
              aria-labelledby={`detail-tab-${index}`}
              inert={activeDetail !== index}
            >
              {slide}
            </section>
          ))}
        </div>
      </div>
      <DrawerPagination activeDetail={activeDetail} onSelect={onDetailChange} />
    </aside>
  )
}

export default FireDetailsDrawer
