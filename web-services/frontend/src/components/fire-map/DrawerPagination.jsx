import { DETAIL_TABS } from './detailTabs'

function DrawerPagination({ activeDetail, onSelect }) {
  function handleKeyDown(event, index) {
    if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
      event.preventDefault()
      const direction = event.key === 'ArrowRight' ? 1 : -1
      const nextDetail = (index + direction + DETAIL_TABS.length) % DETAIL_TABS.length
      onSelect(nextDetail)
      document.getElementById(`detail-tab-${nextDetail}`)?.focus()
    } else if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault()
      const nextDetail = event.key === 'Home' ? 0 : DETAIL_TABS.length - 1
      onSelect(nextDetail)
      document.getElementById(`detail-tab-${nextDetail}`)?.focus()
    }
  }

  return (
    <div className="drawer-pagination" role="tablist" aria-label="Detay sekmeleri">
      {DETAIL_TABS.map((label, index) => (
        <button
          key={label}
          id={`detail-tab-${index}`}
          className={`drawer-page-dot${activeDetail === index ? ' is-active' : ''}`}
          type="button"
          role="tab"
          aria-label={`${label} sekmesi`}
          aria-controls={`detail-panel-${index}`}
          aria-selected={activeDetail === index}
          tabIndex={activeDetail === index ? 0 : -1}
          onClick={() => onSelect(index)}
          onKeyDown={(event) => handleKeyDown(event, index)}
        />
      ))}
    </div>
  )
}

export default DrawerPagination
