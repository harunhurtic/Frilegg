// Felt for å endre et navn eller en tekst med tydelige «Lagre» og «Avbryt»:
// Enter lagrer, Escape avbryter, og endringen skjer først når brukeren
// bekrefter. Brukes overalt der noe får nytt navn (prosjekt, tema, notat).
import { useEffect, useRef, useState } from 'react'
import { Button, Textarea, Textfield } from '@digdir/designsystemet-react'
import { CheckmarkIcon, XMarkIcon } from '@navikt/aksel-icons'
import { t } from '../i18n'

interface Props {
  startverdi: string
  etikett: string
  onLagre: (verdi: string) => void
  onAvbryt: () => void
  /** Flerlinjet felt (notater). */
  flerlinjet?: boolean
  kompakt?: boolean
  /** Tillat «Lagre» selv om verdien ikke er endret (f.eks. et nytt objekt med foreslått navn). */
  tillatUendret?: boolean
  /** Tillat tom verdi (valgfri beskrivelse). */
  tillatTom?: boolean
  /** Et trykk utenfor feltet avbryter redigeringen (uten å lagre). */
  avbrytVedKlikkUtenfor?: boolean
  /** Et trykk utenfor feltet lagrer det som er skrevet (er det endret), ellers lukkes feltet; ingenting går tapt. */
  lagreVedKlikkUtenfor?: boolean
}

export function RedigerNavn({ startverdi, etikett, onLagre, onAvbryt, flerlinjet, kompakt, tillatUendret, tillatTom, avbrytVedKlikkUtenfor, lagreVedKlikkUtenfor }: Props) {
  const [verdi, setVerdi] = useState(startverdi)
  const rot = useRef<HTMLDivElement>(null)
  const avbrytRef = useRef(onAvbryt)
  avbrytRef.current = onAvbryt
  useEffect(() => {
    if (!avbrytVedKlikkUtenfor) return
    const utenfor = (ev: PointerEvent) => {
      if (rot.current && !rot.current.contains(ev.target as Node)) avbrytRef.current()
    }
    document.addEventListener('pointerdown', utenfor, true)
    return () => document.removeEventListener('pointerdown', utenfor, true)
  }, [avbrytVedKlikkUtenfor])
  const kanLagre = (tillatTom || verdi.trim().length > 0) && (tillatUendret || verdi.trim() !== startverdi.trim())
  const lagre = () => kanLagre && onLagre(verdi.trim())
  // Ved klikk utenfor: endret tekst lagres, uendret (eller ugyldig) lukker feltet.
  const utenforRef = useRef<() => void>(() => {})
  utenforRef.current = () => {
    if ((tillatTom || verdi.trim().length > 0) && verdi.trim() !== startverdi.trim()) onLagre(verdi.trim())
    else onAvbryt()
  }
  useEffect(() => {
    if (!lagreVedKlikkUtenfor) return
    const utenfor = (ev: PointerEvent) => {
      if (rot.current && !rot.current.contains(ev.target as Node)) utenforRef.current()
    }
    document.addEventListener('pointerdown', utenfor, true)
    return () => document.removeEventListener('pointerdown', utenfor, true)
  }, [lagreVedKlikkUtenfor])

  return (
    <div ref={rot} className={`redigernavn${kompakt ? ' redigernavn--kompakt' : ''}`} data-ikke-dra>
      {flerlinjet ? (
        <Textarea
          autoFocus
          rows={3}
          value={verdi}
          aria-label={etikett}
          onChange={(e) => setVerdi(e.target.value)}
          onKeyDown={(e) => {
            e.stopPropagation()
            if (e.key === 'Escape') onAvbryt()
            if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) lagre()
          }}
        />
      ) : (
        <Textfield
          autoFocus
          value={verdi}
          aria-label={etikett}
          onFocus={(e) => e.currentTarget.select()}
          onChange={(e) => setVerdi(e.target.value)}
          onKeyDown={(e) => {
            e.stopPropagation()
            if (e.key === 'Enter') lagre()
            if (e.key === 'Escape') onAvbryt()
          }}
        />
      )}
      <div className="redigernavn__knapper">
        <Button type="button" variant="primary" data-size="sm" disabled={!kanLagre} onClick={lagre}>
          <CheckmarkIcon aria-hidden="true" />
          {t.app.lagre}
        </Button>
        <Button type="button" variant="secondary" data-size="sm" onClick={onAvbryt}>
          <XMarkIcon aria-hidden="true" />
          {t.app.avbryt}
        </Button>
      </div>
    </div>
  )
}
