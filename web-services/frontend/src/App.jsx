import { useState } from 'react'
import CitySearch from './components/CitySearch'
import FireMap from './components/FireMap'
import './App.css'

function App() {
  const [province, setProvince] = useState(null)

  return (
    <div className="app-container">
      <header className="topbar">
        <a className="brand" href="/" aria-label="Ateş İzleme ana sayfa">
          <span className="brand-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none">
              <path
                d="M13.1 2.8c.5 3.3-1.1 4.5-2.6 6.1C8.8 10.7 8 12.1 8 14a4 4 0 0 0 8 0c0-1.5-.6-2.7-1.8-4.1.1 2-1.1 2.7-1.6 2.8.5-3.1 2.2-5.7.5-9.9ZM12 21a7 7 0 0 1-7-7c0-2.4 1-4.4 3-6.5-.1 2.4.4 3.4 1 4.1.1-3.4 3.8-5.1 4.1-9.6 3.1 3.2 5.9 7 5.9 12a7 7 0 0 1-7 7Z"
                fill="currentColor"
              />
            </svg>
          </span>
          <span className="brand-copy">
            <span className="brand-name">Ateş İzleme</span>
            <span className="brand-caption">TÜRKİYE YANGIN HARİTASI</span>
          </span>
        </a>

        <CitySearch selected={province} onSelect={setProvince} />

        <div className="map-status" aria-label="Harita durumu">
          <span className="status-indicator" aria-hidden="true" />
          <span>{province ? province.name : 'Canlı harita'}</span>
        </div>
      </header>
      <main className="map-container">
        <FireMap province={province} />
      </main>
    </div>
  )
}

export default App
