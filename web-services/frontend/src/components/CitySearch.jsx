import { useEffect, useMemo, useRef, useState } from 'react'
import { searchProvinces } from '../helpers/provinces'

export default function CitySearch({ selected, onSelect }) {
  const [query, setQuery] = useState('')
  const [isOpen, setIsOpen] = useState(false)
  const [highlighted, setHighlighted] = useState(0)
  const inputRef = useRef(null)
  const containerRef = useRef(null)

  const matches = useMemo(() => searchProvinces(query), [query])

  // Seçim dışarıdan değişirse kutuyu render sırasında eşitle.
  const [lastSelected, setLastSelected] = useState(selected)
  if (selected !== lastSelected) {
    setLastSelected(selected)
    setQuery(selected ? selected.name : '')
  }

  useEffect(() => {
    function handlePointerDown(event) {
      if (!containerRef.current?.contains(event.target)) setIsOpen(false)
    }
    document.addEventListener('pointerdown', handlePointerDown)
    return () => document.removeEventListener('pointerdown', handlePointerDown)
  }, [])

  function choose(province) {
    onSelect(province)
    setIsOpen(false)
    inputRef.current?.blur()
  }

  function clear() {
    onSelect(null)
    setQuery('')
    setIsOpen(false)
    inputRef.current?.focus()
  }

  function handleKeyDown(event) {
    if (event.key === 'Escape') {
      setIsOpen(false)
      return
    }
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      if (!isOpen) {
        setIsOpen(true)
        return
      }
      if (matches.length === 0) return
      const direction = event.key === 'ArrowDown' ? 1 : -1
      setHighlighted((current) => (current + direction + matches.length) % matches.length)
      return
    }
    if (event.key === 'Enter' && isOpen && matches.length > 0) {
      event.preventDefault()
      choose(matches[Math.min(highlighted, matches.length - 1)])
    }
  }

  const showList = isOpen && matches.length > 0
  const activeIndex = Math.min(highlighted, Math.max(matches.length - 1, 0))

  return (
    <div className="city-search" ref={containerRef}>
      <div className="city-search-field">
        <span className="city-search-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24">
            <circle cx="11" cy="11" r="6.5" />
            <path d="m16 16 4.5 4.5" />
          </svg>
        </span>
        <input
          ref={inputRef}
          type="text"
          value={query}
          placeholder="İl ara (ör. Aksaray)"
          autoComplete="off"
          role="combobox"
          aria-expanded={showList}
          aria-controls="city-search-list"
          aria-autocomplete="list"
          aria-activedescendant={showList ? `city-option-${activeIndex}` : undefined}
          aria-label="İl ara"
          onChange={(event) => {
            setQuery(event.target.value)
            setHighlighted(0)
            setIsOpen(true)
          }}
          onFocus={() => setIsOpen(true)}
          onKeyDown={handleKeyDown}
        />
        {(selected || query) && (
          <button
            className="city-search-clear"
            type="button"
            onClick={clear}
            aria-label="İl seçimini temizle"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="m6 6 12 12M18 6 6 18" />
            </svg>
          </button>
        )}
      </div>

      {showList && (
        <ul className="city-search-list" id="city-search-list" role="listbox" aria-label="İl önerileri">
          {matches.map((province, index) => (
            <li key={province.id}>
              <button
                id={`city-option-${index}`}
                className={`city-search-option${index === activeIndex ? ' is-active' : ''}`}
                type="button"
                role="option"
                aria-selected={province.id === selected?.id}
                tabIndex={-1}
                onMouseEnter={() => setHighlighted(index)}
                onClick={() => choose(province)}
              >
                <span>{province.name}</span>
                <small>{province.id.replace('TR', '')}</small>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
