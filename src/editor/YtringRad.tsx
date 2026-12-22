import { useLayoutEffect, useRef, useState } from 'react'
import { t } from '../i18n'
import type { Ytring } from '../domain/types'
import type { KodeKort, SegmentMedKoder } from '../data/segment-repo'
import { tolkTid } from './LeggTilUtsagn'
import { delTekst, type Tekstdel } from './utdrag-markering'
import { ordForYtring } from './ytring-operasjoner'
import type { OrdMedTid } from './ord-avstemming'
import { Button, ValidationMessage } from '@digdir/designsystemet-react'
import { BekreftDialog } from '../components/BekreftDialog'
import { useId } from 'react'
import { Popover } from '@digdir/designsystemet-react'
import { FARGENAVN, FARGEVALG } from '../components/ikonvalg-data'
import { KodeIcon } from '../lerret/ikoner'
import { KodeMerke } from '../components/KodeMerke'
import { ClockIcon, PencilIcon, PauseIcon, PlayIcon, ChevronDownIcon, ChevronUpIcon, StarFillIcon, StarIcon, TrashIcon, TableCellsMergeIcon, TableCellsSplitIcon } from '@navikt/aksel-icons'

function formaterTid(sekunder: number): string {
  sekunder = Math.max(0, sekunder)
  const m = Math.floor(sekunder / 60)
  const s = Math.floor(sekunder % 60)
  return `${m}:${String(s).padStart(2, '0')}`
}

// Merker slik de vanligvis skrives i transkripsjoner.
const MERKER = ['[uhørbart]', '[krysstale]', '(pause)']

interface YtringRadProps {
  ytring: Ytring
  erAktiv: boolean
  aktivtOrdIndeks: number | null
  /** Utsagnet ble nettopp lagt til (utheves en stund). */
  erNy?: boolean
  harMedie: boolean
  visSlaSammenMedNeste: boolean
  /** De kodede utdragene i dette utsagnet (markeres i teksten). */
  utdrag: SegmentMedKoder[]
  onFjernKoding: (segmentId: string) => void
  /** Hvilke kodede sitater (segmenter) som er fremhevet, og å veksle fremhevingen. */
  fremhevede: Set<string>
  /** Koder skjult under dette utsagnet; huskes av editoren, også når man går ut og inn igjen. */
  kodeneSkjult: boolean
  onVeksleKoder: () => void
  onVeksleFremheving: (utdrag: SegmentMedKoder) => void
  /** Endrer fargen på en kode (fra kodechipen under utsagnet). */
  onEndreKodeFarge: (kodeId: string, farge: string) => void
  onSeekTil: (sekund: number) => void
  /** Spiller av akkurat dette utsagnet i opptaket, eller pauser det mens det spilles. */
  onSpillAv: () => void
  spillerNa: boolean
  onLagreTekst: (nyTekst: string) => void
  onEndreTaler: (nyttNavn: string) => void
  onSlaSammenMedNeste: () => void
  onSplitt: (tekstposisjon: number) => void
  /** Åpner kodeverktøyet for hele utsagnet (knappen «Kod»). */
  onKodHele: (anker: DOMRect) => void
  /** Setter tidspunktet for utsagnet for hånd. */
  onSettTid: (sekund: number) => void
  /** Tidspunktet må ligge mellom nabo-utsagnene som har tidspunkt. */
  tidsgrenser: { min: number; max: number | null }
}

