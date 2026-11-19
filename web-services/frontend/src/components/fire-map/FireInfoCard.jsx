function FireInfoCard({ fire, onClose }) {
  return (
    <section className="fire-info-popup" aria-labelledby="fire-info-title">
      <div className="fire-info-copy">
        <p className="drawer-eyebrow">UYDU YANGIN NOKTASI</p>
        <h2 id="fire-info-title">Yangın potansiyeli</h2>
        <dl className="fire-info-details">
          <div>
            <dt>Tarih / saat</dt>
            <dd>{fire.acq_date || '—'} {fire.acq_time || ''}</dd>
          </div>
          <div>
            <dt>Güven</dt>
            <dd>{fire.confidence ?? '—'}</dd>
          </div>
          <div>
            <dt>Uydu</dt>
            <dd>{fire.satellite || '—'}</dd>
          </div>
          {fire.frp != null && (
            <div>
              <dt>FRP</dt>
              <dd>{fire.frp} MW</dd>
            </div>
          )}
        </dl>
      </div>
      <button
        className="drawer-close fire-info-close"
        type="button"
        onClick={onClose}
        aria-label="Yangın bilgisi penceresini kapat"
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="m6 6 12 12M18 6 6 18" />
        </svg>
      </button>
    </section>
  )
}

export default FireInfoCard
