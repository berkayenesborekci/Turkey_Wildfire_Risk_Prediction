function DrawerHeader({ onClose }) {
  return (
    <div className="drawer-heading">
      <div>
        <p className="drawer-eyebrow">BÖLGE ANALİZİ</p>
        <h2 id="zone-drawer-title">Seçilen konum</h2>
      </div>
      <button
        className="drawer-close"
        type="button"
        onClick={onClose}
        aria-label="Detay panelini kapat"
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="m6 6 12 12M18 6 6 18" />
        </svg>
      </button>
    </div>
  )
}

export default DrawerHeader
