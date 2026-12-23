// Intervjuer: oversikt over materialet i prosjektet. «Legg til data» samler
// alt som setter inn nytt (last opp filer, skriv eller lim inn tekst), og
// hvert intervju kan åpnes eller slettes (og slettingen kan angres).
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Button, Heading, Paragraph, Table, Tag, Tooltip } from '@digdir/designsystemet-react'
import { TagIcon, TrashIcon, PersonIcon, ClockIcon } from '@navikt/aksel-icons'
import { t } from '../i18n'
import { StatusTag, KildeTag, dataInnhold } from '../components/StatusIkoner'
import { nesteSortering, sorterSesjoner, type Sortering, type SorteringsKolonne } from './sortering'
import { EmptyState } from '../components/EmptyState'
import { Dialogvindu } from '../components/Dialogvindu'
import { hentKommandoBehandler } from '../core/commands'
import { byggSlettSesjonKommando } from '../core/sesjon-kommandoer'
import { formaterLangDato } from '../core/format'
import { hentSesjoner, type SesjonMedDeltaker } from '../data/sesjon-repo'
import { ImporterSesjon } from '../import/ImporterSesjon'
import { nesteDeltakerKode } from '../import/tolk-tekst'
import { hentGrupper } from '../data/deltaker-repo'
import { finnManglendeMedier } from '../import/medielagring'
import { Intervjufilter, passerDemografi, type Demografivalg } from './Intervjufilter'
import { Angrevarsel } from '../components/Angrevarsel'
import { Transkripsjonseditor } from '../editor/Transkripsjonseditor'
import { abonnerPaaAnvendt } from '../transkribering/bakgrunn'
import { APNE_KO_HENDELSE, deltTranskriberingsko } from '../transkribering/ko'
import { koStatusTekst, useKoJobber } from '../transkribering/useKoJobber'
import { TranskriberingskoVisning } from '../transkribering/TranskriberingskoVisning'
import { useProsjektNavn } from '../transkribering/useProsjektNavn'
import { abonnerPaaOnsketSesjon, harOnsketSesjon, taOnsketSesjon } from '../transkribering/apne-sesjon'
import { useOnboardingTilstand } from '../onboarding/styring'
import { lagEksempelFiler } from '../onboarding/demo-prosjekt'
import { LeggTilDataMeny } from './intervjuer/LeggTilDataMeny'
import { SkrivTekstDialog } from './intervjuer/SkrivTekstDialog'

interface TranskriberingOgKodingProps {
  prosjektId: string
  /** Kalles når intervjuene er lastet (eller endret), så fanenavnet kan følge med. */
  onSesjonerEndret?: () => void
}

