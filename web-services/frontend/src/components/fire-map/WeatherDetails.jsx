function WindDirection({ degrees }) {
  const direction = Number(degrees)
  if (!Number.isFinite(direction)) return <span>—</span>

  return (
    <span className="wind-direction" aria-label={`${direction} derece`}>
      <svg
        className="wind-direction-arrow"
        viewBox="0 0 24 24"
        style={{ transform: `rotate(${direction}deg)` }}
        aria-hidden="true"
      >
        <path d="M12 3 6.5 20l5.5-4 5.5 4L12 3Z" />
      </svg>
      {direction}°
    </span>
  )
}

function WeatherDetails({ weather }) {
  return (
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
            <div>
              <dt>Rüzgâr yönü</dt>
              <dd><WindDirection degrees={weather.data.windDirection} /></dd>
            </div>
            <div><dt>Yağış</dt><dd>{weather.data.precipitation} mm</dd></div>
            <div><dt>Rakım</dt><dd>{weather.data.elevation} m</dd></div>
          </>
        )}
      </dl>
    </div>
  )
}

export default WeatherDetails
