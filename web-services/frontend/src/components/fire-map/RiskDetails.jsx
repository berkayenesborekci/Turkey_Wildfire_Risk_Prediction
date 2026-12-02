import { getRiskLevel } from '../../helpers/fireRisk'
import { formatModelDate } from '../../helpers/modelDate'

const GAUGE_RADIUS = 52
const GAUGE_CIRCUMFERENCE = 2 * Math.PI * GAUGE_RADIUS

function RiskGauge({ riskScore, riskLevel, isError }) {
  const label = riskScore === null
    ? (isError ? 'Yangın riski hesaplanamadı' : 'Yangın riski hesaplanıyor')
    : `Yangın riski 100 üzerinden ${riskScore}, ${riskLevel.label}`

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
        <span>/100</span>
      </div>
    </div>
  )
}

function RiskRow({ label, risk }) {
  const score = Math.round(risk)
  const level = getRiskLevel(score)

  return (
    <div className="risk-row">
      <div className="risk-row-top">
        <span>{label}</span>
        <strong style={{ color: level.color }}>
          {score}
          <small>/100 · {level.label}</small>
        </strong>
      </div>
      <div className="risk-meter" aria-hidden="true">
        <span style={{ width: `${score}%`, background: level.color }} />
      </div>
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

function RiskDetails({ selectedPoint, riskScore, riskLevel, analysis, address }) {
  const modelError = analysis.isError ? analysis.error?.response?.data?.error ?? 'Model cevap vermedi' : null
  const data = analysis.data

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
        <div className="risk-summary">
          {data ? (
            <>
              <strong style={{ color: riskLevel.color }}>{riskLevel.label} risk</strong>
              <span>{formatModelDate(data.tarih)} için geriye dönük model tahmini</span>
            </>
          ) : modelError ? (
            <span className="risk-summary-error">{modelError}</span>
          ) : (
            <span>Model çalışıyor...</span>
          )}
        </div>
      </div>

      {data && (
        <>
          {data.orman && (
            <div className="risk-rows">
              <RiskRow label="Tüm yangınlar" risk={data.risk} />
              <RiskRow label="Orman/maki yangını" risk={data.orman.risk} />
            </div>
          )}
          <p className="risk-hint">
            Skor olasılık değildir. Modelin bu hücre-gün için verdiği olasılığın
            (%{(data.olasilik * 100).toFixed(2)}) 2024'teki tüm hücre-günler arasındaki sırasını gösterir.
          </p>
        </>
      )}

      <AddressDetails address={address} />
    </div>
  )
}

export default RiskDetails
