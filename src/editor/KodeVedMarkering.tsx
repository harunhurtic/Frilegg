// Flytende verktøylinje som dukker opp når man markerer tekst i et utsagn:
// kod utvalget med ett trykk på en av de mest brukte kodene, eller åpne hele
// kodelisten. På mobil ligger den som et felt nederst på skjermen.
import { useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Button, Textfield } from '@digdir/designsystemet-react'
import { PlusIcon, XMarkIcon } from '@navikt/aksel-icons'
import { KodeIcon } from '../lerret/ikoner'
import { KodeMerke } from '../components/KodeMerke'
import { t } from '../i18n'
import { FARGENAVN, FARGEVALG } from '../components/ikonvalg-data'
import { nesteFarge } from '../koding/fargepalett'
import { KodeVelger } from '../koding/KodeVelger'
import type { Kode } from '../domain/types'

export interface Markering {
  tekst: string
  /** Plassering over markeringen (skjermkoordinater). */
  x: number
  y: number
}

interface Props {
  markering: Markering
  mobil: boolean
  koder: Kode[]
  topKoder: Kode[]
  onKod: (kodeIder: string[]) => void
  onOpprettKode: (navn: string, farge?: string) => Promise<string>
  onLukk: () => void
  /** Brukeren har tatt i verktøyet: markeringen i teksten skal ikke lenger lukke det. */
  onLaas: () => void
}

export function KodeVedMarkering({ markering, mobil, koder, topKoder, onKod, onOpprettKode, onLukk, onLaas }: Props) {
  const [alleApne, setAlleApne] = useState(false)
  const [valgte, setValgte] = useState<Set<string>>(new Set())
  const [nyttNavn, setNyttNavn] = useState('')
  const [nyFarge, setNyFarge] = useState(() => nesteFarge(koder.length))
  // Verktøyet ligger over markeringen; er det ikke plass der, skyves det ned så alle knappene er innenfor skjermen.
  const rot = useRef<HTMLDivElement>(null)
  const [hoyde, setHoyde] = useState(0)
  useLayoutEffect(() => {
    if (rot.current) setHoyde(rot.current.offsetHeight)
  })
  const kort = markering.tekst.length > 60 ? `${markering.tekst.slice(0, 57)}…` : markering.tekst

  const stil: React.CSSProperties = mobil
    ? {}
    : { left: Math.max(8, Math.min(window.innerWidth - 8 - 340, markering.x - 170)), top: Math.min(Math.max(markering.y - 12, hoyde + 8), window.innerHeight - 8) }

  return createPortal(
    <div
      ref={rot}
      className={`kodemarkering${mobil ? ' kodemarkering--mobil' : ''}`}
      style={stil}
      role="dialog"
      aria-label={t.editor.kodUtvalgTittel}
      // Knapper tar ikke fokus (markeringen i teksten beholdes); felt gjør det, og da låses verktøyet.
      onPointerDownCapture={onLaas}
      onFocusCapture={onLaas}
      onMouseDown={(e) => {
        if (!['INPUT', 'LABEL'].includes((e.target as HTMLElement).tagName)) e.preventDefault()
      }}
    >
      <div className="kodemarkering__topp">
        <span className="kodemarkering__tekst">
          <KodeIcon aria-hidden="true" /> {t.editor.kodUtvalg(kort)}
        </span>
        <Button type="button" icon variant="tertiary" data-size="sm" aria-label={t.editor.lukkKoding} onClick={onLukk}>
          <XMarkIcon aria-hidden="true" />
        </Button>
      </div>
      {!alleApne && (
        <form
          className="kodemarkering__ny"
          onSubmit={(e) => {
            e.preventDefault()
            const navn = nyttNavn.trim()
            if (!navn) return
            void onOpprettKode(navn, nyFarge).then((id) => onKod([id]))
          }}
        >
          <Textfield label={t.editor.nyKode} data-size="sm" value={nyttNavn} onChange={(e) => setNyttNavn(e.target.value)} placeholder={t.editor.nyKodePlassholder} />
          <div className="kodemarkering__farger" role="radiogroup" aria-label={t.utseende.farge}>
            {FARGEVALG.map((f) => (
              <label key={f} className="kodemarkering__farge" style={{ background: f }} title={FARGENAVN[f]}>
                <input type="radio" name="ny-kodefarge" value={f} checked={nyFarge === f} onChange={() => setNyFarge(f)} aria-label={FARGENAVN[f] ?? f} />
                {nyFarge === f && <span aria-hidden="true">✓</span>}
              </label>
            ))}
          </div>
          <Button type="submit" variant="primary" data-size="sm" disabled={!nyttNavn.trim()}>
            <PlusIcon aria-hidden="true" />
            {t.editor.lagOgBruk}
          </Button>
        </form>
      )}
      {!alleApne ? (
        <div className="kodemarkering__koder">
          {topKoder.slice(0, 6).map((k) => (
            <Button key={k.id} type="button" variant="secondary" data-size="sm" onClick={() => onKod([k.id])}>
              <KodeMerke farge={k.farge} ikon={k.ikon} />
              {k.navn}
            </Button>
          ))}
          <Button type="button" variant="tertiary" data-size="sm" onClick={() => setAlleApne(true)}>
            {t.editor.flereKoder}
          </Button>
        </div>
      ) : (
        <KodeVelger
          koder={koder}
          topKoder={topKoder}
          valgte={valgte}
          onToggle={(id) =>
            setValgte((forrige) => {
              const ny = new Set(forrige)
              if (ny.has(id)) ny.delete(id)
              else ny.add(id)
              return ny
            })
          }
          onOpprettOgVelg={async (navn) => {
            const id = await onOpprettKode(navn)
            setValgte((forrige) => new Set(forrige).add(id))
          }}
          onBekreft={() => valgte.size > 0 && onKod([...valgte])}
          onAvbryt={() => setAlleApne(false)}
        />
      )}
    </div>,
    document.body,
  )
}
