import { formatModelDate } from '../../helpers/modelDate'
import { formatCount, formatProbability, formatShare } from '../../helpers/riskText'

const LAND_CLASSES = [
  { key: 'orman', label: 'Orman', color: '#269365' },
  { key: 'cali', label: 'Maki/çalı', color: '#8ab56b' },
  { key: 'tarim', label: 'Tarım', color: '#e3b04b' },
  { key: 'cayir', label: 'Çayır', color: '#c5dca6' },
]

function LandCover({ arazi }) {
  const known = LAND_CLASSES.map((item) => ({ ...item, value: arazi[item.key] }))
  const other = Math.round(Math.max(0, 100 - known.reduce((sum, item) => sum + item.value, 0)) * 10) / 10
  const parts = other > 0 ? [...known, { key: 'diger', label: 'Diğer', color: '#d6dce3', value: other }] : known

  return (
    <div className="land-cover">
      <p className="section-label">Hücrenin arazisi</p>
      <div
        className="land-cover-bar"
        role="img"
        aria-label={parts.map((part) => `${part.label} ${formatShare(part.value)}`).join(', ')}
      >
        {parts
          .filter((part) => part.value > 0)
          .map((part) => (
            <span key={part.key} style={{ width: `${part.value}%`, background: part.color }} />
          ))}
      </div>
      <ul className="land-cover-legend">
        {parts.map((part) => (
          <li key={part.key}>
            <i style={{ background: part.color }} aria-hidden="true" />
            <span>{part.label}</span>
            <strong>{formatShare(part.value)}</strong>
          </li>
        ))}
      </ul>
    </div>
  )
}

function ModelDetails({ modelInfo, selectedDate, onDateChange, analysis }) {
  const info = modelInfo.data
  const data = analysis.data

  return (
    <div className="detail-card">
      <div className="detail-card-heading">
        <span className="detail-icon analysis-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24">
            <path d="M4 20V11M10 20V5M16 20v-6M22 20H2" />
          </svg>
        </span>
        <div>
          <h3>Model ayrıntıları</h3>
          <p>
            {info
              ? `Geriye dönük dönem: ${formatModelDate(info.ilkTarih)} – ${formatModelDate(info.sonTarih)}`
              : modelInfo.isError ? 'Model bilgisi alınamadı' : 'Model bilgisi yükleniyor'}
          </p>
        </div>
      </div>

      {info && (
        <label className="model-date">
          <span>Model günü</span>
          <input
            type="date"
            min={info.ilkTarih}
            max={info.sonTarih}
            value={selectedDate}
            onChange={onDateChange}
          />
        </label>
      )}

      {analysis.isPending && (
        <p className="analysis-message">
          <span className="loading-indicator" aria-hidden="true" />
          Model çalışıyor...
        </p>
      )}
      {analysis.isError && (
        <p className="analysis-message analysis-error" role="alert">
          {analysis.error?.response?.data?.error ?? 'Model cevap vermedi'}
        </p>
      )}

      {data && (
        <>
          <dl className="weather-list">
            <div>
              <dt>Genel model olasılığı</dt>
              <dd>{formatProbability(data.olasilik, true)}</dd>
            </div>
            {data.orman && (
              <div>
                <dt>Orman modeli olasılığı</dt>
                <dd>{formatProbability(data.orman.olasilik, true)}</dd>
              </div>
            )}
            <div>
              <dt>O gün sıralama</dt>
              <dd>{formatCount(data.siralama.sira)} / {formatCount(data.siralama.toplam)} kare</dd>
            </div>
            {data.ortalamaOlasilik && (
              <div>
                <dt>Türkiye ortalaması</dt>
                <dd>
                  {formatProbability(data.ortalamaOlasilik, true)}
                  {data.orman?.ortalamaOlasilik && (
                    <small className="cell-sub"> orman {formatProbability(data.orman.ortalamaOlasilik, true)}</small>
                  )}
                </dd>
              </div>
            )}
          </dl>
          {data.arazi && <LandCover arazi={data.arazi} />}
        </>
      )}

      {info && (
        <p className="analysis-message model-note">
          <svg className="model-note-icon" viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="12" cy="12" r="9" />
            <path d="M12 11v5M12 8h.01" />
          </svg>
          <span>
            Geriye dönük model çıktısı, canlı tahmin değildir. Risk seviyeleri olasılığın 2024'teki tüm
            kare-günlerle karşılaştırılmasından gelir. Uydu tespiti orman yangını olduğunu kesinleştirmez;
            orman ayrımı ESA arazi örtüsü haritasına (2019) dayanır.
          </span>
        </p>
      )}
    </div>
  )
}

export default ModelDetails
