import { getRiskLevel, RISK_LEVELS } from '../../helpers/fireRisk'
import { formatModelDate } from '../../helpers/modelDate'
import { describeDailyRank, describeRatio, formatCount, formatProbability } from '../../helpers/riskText'

function LevelBadge({ level, children }) {
  return (
    <span className="level-badge" style={{ color: level.color, background: `${level.color}1a` }}>
      {children ?? level.label}
    </span>
  )
}

function RiskLadder({ level }) {
  return (
    <div className="risk-ladder" role="img" aria-label={`Risk seviyesi: ${level.label}`}>
      {RISK_LEVELS.map((step) => {
        const active = step.label === level.label
        return (
          <div key={step.label} className={`risk-ladder-step${active ? ' is-active' : ''}`}>
            <span style={active ? { background: step.color } : undefined} />
            <small style={active ? { color: step.color } : undefined}>{step.label}</small>
          </div>
        )
      })}
    </div>
  )
}

function Outcome({ detected, children }) {
  return (
    <div className={`risk-outcome${detected ? ' is-fire' : ''}`}>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        {detected ? (
          <path d="M12 21a6 6 0 0 1-6-6c0-2.3 1.1-4.2 3-6.2 0 2 .6 3 1.3 3.6.2-3.1 2.6-4.8 3.6-8.4 2.7 2.8 4.1 6.1 4.1 11a6 6 0 0 1-6 6Z" />
        ) : (
          <>
            <circle cx="12" cy="12" r="8.5" />
            <path d="m8.5 12.2 2.4 2.3 4.6-4.8" />
          </>
        )}
      </svg>
      <span>{children}</span>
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

function ModelAnswer({ data, level }) {
  const ratio = describeRatio(data.olasilik, data.ortalamaOlasilik)

  return (
    <>
      <section className="risk-hero" aria-label="Modelin tahmini">
        <div className="risk-hero-top">
          <LevelBadge level={level}>{level.label} risk</LevelBadge>
          <span className="risk-date">{formatModelDate(data.tarih)}</span>
        </div>
        <RiskLadder level={level} />
        <p className="risk-level-note">{level.note}</p>
      </section>

      <dl className="risk-facts">
        <div>
          <dt>Yangın görülme ihtimali</dt>
          <dd>{formatProbability(data.olasilik)}</dd>
          {ratio && <small>{ratio}</small>}
        </div>
        <div>
          <dt>O gün Türkiye'de</dt>
          <dd>{describeDailyRank(data.siralama.sira, data.siralama.toplam)}</dd>
          <small>{formatCount(data.siralama.toplam)} kareden {formatCount(data.siralama.sira)}.</small>
        </div>
      </dl>

      <p className="section-label risk-outcome-label">Gerçekte ne oldu?</p>
      <Outcome detected={data.gercekYangin}>
        {data.gercekYangin ? 'Uydu o gün bu karede yangın gördü' : 'Uydu o gün bu karede yangın görmedi'}
      </Outcome>

      {data.orman && <ForestAnswer orman={data.orman} />}

      <p className="risk-scope">
        Genel risk, tarla ve anız yakmaları dahil uydunun gördüğü tüm yangınları kapsar.
      </p>
    </>
  )
}

function ForestAnswer({ orman }) {
  const level = getRiskLevel(orman.risk)
  const ratio = describeRatio(orman.olasilik, orman.ortalamaOlasilik)

  return (
    <section className="risk-forest" aria-label="Orman/maki yangını tahmini">
      <div className="risk-forest-top">
        <span>Orman/maki yangını</span>
        <LevelBadge level={level} />
      </div>
      <p className="risk-forest-facts">
        İhtimal {formatProbability(orman.olasilik)}
        {ratio && <> · {ratio}</>}
      </p>
      <Outcome detected={orman.gercekYangin}>
        {orman.gercekYangin ? 'Orman/maki alanında yangın görüldü' : 'Orman/maki alanında yangın görülmedi'}
      </Outcome>
    </section>
  )
}

function RiskDetails({ selectedPoint, riskLevel, analysis, address }) {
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
          <p>{selectedPoint.lat.toFixed(4)}°, {selectedPoint.lng.toFixed(4)}° · yaklaşık 10 km'lik kare</p>
        </div>
      </div>

      <div aria-live="polite">
        {analysis.data && riskLevel ? (
          <ModelAnswer data={analysis.data} level={riskLevel} />
        ) : modelError ? (
          <p className="analysis-message analysis-error" role="alert">{modelError}</p>
        ) : (
          <p className="analysis-message">
            <span className="loading-indicator" aria-hidden="true" />
            Model çalışıyor...
          </p>
        )}
      </div>

      <AddressDetails address={address} />
    </div>
  )
}

export default RiskDetails
