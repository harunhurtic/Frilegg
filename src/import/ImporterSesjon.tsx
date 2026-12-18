import { useCallback, useEffect, useRef, useState } from 'react'
import { t } from '../i18n'
import { hentKommandoBehandler } from '../core/commands'
import { byggImporterSesjonKommando } from '../core/sesjon-kommandoer'
import { grupperFiler, erStottetFil, STOTTEDE_ENDELSER } from './grupper-filer'
import { tolkTranskripsjonsfil, STOTTEDE_TRANSKRIPSJONSFORMATER } from './tolk'
import { nesteDeltakerKode } from './tolk-tekst'
import { formaterBytes, harPlassTil, hentPlass } from '../data/lagringsplass'
import { lagreMedieIOpfs } from './medielagring'
import { APNE_LAGRING_HENDELSE, hentFullModus, VELG_MAPPE_HENDELSE } from '../lagring/full-lagring'
import { MEDIEMAPPE_ENDRET, mediemappenavn } from '../lagring/medie-mappe'
import type { TolketTranskripsjon } from './typer'
import { Transkriberingspanel } from '../transkribering/Transkriberingspanel'
import { deltTranskriberingsko } from '../transkribering/ko'
import type { Modellstorrelse, Transkriberingssprak } from '../transkribering/modellregister'
import { Button, Paragraph, Spinner, Tag, Textfield } from '@digdir/designsystemet-react'
import { CheckmarkCircleIcon, PlusIcon, TrashIcon, UploadIcon } from '@navikt/aksel-icons'
import { visVarsel } from '../components/varsler'
import { APNE_KO_HENDELSE } from '../transkribering/ko'
import { Dialogvindu } from '../components/Dialogvindu'
import { medieSlag, tekstSlag } from './filtype'

type Status = 'venter' | 'tolker' | 'klar' | 'feil' | 'importerer' | 'importert'

interface Kandidat {
  id: string
  navn: string
  medieFil: File | null
  transkripsjonFil: File | null
  deltakerKode: string
  dato: string
  moderator: string
  status: Status
  tolket: TolketTranskripsjon | null
  talerOmdoping: Record<string, string>
  feilmelding: string | null
  /** Feilen kom da filene skulle legges til (ikke ved tolking av filen), for eksempel for lite plass. */
  feilVedLagring?: boolean
  kilde: 'opplastet' | 'maskin' | 'tekstfil'
  /** Valgt å transkribere lokalt: filen legges i transkriberingskøen når «Legg til data» trykkes (teksten kommer av seg selv). */
  koValg?: { sprak: Transkriberingssprak; storrelse: Modellstorrelse; varighetSekunder: number }
}

interface ImporterSesjonProps {
  prosjektId: string
  /** Deltakerkoder som allerede finnes, slik at nye kandidater får neste ledige kode. */
  eksisterendeKoder?: string[]
  onLukk: () => void
  onFullfort: () => void
  /** Filer som legges til av seg selv når dialogen åpnes (brukes av introduksjonen til å vise hvordan opplasting ser ut). */
  forhandsfiler?: File[]
  /** Millisekunder før forhåndsfilene «slippes inn» (så man ser den tomme dialogen først). */
  forhandsforsinkelse?: number
}

function dagensDato(): string {
  return new Date().toISOString().slice(0, 10)
}

/** Filene er større enn plassen som er igjen i nettleseren: forklarer hva som skjer, og hva man kan gjøre (se full-lagring.ts). */
function PlassMangelMelding({ trengs, ledig }: { trengs: number; ledig: number }) {
  // Mappen kan bli tilgjengelig (eller forsvinne) mens vinduet er åpent.
  const [, oppdater] = useState(0)
  useEffect(() => {
    const endret = () => oppdater((v) => v + 1)
    window.addEventListener(MEDIEMAPPE_ENDRET, endret)
    return () => window.removeEventListener(MEDIEMAPPE_ENDRET, endret)
  }, [])
  const modus = hentFullModus()
  const tekst =
    modus === 'mappe'
      ? t.lagringFane.forLiteMappe(formaterBytes(trengs), formaterBytes(ledig), mediemappenavn() ?? '')
      : modus === 'velg-mappe'
        ? t.lagringFane.forLiteVelgMappe(formaterBytes(trengs), formaterBytes(ledig))
        : t.lagringFane.forLiteKunNettleser(formaterBytes(trengs), formaterBytes(ledig))
  return (
    <div className="importkandidat__plassmangel" role="alert">
      <p className="importkandidat__advarsel">{tekst}</p>
      {modus !== 'mappe' && (
        <div className="importkandidat__plassknapper">
          {modus === 'velg-mappe' && (
            <Button type="button" variant="primary" data-size="sm" onClick={() => window.dispatchEvent(new Event(VELG_MAPPE_HENDELSE))}>
              {t.lagringFane.velgMappeKnapp}
            </Button>
          )}
          <Button type="button" variant="secondary" data-size="sm" onClick={() => window.dispatchEvent(new Event(APNE_LAGRING_HENDELSE))}>
            {t.lagringFane.varselSe}
          </Button>
        </div>
      )}
    </div>
  )
}