export function TranskriberingOgKoding({ prosjektId, onSesjonerEndret }: TranskriberingOgKodingProps) {
  const [sesjoner, setSesjoner] = useState<SesjonMedDeltaker[] | null>(null)
  const [importerApen, setImporterApen] = useState(false)
  const [koApen, setKoApen] = useState(false)
  // Varselet etter opplasting kan åpne køen.
  useEffect(() => {
    const apne = () => setKoApen(true)
    window.addEventListener(APNE_KO_HENDELSE, apne)
    return () => window.removeEventListener(APNE_KO_HENDELSE, apne)
  }, [])
  const [skrivApen, setSkrivApen] = useState(false)
  const [valgtSesjon, setValgtSesjon] = useState<SesjonMedDeltaker | null>(null)
  // «Gå til sitat»: editoren åpnes ved det kodede sitatet.
  const [fokusSegment, setFokusSegment] = useState<{ id: string; tikk: number } | null>(null)
  const [slettKandidat, setSlettKandidat] = useState<SesjonMedDeltaker | null>(null)
  const [slettet, setSlettet] = useState<string | null>(null)
  const [grupper, setGrupper] = useState<string[]>([])
  const [valgtGruppe, setGruppeFilter] = useState('')
  // Er gruppen ikke lenger i bruk (siste deltaker ble tatt ut av den), gjelder ikke filteret lenger.
  const gruppeFilter = grupper.includes(valgtGruppe) ? valgtGruppe : ''
  const [demografiFilter, setDemografiFilter] = useState<Demografivalg[]>([])
  // Opptak som er fjernet for å spare plass (se Info › Lagring); vises som «Slettet video + transkripsjon» osv.
  const [mangler, setMangler] = useState<Set<string>>(new Set())
  const [sortering, setSortering] = useState<Sortering | null>(null)

  const lastSesjoner = useCallback(() => {
    hentSesjoner(prosjektId).then((liste) => {
      setSesjoner(liste)
      onSesjonerEndret?.()
    })
    hentGrupper(prosjektId).then(setGrupper)
  }, [prosjektId, onSesjonerEndret])

  useEffect(() => {
    lastSesjoner()
  }, [lastSesjoner])

  // Hvilke opptak som er fjernet for å spare plass: sjekkes når listen lastes og når lagringen endres (eksempeldataene i gjennomgangen har ingen ekte filer).
  const erDemo = useOnboardingTilstand().demo !== null
  useEffect(() => {
    if (!sesjoner || erDemo) {
      setMangler(new Set())
      return
    }
    let avbrutt = false
    const sjekk = () => {
      const medFil = sesjoner.filter((s) => s.medieFilsti)
      void finnManglendeMedier(medFil.map((s) => s.medieFilsti!)).then((filstier) => {
        if (!avbrutt) setMangler(new Set(medFil.filter((s) => filstier.has(s.medieFilsti!)).map((s) => s.id)))
      })
    }
    sjekk()
    window.addEventListener('frilegg:lagring-endret', sjekk)
    return () => {
      avbrutt = true
      window.removeEventListener('frilegg:lagring-endret', sjekk)
    }
  }, [sesjoner, erDemo])

  // Transkriberinger som går i bakgrunnen: vis dem, og last listen på nytt når en er lagret.
  // Under gjennomgangen åpner og lukker steget eksempeldataene i editoren av seg selv.
  const ob = useOnboardingTilstand()
  const eksempelFiler = useMemo(() => lagEksempelFiler(), [])
  useEffect(() => {
    if (!ob.demo) return
    if (ob.apneSesjonId) {
      const s = sesjoner?.find((x) => x.id === ob.apneSesjonId)
      if (s) setValgtSesjon(s)
    } else {
      // Eksempeldataene bygges om (med nye id-er) når man går fram og tilbake, så et åpnet datasett lukkes uansett.
      setValgtSesjon(null)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ob.apneSesjonId, sesjoner, ob.demo])

  useEffect(() => {
    if (ob.demo) lastSesjoner()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ob.dataVersjon])

  const alleJobber = useKoJobber()
  const koJobber = alleJobber.filter((j) => j.maal?.prosjektId === prosjektId)
  const prosjektNavn = useProsjektNavn(koApen)
  useEffect(() => abonnerPaaAnvendt(lastSesjoner), [lastSesjoner])
  // «Åpne» i varselet om ferdig transkribering åpner intervjuet her.
  const [onskeTikk, setOnskeTikk] = useState(0)
  useEffect(() => abonnerPaaOnsketSesjon(() => setOnskeTikk((v) => v + 1)), [])
  useEffect(() => {
    if (!sesjoner || !harOnsketSesjon(prosjektId)) return
    const onsket = taOnsketSesjon(prosjektId)
    const s = sesjoner.find((x) => x.id === onsket?.sesjonId)
    if (s) {
      setValgtSesjon(s)
      setFokusSegment(onsket?.segmentId ? { id: onsket.segmentId, tikk: Date.now() } : null)
    }
  }, [sesjoner, prosjektId, onskeTikk])
  const pagaende = alleJobber.filter((j) => j.status === 'ventende' || j.status === 'transkriberer' || j.status === 'ferdig').length

  const eksisterendeKoder = (sesjoner ?? []).flatMap((s) => s.deltakerKoder)
  // Demografiene i prosjektet (navn og verdi) som kan filtreres på.
  const demografiValg: Demografivalg[] = [...new Map((sesjoner ?? []).flatMap((s) => s.tagger).map((tg) => [`${tg.navn}\u0000${tg.verdi}`, { navn: tg.navn, verdi: tg.verdi }] as const)).values()].sort((a, b) => a.navn.localeCompare(b.navn, 'nb') || a.verdi.localeCompare(b.verdi, 'nb', { numeric: true }))
  const navnFor = (s: SesjonMedDeltaker) => s.deltakerKoder.join(', ') || t.sesjoner.ukjentDeltaker

  async function slett(s: SesjonMedDeltaker) {
    setSlettKandidat(null)
    await hentKommandoBehandler().utfor(byggSlettSesjonKommando(prosjektId, s.id, navnFor(s)))
    setSlettet(navnFor(s))
    lastSesjoner()
  }

  async function angreSletting() {
    await hentKommandoBehandler().angreSiste()
    setSlettet(null)
    lastSesjoner()
  }

  /** En kolonneoverskrift man kan trykke på for å sortere etter kolonnen (stigende, synkende, standard). */
  function overskrift(kolonne: SorteringsKolonne, tekst: string) {
    const aktiv = sortering?.kolonne === kolonne ? sortering.retning : null
    return (
      <Table.HeaderCell aria-sort={aktiv === 'stigende' ? 'ascending' : aktiv === 'synkende' ? 'descending' : 'none'}>
        {/* Designsystemet tegner sorteringspilen selv når overskriften har aria-sort og en knapp. */}
        <button type="button" onClick={() => setSortering((naa) => nesteSortering(naa, kolonne))} title={t.sesjoner.sorterEtter(tekst)}>
          {tekst}
        </button>
      </Table.HeaderCell>
    )
  }

  const slettVarsel = slettet ? <Angrevarsel melding={t.intervjuer.slettet(slettet)} onAngre={() => void angreSletting()} onLukk={() => setSlettet(null)} /> : null

  const leggTilMeny = <LeggTilDataMeny onLastOpp={() => setImporterApen(true)} onSkrivTekst={() => setSkrivApen(true)} />

  return (
    <section className="intervjuside">
      {slettVarsel}
      {valgtSesjon ? (
        <Transkripsjonseditor key={valgtSesjon.id} prosjektId={prosjektId} sesjon={valgtSesjon} fokusSegment={fokusSegment} onLukk={() => setValgtSesjon(null)} onSesjonEndret={lastSesjoner} dataVersjon={ob.dataVersjon} />
      ) : (
        <>
          {sesjoner && sesjoner.length === 0 && (
            <EmptyState tittel={t.tommeTilstander.transkriberingOgKodingTittel} tekst={t.tommeTilstander.transkriberingOgKodingTekst}>
              {leggTilMeny}
            </EmptyState>
          )}

          {sesjoner && sesjoner.length > 0 && (
            <div className="intervjuliste">
              <div className="intervjuliste__topp">
                <div>
                  <Heading level={2} data-size="md">
                    {t.sesjoner.tittel}
                  </Heading>
                  <Paragraph data-size="sm">{t.intervjuer.hjelp}</Paragraph>
                </div>
                <div className="intervjuliste__topphandlinger">
                  <Button type="button" variant="secondary" onClick={() => setKoApen(true)}>
                    <ClockIcon aria-hidden="true" />
                    {t.transkribering.koKnapp(pagaende)}
                  </Button>
                  {leggTilMeny}
                </div>
              </div>

              {(grupper.length > 0 || demografiValg.length > 0) && (
                <Intervjufilter grupper={grupper} gruppe={gruppeFilter} onGruppe={setGruppeFilter} demografi={demografiValg} valgte={demografiFilter.filter((v) => demografiValg.some((d) => d.navn === v.navn && d.verdi === v.verdi))} onValgte={setDemografiFilter} />
              )}

              <Table>
                <Table.Head>
                  <Table.Row>
                    {overskrift('deltaker', t.importer.deltakerkode)}
                    {overskrift('dato', t.importer.dato)}
                    {overskrift('status', t.editor.status)}
                    {overskrift('kilde', t.sesjoner.kildeTittel)}
                    {overskrift('gruppe', t.grupper.tittel)}
                    <Table.HeaderCell>
                      <span className="skjult-visuelt">{t.intervjuer.handlinger}</span>
                    </Table.HeaderCell>
                  </Table.Row>
                </Table.Head>
                <Table.Body>
                  {sorterSesjoner(sesjoner.filter((s) => (!gruppeFilter || s.gruppe === gruppeFilter) && passerDemografi(s.tagger, demografiFilter.filter((v) => demografiValg.some((d) => d.navn === v.navn && d.verdi === v.verdi)))), sortering, { deltaker: navnFor, kilde: (s) => t.sesjoner.innhold[dataInnhold(s.kilde, s.medieType, s.antallYtringer > 0, mangler.has(s.id))] }).map((sesjon) => (
                    <Table.Row
                      key={sesjon.id}
                      className="intervjuliste__rad"
                      onClick={(e) => {
                        // På mobil er hver rad et kort, og hele kortet åpner intervjuet (knappene i kortet gjør sitt eget).
                        if (!window.matchMedia('(max-width: 720px)').matches) return
                        if ((e.target as HTMLElement).closest('button, a, input, select, textarea, [role="button"]')) return
                        setValgtSesjon(sesjon)
                      }}
                    >
                      <Table.Cell>
                        <Button type="button" variant="tertiary" onClick={() => setValgtSesjon(sesjon)}>
                          <PersonIcon aria-hidden="true" />
                          {navnFor(sesjon)}
                        </Button>
                      </Table.Cell>
                      <Table.Cell>{sesjon.dato ? formaterLangDato(sesjon.dato) : '—'}</Table.Cell>
                      <Table.Cell>
                        <StatusTag status={sesjon.status} />
                      </Table.Cell>
                      <Table.Cell>
                        <KildeTag kilde={sesjon.kilde} medieType={sesjon.medieType} harTekst={sesjon.antallYtringer > 0} medieSlettet={mangler.has(sesjon.id)} />
                        {koJobber
                          .filter((j) => j.maal?.sesjonId === sesjon.id)
                          .map((j) => (
                            <div key={j.id} className="intervjuliste__jobbstatus">
                              <span className="intervjuliste__jobbtekst">{koStatusTekst(j, t.transkribering.status)}</span>
                              {j.status === 'feil' && (
                                <>
                                  <span className="importkandidat__advarsel">{t.transkribering.feilmelding(j.feilmelding ?? '')}</span>
                                  <Button type="button" variant="secondary" data-size="sm" onClick={() => deltTranskriberingsko.proverIgjen(j.id)}>
                                    {t.transkribering.proverIgjen}
                                  </Button>
                                  <Button type="button" variant="tertiary" data-color="danger" data-size="sm" onClick={() => deltTranskriberingsko.fjern(j.id)}>
                                    <TrashIcon aria-hidden="true" />
                                    {t.transkribering.fjernFraKo}
                                  </Button>
                                </>
                              )}
                            </div>
                          ))}
                      </Table.Cell>
                      <Table.Cell>
                        {sesjon.gruppe ? (
                          <span className="intervjuliste__tagger">
                            <Tag data-size="sm" data-color="accent" className="gruppetagg-liste">
                              <TagIcon aria-hidden="true" />
                              {sesjon.gruppe}
                            </Tag>
                          </span>
                        ) : (
                          <span className="intervjuliste__ingen">—</span>
                        )}
                      </Table.Cell>
                      <Table.Cell className="intervjuliste__handlinger-celle">
                        <div className="intervjuliste__handlinger">
                        <Button type="button" variant="secondary" data-size="sm" onClick={() => setValgtSesjon(sesjon)}>
                          {t.intervjuer.apne}
                        </Button>
                        <Tooltip content={t.intervjuer.slettIntervju(navnFor(sesjon))}>
                          <Button type="button" icon variant="tertiary" data-color="danger" data-size="sm" aria-label={t.intervjuer.slettIntervju(navnFor(sesjon))} onClick={() => setSlettKandidat(sesjon)}>
                            <TrashIcon aria-hidden="true" />
                          </Button>
                        </Tooltip>
                        </div>
                      </Table.Cell>
                    </Table.Row>
                  ))}
                </Table.Body>
              </Table>
            </div>
          )}

          {koApen && (
        <Dialogvindu tittel={t.transkribering.koTittel} onLukk={() => setKoApen(false)} stor>
          <TranskriberingskoVisning
            skjulTittel
            jobber={alleJobber}
            prosjekter={{ gjeldendeId: prosjektId, navn: prosjektNavn }}
            onPauseJobb={(id) => deltTranskriberingsko.pauseJobb(id)}
            onFortsettJobb={(id) => deltTranskriberingsko.fortsettJobb(id)}
            onStartNa={(id) => deltTranskriberingsko.startNa(id)}
            onFjern={(id) => deltTranskriberingsko.fjern(id)}
            onProverIgjen={(id) => deltTranskriberingsko.proverIgjen(id)}
            tomTekst={t.transkribering.koTom}
            merknad={
              pagaende > 0 && (
                <p className="intervjuliste__bakgrunn" role="status">
                  <strong>{t.transkribering.pagaende(pagaende)}</strong> <span>{t.transkribering.pagaendeHjelp}</span>
                </p>
              )
            }
          />
        </Dialogvindu>
      )}
      {importerApen && (
            <ImporterSesjon prosjektId={prosjektId} eksisterendeKoder={eksisterendeKoder} onLukk={() => setImporterApen(false)} onFullfort={lastSesjoner} forhandsfiler={ob.demo && ['last-opp-filer', 'last-opp-transkriber', 'last-opp-legg-til'].includes(ob.stegId ?? '') ? eksempelFiler : undefined} forhandsforsinkelse={ob.stegId === 'last-opp-filer' ? 600 : 0} />
          )}

          {skrivApen && (
            <SkrivTekstDialog
              prosjektId={prosjektId}
              foreslattKode={nesteDeltakerKode(eksisterendeKoder)}
              onLukk={() => setSkrivApen(false)}
              onFerdig={() => {
                setSkrivApen(false)
                lastSesjoner()
              }}
            />
          )}

          {slettKandidat && (
            <Dialogvindu
              tittel={t.intervjuer.slettTittel(navnFor(slettKandidat))}
              onLukk={() => setSlettKandidat(null)}
              handlinger={
                <>
                  <Button type="button" variant="primary" data-color="danger" onClick={() => void slett(slettKandidat)}>
                    <TrashIcon aria-hidden="true" />
                    {t.intervjuer.slettBekreft}
                  </Button>
                  <Button type="button" variant="secondary" onClick={() => setSlettKandidat(null)}>
                    {t.app.avbryt}
                  </Button>
                </>
              }
            >
              <Paragraph>{t.intervjuer.slettTekst(slettKandidat.antallYtringer)}</Paragraph>
            </Dialogvindu>
          )}
        </>
      )}
    </section>
  )
}
