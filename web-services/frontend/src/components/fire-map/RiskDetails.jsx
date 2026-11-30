import { getRiskLevel } from '../../helpers/fireRisk'

const GAUGE_RADIUS = 52
const GAUGE_CIRCUMFERENCE = 2 * Math.PI * GAUGE_RADIUS

function RiskGauge({ riskScore, riskLevel, isError }) {
  const label = riskScore === null
    ? (isError ? 'Yangın riski hesaplanamadı' : 'Yangın riski hesaplanıyor')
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
            <dt>Uydu tespiti</dt>
            <dd>{analysis.data.gercekYangin ? 'Var' : 'Yok'}</dd>
          </div>
          {analysis.data.orman && (
            <div>
              <dt>Orman/maki yangını</dt>
              <dd>{analysis.data.orman.gercekYangin ? 'Var' : 'Yok'}</dd>
            </div>
          )}
          {analysis.data.arazi && (
            <div>
              <dt>Hücrenin arazisi</dt>
              <dd>
                Orman %{analysis.data.arazi.orman} · Maki/çalı %{analysis.data.arazi.cali}
                {' '}· Tarım %{analysis.data.arazi.tarim} · Çayır %{analysis.data.arazi.cayir}
              </dd>
            </div>
          )}
        </dl>
      )}
      <p className="model-note">
        Geriye dönük model çıktısı ({modelInfo.data.donem}). Canlı tahmin değildir.
        {' '}Uydu tespiti orman yangını olduğunu kesinleştirmez; orman ayrımı ESA arazi örtüsü haritasına (2019) dayanır.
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
  modelInfo,
  selectedDate,
  onDateChange,
  address,
}) {
  const modelError = analysis.isError ? analysis.error?.response?.data?.error ?? 'Model cevap vermedi' : null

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
          <h3>Yangın görülme riski</h3>
          <p>{selectedPoint.lat.toFixed(4)}°, {selectedPoint.lng.toFixed(4)}°</p>
        </div>
      </div>

      <div className="risk-overview" aria-live="polite">
        <RiskGauge riskScore={riskScore} riskLevel={riskLevel} isError={analysis.isError} />
        <p className="risk-summary">
          {analysis.data ? (
            <>
              <strong style={{ color: riskLevel.color }}>{riskLevel.label}</strong> risk seviyesi.
              {' '}Eğitilmiş modelin {analysis.data.tarih} günü için geriye dönük tahmini.
            </>
          ) : modelError ? (
            modelError
          ) : (
            'Model çalışıyor...'
          )}
        </p>
      </div>
      {analysis.data?.orman && (
        <p className="risk-summary">
          Orman/maki yangını riski:{' '}
          <strong style={{ color: getRiskLevel(analysis.data.orman.risk).color }}>
            {analysis.data.orman.risk} ({analysis.data.orman.seviye})
          </strong>
        </p>
      )}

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