export function YtringRad({
  ytring,
  erAktiv,
  aktivtOrdIndeks,
  erNy,
  harMedie,
  visSlaSammenMedNeste,
  utdrag,
  onFjernKoding,
  fremhevede,
  kodeneSkjult,
  onVeksleKoder,
  onVeksleFremheving,
  onEndreKodeFarge,
  onSeekTil,
  onSpillAv,
  spillerNa,
  onLagreTekst,
  onEndreTaler,
  onSlaSammenMedNeste,
  onSplitt,
  onKodHele,
  onSettTid,
  tidsgrenser,
}: YtringRadProps) {
  const [tidUtkast, setTidUtkast] = useState<string | null>(null)
  const [tidFeil, setTidFeil] = useState<string | null>(null)
  const [redigerer, setRedigerer] = useState(false)
  // Med opptak har alle ord en tid (ekte fra transkribering, ellers anslått), så de lyser opp mens opptaket spilles.
  const ordliste = harMedie ? ordForYtring(ytring) : (ytring.ordTidskoder ?? [])
  const [fjernKandidat, setFjernKandidat] = useState<SegmentMedKoder | null>(null)
  const [utkast, setUtkast] = useState(ytring.tekst)
  const [sisteKjenteTekst, setSisteKjenteTekst] = useState(ytring.tekst)
  const [talerRedigering, setTalerRedigering] = useState<string | null>(null)
  const [markorPos, setMarkorPos] = useState<number | null>(null)
  const settMarkorEtter = useRef<number | null>(null)
  const tekstfeltRef = useRef<HTMLTextAreaElement>(null)
  const redigeringRef = useRef<HTMLDivElement>(null)

  // Hold utkastet i synk når teksten endres utenfra (f.eks. søk-og-erstatt),
  // men ikke mens brukeren har en pågående redigering.
  if (ytring.tekst !== sisteKjenteTekst) {
    setSisteKjenteTekst(ytring.tekst)
    if (!redigerer) setUtkast(ytring.tekst)
  }

  useLayoutEffect(() => {
    if (settMarkorEtter.current === null) return
    const felt = tekstfeltRef.current
    const pos = settMarkorEtter.current
    settMarkorEtter.current = null
    if (felt) {
      felt.focus()
      felt.setSelectionRange(pos, pos)
    }
  }, [utkast])

  function lagreTaler() {
    if (talerRedigering !== null && talerRedigering.trim() && talerRedigering.trim() !== ytring.taler) onEndreTaler(talerRedigering.trim())
    setTalerRedigering(null)
  }

  function lagreTid() {
    const sek = tolkTid(tidUtkast ?? '')
    if (sek === null) return setTidFeil(t.editor.ugyldigTid)
    if (sek < tidsgrenser.min || (tidsgrenser.max !== null && sek > tidsgrenser.max)) return setTidFeil(t.editor.tidUtenforGrenser(formaterTid(tidsgrenser.min), tidsgrenser.max === null ? null : formaterTid(tidsgrenser.max)))
    onSettTid(sek)
    setTidUtkast(null)
    setTidFeil(null)
  }

  function startRediger() {
    setUtkast(ytring.tekst)
    setRedigerer(true)
  }

  function avsluttRediger(e: React.FocusEvent<HTMLTextAreaElement>) {
    if (utkast !== ytring.tekst) onLagreTekst(utkast)
    // Ikke avslutt redigeringen når fokus bare flytter seg til kodevelgeren
    // (den tar fokus selv for å gjøre tallsnarveiene tilgjengelige).
    const flytterInnenforRedigering = e.relatedTarget && redigeringRef.current?.contains(e.relatedTarget)
    if (!flytterInnenforRedigering) setRedigerer(false)
  }

  function settInnMerke(merke: string) {
    const felt = tekstfeltRef.current
    const posisjon = felt?.selectionStart ?? utkast.length
    const foer = utkast.slice(0, posisjon)
    const etter = utkast.slice(posisjon)
    const ny = `${foer}${foer && !foer.endsWith(' ') ? ' ' : ''}${merke}${etter && !etter.startsWith(' ') ? ' ' : ''}${etter}`
    // Markøren settes etter det innsatte merket når teksten er oppdatert (se useLayoutEffect).
    settMarkorEtter.current = foer.length + (foer && !foer.endsWith(' ') ? 1 : 0) + merke.length + (etter && !etter.startsWith(' ') ? 1 : 0)
    setUtkast(ny)
  }

  /** Hvor markøren står i teksten (utsagnet kan bare deles inni teksten). */
  function lesMarkor() {
    const felt = tekstfeltRef.current
    setMarkorPos(felt && felt.selectionStart === felt.selectionEnd ? felt.selectionStart : null)
  }
  const kanDeles = markorPos !== null && markorPos > 0 && markorPos < utkast.length

  function slaSammenHer() {
    if (utkast !== ytring.tekst) onLagreTekst(utkast)
    onSlaSammenMedNeste()
    setRedigerer(false)
  }

  function splittHer() {
    const posisjon = tekstfeltRef.current?.selectionStart ?? null
    if (posisjon === null || posisjon <= 0 || posisjon >= utkast.length) return
    if (utkast !== ytring.tekst) onLagreTekst(utkast)
    onSplitt(posisjon)
    setRedigerer(false)
  }

  // Mens tid eller taler redigeres, vises ikke resten av raden (avspilling, kode, penn), så redigeringen står alene.
  const redigererFelt = tidUtkast !== null || talerRedigering !== null

  return (
    <li data-ytring-id={ytring.id} className={`ytringsrad${erAktiv ? ' ytringsrad--aktiv' : ''}${erNy ? ' ytringsrad--ny' : ''}`}>
      <div className="ytringsrad__header">
        {harMedie && !redigererFelt && (
          <Button
            type="button"
            icon
            variant={spillerNa ? 'primary' : 'tertiary'}
            data-size="sm"
            className="ytringsrad__spill"
            aria-pressed={spillerNa}
            aria-label={spillerNa ? t.editor.pauseUtsagn : t.editor.spillAvUtsagn(formaterTid(ytring.startSekund))}
            title={spillerNa ? t.editor.pauseUtsagn : t.editor.spillAvUtsagnHjelp}
            onClick={onSpillAv}
          >
            {spillerNa ? <PauseIcon aria-hidden="true" /> : <PlayIcon aria-hidden="true" />}
          </Button>
        )}
        {talerRedigering !== null ? null : tidUtkast !== null ? (
          <span className="ytringsrad__tidfelt">
            <input
              className="ytringsrad__tidinput"
              value={tidUtkast}
              aria-label={t.editor.tidspunktForUtsagn}
              aria-invalid={tidFeil !== null}
              placeholder="1:23"
              autoFocus
              onChange={(e) => {
                setTidUtkast(e.target.value)
                setTidFeil(null)
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') lagreTid()
                if (e.key === 'Escape') {
                  setTidUtkast(null)
                  setTidFeil(null)
                }
              }}
            />
            <Button type="button" variant="primary" data-size="sm" onClick={lagreTid}>
              {t.editor.settTidLagre}
            </Button>
            <Button
              type="button"
              variant="tertiary"
              data-size="sm"
              onClick={() => {
                setTidUtkast(null)
                setTidFeil(null)
              }}
            >
              {t.app.avbryt}
            </Button>
            {tidFeil && (
              <ValidationMessage data-size="sm" className="ytringsrad__tidfeil" role="alert">
                {tidFeil}
              </ValidationMessage>
            )}
          </span>
        ) : ytring.tidSatt ? (
          <span className="ytringsrad__felt">
            <button
              type="button"
              className="ytringsrad__tid"
              onClick={() => onSeekTil(ytring.startSekund)}
              aria-label={t.editor.spolTil(formaterTid(ytring.startSekund))}
              disabled={!harMedie}
            >
              {formaterTid(ytring.startSekund)}
            </button>
            <Button type="button" icon variant="tertiary" data-size="sm" aria-label={t.editor.endreTidspunkt(formaterTid(ytring.startSekund))} title={t.editor.endreTidspunkt(formaterTid(ytring.startSekund))} onClick={() => setTidUtkast(formaterTid(ytring.startSekund))}>
              <PencilIcon aria-hidden="true" />
            </Button>
          </span>
        ) : (
          <Button type="button" variant="tertiary" data-size="sm" className="ytringsrad__settid" onClick={() => setTidUtkast('')}>
            <ClockIcon aria-hidden="true" />
            {t.editor.settTidspunkt}
          </Button>
        )}

        {tidUtkast !== null ? null : talerRedigering === null ? (
          <span className="ytringsrad__felt">
            <button type="button" className="ytringsrad__taler" onClick={() => setTalerRedigering(ytring.taler)}>
              {ytring.taler}
            </button>
            <Button type="button" icon variant="tertiary" data-size="sm" aria-label={t.editor.endreTalernavn(ytring.taler)} title={t.editor.endreTalernavn(ytring.taler)} onClick={() => setTalerRedigering(ytring.taler)}>
              <PencilIcon aria-hidden="true" />
            </Button>
          </span>
        ) : (
          <span className="ytringsrad__tidfelt">
            <input
              className="ytringsrad__taler-felt"
              value={talerRedigering}
              aria-label={t.editor.nyttTalernavn}
              autoFocus
              onChange={(e) => setTalerRedigering(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') lagreTaler()
                if (e.key === 'Escape') setTalerRedigering(null)
              }}
            />
            <Button type="button" variant="primary" data-size="sm" onClick={lagreTaler}>
              {t.editor.settTidLagre}
            </Button>
            <Button type="button" variant="tertiary" data-size="sm" onClick={() => setTalerRedigering(null)}>
              {t.app.avbryt}
            </Button>
          </span>
        )}

        {!redigererFelt && (
        <span className="ytringsrad__kodgruppe">
        <Button type="button" variant="tertiary" data-size="sm" className="ytringsrad__kod" aria-label={t.editor.kodHeleUtsagnet} title={t.editor.kodHeleUtsagnet} onClick={(e) => onKodHele(e.currentTarget.getBoundingClientRect())}>
          <KodeIcon aria-hidden="true" />
          {t.editor.kod}
        </Button>

        {/* Penn ved «Kod»: å trykke på teksten åpner også redigering, men pennen viser at det går an. */}
        {!redigerer && (
          <Button type="button" icon variant="tertiary" data-size="sm" className="ytringsrad__rediger" aria-label={t.editor.redigerUtsagnet} title={t.editor.redigerUtsagnetHjelp} onClick={startRediger}>
            <PencilIcon aria-hidden="true" />
          </Button>
        )}
        </span>
        )}
      </div>

      {redigerer ? (
        <div className="ytringsrad__redigering" ref={redigeringRef}>
          <textarea
            ref={tekstfeltRef}
            className="ytringsrad__tekstfelt"
            value={utkast}
            aria-label={t.editor.redigerYtring(ytring.taler, formaterTid(ytring.startSekund))}
            onChange={(e) => {
              setUtkast(e.target.value)
              setMarkorPos(e.target.selectionStart === e.target.selectionEnd ? e.target.selectionStart : null)
            }}
            onSelect={lesMarkor}
            onKeyUp={lesMarkor}
            onClick={lesMarkor}
            onBlur={avsluttRediger}
            autoFocus
          />
          <div className="ytringsrad__redigeringsverktoy">
            <span className="ytringsrad__verktoy-tittel">{t.editor.settInnMerke}</span>
            {MERKER.map((merke) => (
              <Button key={merke} type="button" variant="secondary" data-size="sm" title={t.editor.merkeHjelp[merke] ?? ''} onMouseDown={(e) => e.preventDefault()} onClick={() => settInnMerke(merke)}>
                {merke}
              </Button>
            ))}
            <span className="ytringsrad__redigeringsrad">
            <Button type="button" variant="secondary" data-size="sm" disabled={!kanDeles} title={t.editor.splittHjelp} onMouseDown={(e) => e.preventDefault()} onClick={splittHer}>
              <TableCellsSplitIcon aria-hidden="true" />
              {t.editor.splittHer}
            </Button>
            {visSlaSammenMedNeste && (
              <Button type="button" variant="secondary" data-size="sm" onMouseDown={(e) => e.preventDefault()} onClick={slaSammenHer}>
                <TableCellsMergeIcon aria-hidden="true" />
                {t.editor.slaSammenMedNeste}
              </Button>
            )}
            </span>
          </div>
          <p className="ytringsrad__splitthjelp" role="status">
            {kanDeles ? t.editor.klarTilAaDele : t.editor.splittHvordan}
          </p>
        </div>
      ) : (
        <>
        <p
          className="ytringsrad__tekst"
          onClick={() => {
            // Å markere tekst (for å kode den) skal ikke åpne redigering.
            if (!window.getSelection()?.isCollapsed) return
            startRediger()
          }}
        >
          {ordliste.length > 0 ? (
            ordMedDeler(ordliste, utdrag).map(({ ord, i, deler }) => (
              <span
                key={i}
                className={i === aktivtOrdIndeks ? 'ytringsrad__ord ytringsrad__ord--aktiv' : 'ytringsrad__ord'}
                onClick={(e) => {
                  e.stopPropagation()
                  if (!window.getSelection()?.isCollapsed) return
                  // Med opptak spoler et trykk til ordet (dobbeltklikk retter teksten); uten opptak åpnes rettingen med en gang.
                  if (harMedie && !ord.ny) onSeekTil(ord.start)
                  else startRediger()
                }}
                onDoubleClick={startRediger}
              >
                {deler.map((del, j) => (
                  <Delvisning key={j} del={del} />
                ))}
              </span>
            ))
          ) : (
            delTekst(ytring.tekst, utdrag).map((del, i) => <Delvisning key={i} del={del} />)
          )}
        </p>
        {utdrag.length > 0 && (
          <>
            <button
              type="button"
              className="ytringsrad__kodeveksle"
              aria-expanded={!kodeneSkjult}
              onClick={onVeksleKoder}
            >
              {kodeneSkjult ? <ChevronDownIcon aria-hidden="true" /> : <ChevronUpIcon aria-hidden="true" />}
              {kodeneSkjult ? t.editor.visKodene(utdrag.length) : t.editor.skjulKodene(utdrag.length)}
            </button>
            {!kodeneSkjult && (
              <ul className="ytringsrad__kodelinje" aria-label={t.editor.kodedeUtdrag}>
                {utdrag.map((u) => (
                  <li key={u.id}>
                    <span className="ytringsrad__kodelinje-chips">
                      {u.koder.map((k) => (
                        <KodeChip key={k.id} kode={k} onFarge={(f) => onEndreKodeFarge(k.id, f)} />
                      ))}
                    </span>
                    <span className="ytringsrad__kodelinje-tekst">«{u.tekstutdrag.length > 60 ? `${u.tekstutdrag.slice(0, 57)}…` : u.tekstutdrag}»</span>
                    <Button
                      type="button"
                      icon
                      variant="tertiary"
                      data-color="brand2"
                      data-size="sm"
                      aria-pressed={fremhevede.has(u.id)}
                      aria-label={fremhevede.has(u.id) ? t.editor.fjernFremheving(u.tekstutdrag.slice(0, 30)) : t.editor.fremhevSitat(u.tekstutdrag.slice(0, 30))}
                      title={fremhevede.has(u.id) ? t.editor.fremhevet : t.editor.fremhevHjelp}
                      onClick={() => onVeksleFremheving(u)}
                    >
                      {fremhevede.has(u.id) ? <StarFillIcon aria-hidden="true" /> : <StarIcon aria-hidden="true" />}
                    </Button>
                    <Button type="button" icon variant="tertiary" data-color="danger" data-size="sm" aria-label={t.editor.fjernKoding(u.tekstutdrag.slice(0, 30))} title={t.editor.fjernKodingTittel} onClick={() => setFjernKandidat(u)}>
                      <TrashIcon aria-hidden="true" />
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
        </>
      )}
      {fjernKandidat && (
        <BekreftDialog
          tittel={t.editor.fjernKodingBekreftTittel}
          tekst={t.editor.fjernKodingBekreftTekst(fjernKandidat.tekstutdrag.length > 60 ? `${fjernKandidat.tekstutdrag.slice(0, 57)}…` : fjernKandidat.tekstutdrag)}
          bekreftTekst={t.editor.fjernKodingBekreft}
          onBekreft={() => {
            onFjernKoding(fjernKandidat.id)
            setFjernKandidat(null)
          }}
          onAvbryt={() => setFjernKandidat(null)}
        />
      )}
    </li>
  )
}

/** Én del av teksten: vanlig, eller markert med fargen til koden(e) den er kodet med. */
function Delvisning({ del }: { del: Tekstdel }) {
  if (del.koder.length === 0) return <>{del.tekst}</>
  return (
    <mark className="ytringsrad__koding" style={{ ['--kodefarge' as string]: del.koder[0].farge }} title={t.editor.kodetMed(del.koder.map((k) => k.navn).join(', '))}>
      {del.tekst}
    </mark>
  )
}

/**
 * Hvert ord delt i biter etter hvilke koder som dekker dem, slik at utvalg midt i et ord
 * markeres nøyaktig som i vanlig tekst (ordene antas å være skilt med mellomrom i utsagnsteksten).
 */
function ordMedDeler(ordliste: OrdMedTid[], utdrag: SegmentMedKoder[]) {
  const tekst = ordliste.map((o) => o.ord).join(' ')
  const deler = delTekst(tekst, utdrag)
  // Én oppføring per tegn: hvilke koder som dekker det.
  const kodeVedPos: { koder: KodeKort[] }[] = []
  for (const d of deler) for (let i = 0; i < d.tekst.length; i++) kodeVedPos.push({ koder: d.koder })
  let pos = 0
  return ordliste.map((ord, i) => {
    const slutt = pos + ord.ord.length + (i < ordliste.length - 1 ? 1 : 0)
    const biter: Tekstdel[] = []
    for (let p = pos; p < slutt; p++) {
      const koder = kodeVedPos[p]?.koder ?? []
      const tegn = tekst[p]
      const forrige = biter[biter.length - 1]
      if (forrige && forrige.koder.map((k) => k.id).join() === koder.map((k) => k.id).join()) forrige.tekst += tegn
      else biter.push({ tekst: tegn, koder, segmentIder: [] })
    }
    pos = slutt
    return { ord, i, deler: biter }
  })
}

/** Kodens navn og farge; trykk for å velge en annen farge. */
function KodeChip({ kode, onFarge }: { kode: KodeKort; onFarge: (farge: string) => void }) {
  const id = useId()
  return (
    <>
      <button type="button" className="ytringsrad__kodechip" style={{ ['--kodefarge' as string]: kode.farge }} popovertarget={id} aria-label={t.editor.endreFargePaa(kode.navn)} title={t.editor.endreFarge}>
        <KodeMerke farge={kode.farge} ikon={kode.ikon} />
        {kode.navn}
      </button>
      <Popover id={id} placement="bottom-start" className="kodefargevalg">
        <span className="kodefargevalg__tittel">{t.editor.farge}</span>
        <div className="kodemarkering__farger" role="radiogroup" aria-label={t.editor.endreFargePaa(kode.navn)}>
          {FARGEVALG.map((f) => (
            <label key={f} className="kodemarkering__farge" style={{ background: f }} title={FARGENAVN[f]}>
              <input type="radio" name={`kodefarge-${id}`} value={f} checked={kode.farge === f} onChange={() => onFarge(f)} aria-label={FARGENAVN[f] ?? f} />
              {kode.farge === f && <span aria-hidden="true">✓</span>}
            </label>
          ))}
        </div>
      </Popover>
    </>
  )
}
