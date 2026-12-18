// Liten velger for å knytte koder til et tekstutvalg.
// Tallsnarveier (1-9) velger blant de mest brukte kodene når søkefeltet
// ikke har fokus, slik at man kan kode uten å forlate tastaturet.
import { KodeMerke } from '../components/KodeMerke'
import { useEffect, useRef, useState } from 'react'
import { t } from '../i18n'
import type { Kode } from '../domain/types'
import { Button } from '@digdir/designsystemet-react'

interface KodeVelgerProps {
  koder: Kode[]
  topKoder: Kode[]
  valgte: Set<string>
  onToggle: (kodeId: string) => void
  onOpprettOgVelg: (navn: string) => void
  onBekreft: () => void
  onAvbryt: () => void
}

export function KodeVelger({ koder, topKoder, valgte, onToggle, onOpprettOgVelg, onBekreft, onAvbryt }: KodeVelgerProps) {
  const [sokeord, setSokeord] = useState('')
  const containerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    containerRef.current?.focus()
  }, [])

  const treff = koder.filter((k) => k.navn.toLowerCase().includes(sokeord.toLowerCase()))
  const finnesEksakt = koder.some((k) => k.navn.toLowerCase() === sokeord.trim().toLowerCase())

  function handterTast(e: React.KeyboardEvent) {
    if (e.key === 'Enter') {
      e.preventDefault()
      onBekreft()
      return
    }
    if (e.key === 'Escape') {
      e.preventDefault()
      onAvbryt()
      return
    }
    if ((e.target as HTMLElement).tagName === 'INPUT') return
    const tall = Number(e.key)
    if (tall >= 1 && tall <= 9 && topKoder[tall - 1]) {
      e.preventDefault()
      onToggle(topKoder[tall - 1].id)
    }
  }

  return (
    <div
      className="kodevelger"
      ref={containerRef}
      tabIndex={-1}
      onKeyDown={handterTast}
      role="group"
      aria-label={t.koding.velgKoder}
    >
      <input
        className="kodevelger__sok"
        value={sokeord}
        onChange={(e) => setSokeord(e.target.value)}
        placeholder={t.koding.sokKode}
        aria-label={t.koding.sokKode}
      />
      <ul className="kodevelger__liste">
        {treff.map((k) => {
          const hurtigtall = topKoder.findIndex((tk) => tk.id === k.id)
          return (
            <li key={k.id}>
              <button
                type="button"
                className={`kodevelger__rad${valgte.has(k.id) ? ' kodevelger__rad--valgt' : ''}`}
                onClick={() => onToggle(k.id)}
                aria-pressed={valgte.has(k.id)}
              >
                {hurtigtall !== -1 && <span className="kodevelger__hurtigtall">{hurtigtall + 1}</span>}
                <KodeMerke farge={k.farge} ikon={k.ikon} />
                {k.navn}
              </button>
            </li>
          )
        })}
      </ul>
      {sokeord.trim() && !finnesEksakt && (
        <Button type="button" variant="secondary" data-size="sm" onClick={() => onOpprettOgVelg(sokeord.trim())}>
          {t.koding.opprettKode(sokeord.trim())}
        </Button>
      )}
      <div className="kodevelger__handlinger">
        <Button type="button" variant="primary" data-size="sm" onClick={onBekreft} disabled={valgte.size === 0}>
          {t.koding.brukKoder(valgte.size)}
        </Button>
        <Button type="button" variant="secondary" data-size="sm" onClick={onAvbryt}>
          {t.app.avbryt}
        </Button>
      </div>
    </div>
  )
}