export function ImporterSesjon({ prosjektId, eksisterendeKoder = [], onLukk, onFullfort, forhandsfiler, forhandsforsinkelse = 0 }: ImporterSesjonProps) {
  const [kandidater, setKandidater] = useState<Kandidat[]>([])
  const filInput = useRef<HTMLInputElement>(null)
  const [noeImportert, setNoeImportert] = useState(false)
  const [avviste, setAvviste] = useState<string[]>([])
  const [drarOver, setDrarOver] = useState(false)
  // Er filene større enn plassen som er igjen i nettleseren, sies det fra før man legger dem til.
  const [plassMangel, setPlassMangel] = useState<{ trengs: number; ledig: number } | null>(null)

  const oppdaterKandidat = useCallback((id: string, endring: Partial<Kandidat>) => {
    setKandidater((forrige) => forrige.map((k) => (k.id === id ? { ...k, ...endring } : k)))
  }, [])

  const totalStorrelse = kandidater.filter((k) => k.status !== 'importert').reduce((sum, k) => sum + (k.medieFil?.size ?? 0) + (k.transkripsjonFil?.size ?? 0), 0)
  useEffect(() => {
    let avbrutt = false
    // Samme regel som når filene lagres (harPlassTil): ikke mer enn det som er igjen, og litt holdes av til databasen.
    void Promise.all([hentPlass(), harPlassTil(totalStorrelse)]).then(([p, harPlass]) => {
      if (avbrutt) return
      setPlassMangel(p && !harPlass && totalStorrelse > 0 ? { trengs: totalStorrelse, ledig: Math.max(0, p.kvote - p.brukt) } : null)
    })
    return () => {
      avbrutt = true
    }
  }, [totalStorrelse])

  async function tolkForKandidat(id: string, fil: File) {
    oppdaterKandidat(id, { status: 'tolker' })
    try {
      const tolket = await tolkTranskripsjonsfil(fil.name, fil)
      oppdaterKandidat(id, { status: 'klar', tolket, feilmelding: null })
    } catch (feil) {
      oppdaterKandidat(id, {
        status: 'feil',
        feilmelding: feil instanceof Error ? feil.message : String(feil),
      })
    }
  }

  function leggTilFiler(filer: FileList | File[]) {
    // Bare video, lyd og transkripsjoner kan lastes opp; andre filer (pdf, PowerPoint osv.) sies fra om.
    const alle = [...filer]
    const stottet = alle.filter((f) => erStottetFil(f.name))
    setAvviste(alle.filter((f) => !erStottetFil(f.name)).map((f) => f.name))
    const grupper = grupperFiler(stottet)
    const brukteKoder = [...eksisterendeKoder, ...kandidater.map((k) => k.deltakerKode)]
    const nyeKandidater: Kandidat[] = grupper.map((g) => {
      const deltakerKode = nesteDeltakerKode(brukteKoder)
      brukteKoder.push(deltakerKode)
      return {
      id: g.id,
      navn: g.navn,
      medieFil: g.medieFil,
      transkripsjonFil: g.transkripsjonFil,
      deltakerKode,
      dato: dagensDato(),
      moderator: '',
      status: g.transkripsjonFil ? 'venter' : 'klar',
      tolket: null,
      talerOmdoping: {},
      feilmelding: null,
      kilde: 'opplastet' as const,
    }
    })
    setKandidater((forrige) => [...forrige, ...nyeKandidater])
    for (const k of nyeKandidater) {
      if (k.transkripsjonFil) tolkForKandidat(k.id, k.transkripsjonFil)
    }
  }

  // Eksempelfiler (fra introduksjonen) legges til én gang: når dialogen åpnes, eller når de dukker opp mens dialogen står åpen.
  const forhandsLagtTil = useRef(false)
  useEffect(() => {
    if (!forhandsfiler || forhandsfiler.length === 0 || forhandsLagtTil.current) return
    const leggTil = () => {
      forhandsLagtTil.current = true
      leggTilFiler(forhandsfiler)
    }
    if (forhandsforsinkelse <= 0) {
      leggTil()
      return
    }
    const id = window.setTimeout(leggTil, forhandsforsinkelse)
    return () => window.clearTimeout(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [forhandsfiler])

  /** Åpner filvelgeren for en transkripsjon til akkurat denne kandidaten. */
  function lastOppTranskripsjonFor(id: string) {
    const velger = document.createElement('input')
    velger.type = 'file'
    velger.accept = STOTTEDE_TRANSKRIPSJONSFORMATER.join(',')
    velger.onchange = () => {
      const fil = velger.files?.[0]
      if (!fil) return
      oppdaterKandidat(id, { transkripsjonFil: fil })
      void tolkForKandidat(id, fil)
    }
    velger.click()
  }

  function handterDrop(ev: React.DragEvent) {
    ev.preventDefault()
    setDrarOver(false)
    if (ev.dataTransfer.files.length > 0) leggTilFiler(ev.dataTransfer.files)
  }

  async function importerKandidat(k: Kandidat): Promise<{ sesjonId: string; filsti: string | null } | null> {
    oppdaterKandidat(k.id, { status: 'importerer' })
    try {
      const medie = k.medieFil ? await lagreMedieIOpfs(k.id, k.medieFil) : null
      const grunnlag: TolketTranskripsjon = k.tolket ?? {
        talere: [],
        ytringer: [],
        advarsler: [],
        harTidskoder: false,
      }
      const omdopt: TolketTranskripsjon = {
        ...grunnlag,
        ytringer: grunnlag.ytringer.map((y) => ({
          ...y,
          taler: y.taler ? (k.talerOmdoping[y.taler] ?? y.taler) : y.taler,
        })),
      }
      const { kommando, sesjonId } = await byggImporterSesjonKommando({
        prosjektId,
        deltakerKode: k.deltakerKode.trim() || 'P01',
        dato: k.dato,
        moderator: k.moderator,
        guide: '',
        medie,
        transkripsjon: omdopt,
        // En tekstfil (.txt eller .docx) uten tidskoder får kilden «Tekstfil», og utsagnene får ikke et tidspunkt før man setter det selv.
        kilde: k.transkripsjonFil && k.tolket && !k.tolket.harTidskoder && tekstSlag(k.transkripsjonFil) !== 'transkripsjon' ? 'tekstfil' : k.kilde,
      })
      await hentKommandoBehandler().utfor(kommando)
      oppdaterKandidat(k.id, { status: 'importert' })
      setNoeImportert(true)
      return { sesjonId, filsti: medie?.filsti ?? null }
    } catch (feil) {
      oppdaterKandidat(k.id, {
        status: 'feil',
        feilmelding: feil instanceof Error ? feil.message : String(feil),
        feilVedLagring: true,
      })
      return null
    }
  }

  /** Legger alle klare filer til. De som er valgt for lokal transkribering, havner i køen (teksten kommer av seg selv), og det sies fra samlet. */
  async function importerAlleKlare() {
    let medier = 0
    let transkripsjoner = 0
    let ko = 0
    for (const k of kandidater) {
      if (k.status !== 'klar') continue
      const importert = await importerKandidat(k)
      if (!importert) continue
      if (k.medieFil) medier++
      if (k.transkripsjonFil) transkripsjoner++
      if (k.koValg && k.medieFil) {
        deltTranskriberingsko.leggTil({
          id: k.id,
          navn: k.navn,
          maal: { prosjektId, sesjonId: importert.sesjonId },
          filsti: importert.filsti ?? undefined,
          fil: k.medieFil,
          varighetSekunder: k.koValg.varighetSekunder,
          sprak: k.koValg.sprak,
          storrelse: k.koValg.storrelse,
        })
        ko++
      }
    }
    if (medier + transkripsjoner === 0) return
    const deler = [medier > 0 ? t.importer.antallMedier(medier) : null, transkripsjoner > 0 ? t.importer.antallTranskripsjoner(transkripsjoner) : null].filter(Boolean).join(' og ')
    visVarsel({
      tittel: t.importer.filerLagtTilTittel,
      tekst: `${deler} lagt til.${ko > 0 ? ` ${t.importer.antallIKo(ko)}` : ''}`,
      handling: ko > 0 ? { tekst: t.importer.apneKo, utfor: () => window.dispatchEvent(new Event(APNE_KO_HENDELSE)) } : undefined,
      // Bare en kort bekreftelse (lenger når det er en knapp å trykke på), så den ikke blir stående over resten.
      varighetMs: ko > 0 ? 15000 : 7000,
    })
    onFullfort()
  }

  function lukk() {
    if (noeImportert) onFullfort()
    onLukk()
  }

  // Når alle filene er lagt til, lukkes dialogen av seg selv. Transkriberinger som
  // fortsatt pågår, vises i dataoversikten.
  const alleLagtTil = kandidater.length > 0 && kandidater.every((k) => k.status === 'importert')
  useEffect(() => {
    if (alleLagtTil) {
      onFullfort()
      onLukk()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [alleLagtTil])

  const harKlare = kandidater.some((k) => k.status === 'klar')
  const grupper = (['video', 'lyd', 'tekst'] as const)
    .map((nokkel) => ({
      nokkel,
      tittel: t.importer.grupper[nokkel],
      kandidater: kandidater.filter((k) => (k.medieFil ? medieSlag(k.medieFil) : 'tekst') === nokkel),
    }))
    .filter((g) => g.kandidater.length > 0)

  return (
    <Dialogvindu
      tittel={t.importer.tittel}
      onLukk={lukk}
      stor
      handlinger={
        kandidater.length > 0 ? (
          <>
            <Button
              variant="primary"
              disabled={!harKlare || kandidater.some((k) => k.status === 'tolker' || k.status === 'importerer')}
              aria-busy={kandidater.some((k) => k.status === 'importerer') || undefined}
              onClick={() => void importerAlleKlare()}
            >
              {kandidater.some((k) => k.status === 'importerer') ? <Spinner aria-hidden="true" /> : <PlusIcon aria-hidden="true" />}
              {t.importer.leggTilAlle}
            </Button>
            <Button variant="secondary" onClick={() => filInput.current?.click()}>
              <UploadIcon aria-hidden="true" />
              {t.importer.lastOppFlere}
            </Button>
          </>
        ) : undefined
      }
    >
      {/* Filer kan slippes hvor som helst i vinduet, også etter at de første er lagt til (uten å trykke «Last opp flere filer»). */}
      <div
        className={`importer${drarOver ? ' importer--drar' : ''}`}
        onDragOver={(ev) => {
          if (!ev.dataTransfer.types.includes('Files')) return
          ev.preventDefault()
          setDrarOver(true)
        }}
        onDragLeave={(ev) => {
          if (!ev.currentTarget.contains(ev.relatedTarget as Node | null)) setDrarOver(false)
        }}
        onDrop={handterDrop}
      >
        {kandidater.length === 0 && (
          <div className="importer__slippfelt">
            <UploadIcon aria-hidden="true" className="importer__ikon" />
            <Paragraph className="importer__slipptittel">{t.importer.slippFiler}</Paragraph>
            <Paragraph data-size="sm" className="importer__slippfelt-hjelp">
              {t.importer.slippFilerTekst}
            </Paragraph>
            <Paragraph data-size="sm" className="importer__slippfelt-hjelp">
              {t.importer.slippTekstfilHjelp}
            </Paragraph>
            <Button variant="primary" onClick={() => filInput.current?.click()}>
              {t.importer.velgFiler}
            </Button>
          </div>
        )}
        <input
          ref={filInput}
          type="file"
          multiple
          hidden
          accept={STOTTEDE_ENDELSER.join(',')}
          onChange={(ev) => {
            if (ev.target.files) leggTilFiler(ev.target.files)
            ev.target.value = ''
          }}
        />

        {plassMangel && <PlassMangelMelding trengs={plassMangel.trengs} ledig={plassMangel.ledig} />}

        {avviste.length > 0 && (
          <p className="importkandidat__advarsel" role="alert">
            {t.importer.filerIkkeStottet(avviste)}
          </p>
        )}

        {/* Filene grupperes etter type, så det er lett å se hva som er lastet opp. */}
        <div className="importer__grupper">
          {grupper.map((gruppe) => (
            <section key={gruppe.nokkel} className="importer__gruppe" aria-labelledby={`importgruppe-${gruppe.nokkel}`}>
              <h3 id={`importgruppe-${gruppe.nokkel}`} className="importer__gruppetittel">
                {gruppe.tittel}
              </h3>
              <ul className="importer__liste">
                {gruppe.kandidater.map((k) => (
                  <li key={k.id} className="importkandidat">
                    <div className="importkandidat__header">
                      <strong>{k.navn}</strong>
                      {k.medieFil && <Tag data-size="sm" data-color="info">{t.importer.filtype[medieSlag(k.medieFil)]}</Tag>}
                      {k.transkripsjonFil && <Tag data-size="sm" data-color="success">{t.importer.filtype[tekstSlag(k.transkripsjonFil)]}</Tag>}
                      {!k.transkripsjonFil && !k.koValg && <span className="importkandidat__advarsel">{k.medieFil ? t.importer.manglerTranskripsjonMedie : t.importer.manglerTranskripsjon}</span>}
                    </div>

                    <div className="importkandidat__felt">
                      <Textfield label={t.importer.deltakerkode} value={k.deltakerKode} onChange={(ev) => oppdaterKandidat(k.id, { deltakerKode: ev.target.value })} />
                      <Textfield label={t.importer.dato} type="date" value={k.dato} onChange={(ev) => oppdaterKandidat(k.id, { dato: ev.target.value })} />
                      <Textfield label={t.importer.moderator} value={k.moderator} onChange={(ev) => oppdaterKandidat(k.id, { moderator: ev.target.value })} />
                    </div>

                    {k.status === 'tolker' && <Paragraph data-size="sm">{t.importer.tolkerFil}</Paragraph>}
                    {k.status === 'feil' && <p className="importkandidat__advarsel" role="alert">{k.feilVedLagring ? t.importer.feilVedLagring : `${t.importer.feilVedTolking}:`} {k.feilmelding}</p>}

                    {k.status === 'importerer' && (
                      <div className="importkandidat__lagrer" role="status">
                        <Paragraph data-size="sm">{t.importer.legger}</Paragraph>
                        <progress aria-label={t.importer.legger} />
                      </div>
                    )}

                      {k.koValg && k.status !== 'importert' && (
                        <div className="importkandidat__iko" role="status">
                          <CheckmarkCircleIcon aria-hidden="true" />
                          <div className="importkandidat__ikotekst">
                            <span>{t.importer.koPlanlagt}</span>
                            <Button type="button" variant="tertiary" data-size="sm" onClick={() => oppdaterKandidat(k.id, { koValg: undefined })}>
                              {t.importer.koAngre}
                            </Button>
                          </div>
                        </div>
                      )}

                    {k.medieFil && !k.transkripsjonFil && !k.koValg && k.status !== 'importert' && k.status !== 'importerer' && (
                      <div className="importkandidat__transkripsjonsvalg">
                        <strong>{t.importer.transkripsjonsvalgTittel}</strong>
                        <Paragraph data-size="sm">{t.importer.transkripsjonsvalgHjelp}</Paragraph>
                        <Button variant="secondary" onClick={() => lastOppTranskripsjonFor(k.id)}>
                          <UploadIcon aria-hidden="true" />
                          {t.importer.lastOppTranskripsjon}
                        </Button>
                      </div>
                    )}

                    {k.medieFil && !k.transkripsjonFil && !k.koValg && k.status !== 'importert' && k.status !== 'importerer' && (
                      <Transkriberingspanel
                        fil={k.medieFil}
                        onLeggIKo={(sprak, storrelse, varighetSekunder) => oppdaterKandidat(k.id, { koValg: { sprak, storrelse, varighetSekunder } })}
                      />
                    )}

                    {k.tolket && (
                      <div className="importkandidat__tolkning">
                        <p>
                          {t.importer.talereFunnet(k.tolket.talere.length)} · {t.importer.antallYtringer(k.tolket.ytringer.length)}
                        </p>
                        {k.tolket.talere.length > 0 && (
                          <>
                            <p className="importkandidat__hjelp">{t.importer.omdoepTalerHjelp}</p>
                            <div className="importkandidat__talere">
                              {k.tolket.talere.map((taler) => (
                                <Textfield
                                  key={taler}
                                  label={taler}
                                  value={k.talerOmdoping[taler] ?? taler}
                                  onChange={(ev) => oppdaterKandidat(k.id, { talerOmdoping: { ...k.talerOmdoping, [taler]: ev.target.value } })}
                                />
                              ))}
                            </div>
                          </>
                        )}
                        {k.tolket.advarsler.length > 0 && (
                          <p className="importkandidat__advarsel">
                            {t.importer.advarsler}: {k.tolket.advarsler.join(' ')}
                          </p>
                        )}
                      </div>
                    )}

                    {k.status !== 'importert' && k.status !== 'importerer' && (
                      <div className="importkandidat__handlinger">
                        <Button variant="secondary" data-color="danger" onClick={() => setKandidater((forrige) => forrige.filter((x) => x.id !== k.id))}>
                          <TrashIcon aria-hidden="true" />
                          {t.importer.fjernRad}
                        </Button>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </div>
    </Dialogvindu>
  )
}
