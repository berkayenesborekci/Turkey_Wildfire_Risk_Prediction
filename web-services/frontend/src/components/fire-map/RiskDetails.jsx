const GAUGE_RADIUS = 52
const GAUGE_CIRCUMFERENCE = 2 * Math.PI * GAUGE_RADIUS

function RiskGauge({ riskScore, riskLevel }) {
  const label = riskScore === null
    ? 'Yangın riski hesaplanıyor'
    : `Yangın riski yüzde ${riskScore}, ${riskLevel.label}`

  return (
    <div className="risk-gauge" role="img" aria-label={label}>
      <svg viewBox="0 0 118 118" aria-hidden="true">
        <circle className="risk-gauge-track" cx="59" cy="59" r={GAUGE_RADIUS} />
        <circle
          className="risk-gauge-fill"
          cx="59"
          cy="59"
          r={GAUGE_RADIUS}
          stroke={riskLevel?.color}
          strokeDasharray={GAUGE_CIRCUMFERENCE}
          strokeDashoffset={GAUGE_CIRCUMFERENCE * (1 - (riskScore ?? 0) / 100)}
        />
      </svg>
      <div className="risk-gauge-value">
        <strong>{riskScore === null ? '--' : riskScore}</strong>
        <span>%</span>
      </div>
    </div>
  )
}

function ModelDetails({ modelInfo, selectedDate, onDateChange, analysis }) {
  if (!modelInfo.data) return null

  return (
    <div className="model-box">
      <label className="model-date">
        <span>Model günü</span>
        <input
          type="date"
          min={modelInfo.data.ilkTarih}
          max={modelInfo.data.sonTarih}
          value={selectedDate}
          onChange={onDateChange}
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
  )
}

function AddressDetails({ address }) {
  function value(field) {
    if (address.isLoading) return 'Yükleniyor...'
    if (address.isError) return 'Adres bilgisi alınamadı'
    return address.data?.[field] || 'Bulunamadı'
  }

  return (
    <dl className="address-list">
      <div><dt>İl</dt><dd>{value('city')}</dd></div>
      <div><dt>İlçe</dt><dd>{value('district')}</dd></div>
      <div><dt>Mahalle</dt><dd>{value('neighborhood')}</dd></div>
    </dl>
  )
}

function RiskDetails({
  selectedPoint,
  riskScore,
  riskLevel,
  analysis,
  weather,
  modelInfo,
  selectedDate,
  onDateChange,
  address,
}) {
  return (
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
          <p>{selectedPoint.lat.toFixed(4)}°, {selectedPoint.lng.toFixed(4)}°</p>
        </div>
      </div>

      <div className="risk-overview" aria-live="polite">
        <RiskGauge riskScore={riskScore} riskLevel={riskLevel} />
        <p className="risk-summary">
          {analysis.data ? (
            <>
              <strong style={{ color: riskLevel.color }}>{riskLevel.label}</strong> risk seviyesi.
              {' '}Eğitilmiş modelin {analysis.data.tarih} günü için geriye dönük tahmini.
            </>
          ) : weather.isError ? (
            'Hava verisi alınamadığı için risk hesaplanamadı.'
          ) : riskScore === null ? (
            'Risk hesaplanıyor...'
          ) : (
            <>
              <strong style={{ color: riskLevel.color }}>{riskLevel.label}</strong> risk seviyesi.
              {' '}Sıcaklık, nem, rüzgâr ve yağış verilerinden hesaplandı.
            </>
          )}
        </p>
      </div>

      <ModelDetails
        modelInfo={modelInfo}
        selectedDate={selectedDate}
        onDateChange={onDateChange}
        analysis={analysis}
      />
      <AddressDetails address={address} />
    </div>
  )
}

export default RiskDetails
