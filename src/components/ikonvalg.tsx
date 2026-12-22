import { createElement, useEffect, useRef, useState } from 'react'
import { t } from '../i18n'
import { FARGENAVN, FARGEVALG, IKONVALG, finnIkon } from './ikonvalg-data'
import { KodeIcon } from '../lerret/ikoner'

/** Ikonet til en kode: det valgte ikonet, ellers kodeikonet (#) slik koder vises overalt. */
export function KodeVisIkon({ ikon }: { ikon: string | null | undefined }) {
  return <VisIkon ikon={ikon} reserve={<KodeIcon aria-hidden="true" />} />
}

/** Viser et valgt ikon (Aksel-ikon eller gammel tekst); `reserve` vises når ingenting er valgt. */
export function VisIkon({ ikon, reserve }: { ikon: string | null | undefined; reserve: React.ReactNode }) {
  const Komponent = finnIkon(ikon)
  if (Komponent) return createElement(Komponent, { 'aria-hidden': true })
  return <>{ikon || reserve}</>
}

/**
 * Fargehjulet: en egen farge i tillegg til de faste. Mens man drar i hjulet, gis fargen løpende til `onLive` (så den kan vises med en gang);
 * den lagres først (`onFarge`) når valget er gjort.
 */
function Fargehjul({ farge, egendefinert, onFarge, onLive }: { farge: string; egendefinert: boolean; onFarge: (farge: string) => void; onLive?: (farge: string) => void }) {
  const hex = /^#[0-9a-fA-F]{6}$/.test(farge) ? farge : '#0b6259'
  const [lokal, setLokal] = useState(hex)
  const felt = useRef<HTMLInputElement>(null)
  const drar = useRef(false)
  const sist = useRef({ onFarge, onLive })
  useEffect(() => {
    sist.current = { onFarge, onLive }
  })
  // Følger fargen utenfra (f.eks. et valg av en fast farge), men ikke mens man drar i hjulet.
  useEffect(() => {
    if (!drar.current) setLokal(hex)
  }, [hex])
  useEffect(() => {
    const el = felt.current
    if (!el) return
    const ferdig = () => {
      drar.current = false
      sist.current.onFarge(el.value)
    }
    el.addEventListener('change', ferdig)
    return () => el.removeEventListener('change', ferdig)
  }, [])
  const vist = egendefinert || drar.current ? lokal : null
  return (
    <label className={`utseendevalg__farge utseendevalg__hjul${egendefinert ? ' utseendevalg__hjul--valgt' : ''}`} style={vist ? { ['--hjulfarge' as string]: vist } : undefined} title={t.utseende.fargehjul}>
      <input
        ref={felt}
        type="color"
        value={lokal}
        aria-label={t.utseende.fargehjul}
        onChange={(e) => {
          drar.current = true
          setLokal(e.target.value)
          sist.current.onLive?.(e.target.value)
        }}
      />
      {egendefinert && (
        <span className="utseendevalg__hake" aria-hidden="true">
          ✓
        </span>
      )}
    </label>
  )
}

interface Props {
  farge: string
  ikon: string | null
  onFarge: (farge: string) => void
  /** Løpende farge mens man drar i fargehjulet (til visning med en gang); `onFarge` kalles når valget er gjort. */
  onFargeLive?: (farge: string) => void
  onIkon: (ikon: string | null) => void
  /** Unik gruppe, så flere velgere på samme side ikke deler radioknapper. */
  gruppe: string
}

/** Fargeprøver og ikonrutenett som radiogrupper — begge kan velges med tastatur. */
export function UtseendeValg({ farge, ikon, onFarge, onFargeLive, onIkon, gruppe }: Props) {
  // Fargen er en av de faste, eller en egen farge valgt med fargehjulet.
  const egendefinert = Boolean(farge) && !FARGEVALG.includes(farge)
  return (
    <div className="utseendevalg">
      <div className="utseendevalg__gruppe" role="radiogroup" aria-label={t.utseende.farge}>
        <span className="utseendevalg__tittel">{t.utseende.farge}</span>
        <div className="utseendevalg__rad">
          {FARGEVALG.map((f) => (
            <label key={f} className="utseendevalg__farge" style={{ background: f }} title={FARGENAVN[f]}>
              <input type="radio" name={`${gruppe}-farge`} value={f} checked={farge === f} onChange={() => onFarge(f)} aria-label={FARGENAVN[f] ?? f} />
              {farge === f && <span className="utseendevalg__hake" aria-hidden="true">✓</span>}
            </label>
          ))}
          <Fargehjul farge={farge} egendefinert={egendefinert} onFarge={onFarge} onLive={onFargeLive} />
        </div>
      </div>
      <div className="utseendevalg__gruppe" role="radiogroup" aria-label={t.utseende.ikon}>
        <span className="utseendevalg__tittel">{t.utseende.ikon}</span>
        <div className="utseendevalg__rad">
          <label className={`utseendevalg__ikon${!ikon ? ' utseendevalg__ikon--valgt' : ''}`} title={t.utseende.ingenIkon}>
            <input type="radio" name={`${gruppe}-ikon`} value="" checked={!ikon} onChange={() => onIkon(null)} aria-label={t.utseende.ingenIkon} />
            <span aria-hidden="true">–</span>
          </label>
          {IKONVALG.map((i) => (
            <label key={i.nokkel} className={`utseendevalg__ikon${ikon === i.nokkel ? ' utseendevalg__ikon--valgt' : ''}`} title={i.navn}>
              <input type="radio" name={`${gruppe}-ikon`} value={i.nokkel} checked={ikon === i.nokkel} onChange={() => onIkon(i.nokkel)} aria-label={i.navn} />
              {createElement(i.ikon, { 'aria-hidden': true })}
            </label>
          ))}
        </div>
      </div>
    </div>
  )
}
