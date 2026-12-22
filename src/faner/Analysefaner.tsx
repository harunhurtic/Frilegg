// Faner for analyseversjoner. Kodene kommer fra transkripsjonen og er felles;
// temaene, plasseringen og notatene hører til hver versjon. «Ny versjon»
// lager en kopi man kan jobbe videre med (eller en tom start med bare kodene),
// slik at man kan prøve ulike måter å gruppere på uten å miste den forrige.
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { Button, Field, Label, Paragraph, Select, Spinner, Textfield, Tooltip } from '@digdir/designsystemet-react'
import { PlusIcon, PencilIcon, TrashIcon, SparklesIcon, XMarkIcon } from '@navikt/aksel-icons'
import { t } from '../i18n'
import { Angrevarsel } from '../components/Angrevarsel'
import { RedigerNavn } from '../components/RedigerNavn'
import { hentKommandoBehandler } from '../core/commands'
import { hentAktivAnalyseId, settAktivAnalyseId } from '../core/analyse-kontekst'
import { byggGiAnalyseNyttNavnKommando, byggOpprettAnalyseKommando, byggGjenopprettAnalyseKommando, byggSlettAnalyseKommando, sikreAnalyser } from '../data/analyse-repo'
import type { Analyse } from '../domain/types'
import { visVarsel } from '../components/varsler'
import { foreslaTemaer, ForFaaKoder, IngenTemaer, unikt } from '../tema-forslag/foresla'
import { hentFunn } from '../data/funn-repo'
import { Avbrutt } from '../tema-forslag/embedding-klient'
import { avbrytForslag, settFerdigAnalyse, settFremdrift, startKjoring, useFerdigAnalyse, useFremdrift } from '../tema-forslag/forslag-status'
import { feilDetalj } from '../tema-forslag/feil-tekst'
import { fremdriftTekst } from '../tema-forslag/fremdrift-tekst'
import { FORESLA_TEMAER, type ForeslaTemaerDetalj } from '../tema-forslag/hendelser'
import { Dialogvindu } from '../components/Dialogvindu'

export const ANALYSE_LAGRINGSNOKKEL = 'frilegg:analyse:'

interface Props {
  prosjektId: string
  innhold: (analyseId: string) => ReactNode
}

export function Analysefaner({ prosjektId, innhold }: Props) {
  const [analyser, setAnalyser] = useState<Analyse[]>([])
  const [aktivId, setAktivId] = useState(hentAktivAnalyseId())
  const [dialog, setDialog] = useState<'ny' | 'navn' | 'slett' | null>(null)
  // Mens «Foreslå temaer» jobber: hva den gjør nå (vises i knappen).
  const foreslar = useFremdrift('temaer')
  const ferdigAnalyse = useFerdigAnalyse()
  // Antall funn som slettes sammen med versjonen (vises i slettedialogen).
  const [funnIVersjonen, setFunnIVersjonen] = useState(0)
  const [nyttNavn, setNyttNavn] = useState('')
  // «tom», eller id-en til versjonen som skal kopieres.
  const [startFra, setStartFra] = useState<string>('tom')
  const [feil, setFeil] = useState<string | null>(null)
  const [nyligSlettet, setNyligSlettet] = useState<Analyse | null>(null)

  const last = useCallback(async () => {
    const liste = await sikreAnalyser(prosjektId)
    setAnalyser(liste)
    return liste
  }, [prosjektId])

  useEffect(() => {
    void last()
  }, [last])

  // Angre/gjør om andre steder (f.eks. på lerretet) kan hente tilbake eller skjule en versjon.
  useEffect(() => {
    return hentKommandoBehandler().abonner(() => {
      void sikreAnalyser(prosjektId).then((liste) => setAnalyser((forrige) => (forrige.map((a) => a.id).join() === liste.map((a) => a.id).join() ? forrige : liste)))
    })
  }, [prosjektId])

  const aktiv = analyser.find((a) => a.id === aktivId) ?? analyser[0]
  const aktivIdForSletting = aktiv?.id
  useEffect(() => {
    if (dialog !== 'slett' || !aktivIdForSletting) return
    void hentFunn(prosjektId, aktivIdForSletting).then((l) => setFunnIVersjonen(l.length))
  }, [dialog, aktivIdForSletting, prosjektId])

  function velg(id: string) {
    settAktivAnalyseId(id)
    localStorage.setItem(ANALYSE_LAGRINGSNOKKEL + prosjektId, id)
    setAktivId(id)
  }

  async function opprett() {
    if (!aktiv || !nyttNavn.trim()) return
    setFeil(null)
    try {
      const { kommando, analyseId } = await byggOpprettAnalyseKommando(prosjektId, nyttNavn.trim(), analyser.find((a) => a.id === startFra) ?? null)
      await hentKommandoBehandler().utfor(kommando)
      await last()
      velg(analyseId)
      setDialog(null)
    } catch (e) {
      setFeil(e instanceof Error ? e.message : String(e))
    }
  }

  // Forslaget forklares i en dialog hver gang man trykker på knappen (også fra valgmenyen på lerretet), og starter først når man bekrefter.
  const [forklarer, setForklarer] = useState(false)
  const [omfang, setOmfang] = useState<string[] | undefined>(undefined)
  function startForesla(kodeIder?: string[]) {
    if (foreslar) return
    setOmfang(kodeIder)
    setForklarer(true)
  }

  // Lerretet kan be om forslag for bare noen koder (de valgte temaene).
  const startForeslaRef = useRef(startForesla)
  useEffect(() => {
    startForeslaRef.current = startForesla
  })
  useEffect(() => {
    const lytt = (ev: Event) => startForeslaRef.current((ev as CustomEvent<ForeslaTemaerDetalj>).detail?.kodeIder)
    window.addEventListener(FORESLA_TEMAER, lytt)
    return () => window.removeEventListener(FORESLA_TEMAER, lytt)
  }, [])

  // Er forslaget ferdig, åpnes den nye versjonen.
  useEffect(() => {
    if (!ferdigAnalyse || ferdigAnalyse.prosjektId !== prosjektId) return
    settFerdigAnalyse(null)
    void last().then(() => velg(ferdigAnalyse.analyseId))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ferdigAnalyse, prosjektId])

  async function foresla(kodeIder?: string[]) {
    if (foreslar) return
    settFremdrift('temaer', { fase: 'laster-modell', andel: null })
    const signal = startKjoring('temaer')
    try {
      const r = await foreslaTemaer(prosjektId, unikt(t.temaforslag.standardNavn, analyser.map((a) => a.navn)), t.temaforslag.versjonBeskrivelse, (f) => settFremdrift('temaer', f), kodeIder, signal)
      // Versjonen åpnes av Analyse (også når man var i en annen fane da forslaget ble ferdig).
      settFerdigAnalyse({ prosjektId, analyseId: r.analyseId })
      visVarsel({ tittel: t.temaforslag.ferdigTittel, tekst: t.temaforslag.ferdigTekst(r.navn, r.antallTemaer, r.antallUtenTema) + (r.navnFraModell ? '' : ` ${t.temaforslag.navnFraKoder}${r.navnFeil ? ` (${r.navnFeil})` : ''}`) })
    } catch (e) {
      if (e instanceof Avbrutt) {
        visVarsel({ tittel: t.forslagFremdrift.avbruttTittel, tekst: t.forslagFremdrift.avbruttTekst })
        return
      }
      const forventet = e instanceof ForFaaKoder || e instanceof IngenTemaer
      if (!forventet) console.error('Foreslå temaer feilet:', e)
      const tekst = e instanceof ForFaaKoder ? t.temaforslag.forFaaKoder : e instanceof IngenTemaer ? t.temaforslag.ingenTemaer : `${t.temaforslag.feilHjelp} (${feilDetalj(e)})`
      visVarsel({ tittel: e instanceof ForFaaKoder || e instanceof IngenTemaer ? t.temaforslag.ingenForslagTittel : t.temaforslag.feil, tekst, feil: !(e instanceof ForFaaKoder || e instanceof IngenTemaer) })
    } finally {
      settFremdrift('temaer', null)
    }
  }

  async function giNyttNavn(navn: string) {
    if (!aktiv) return
    await hentKommandoBehandler().utfor(byggGiAnalyseNyttNavnKommando(prosjektId, aktiv, navn))
    await last()
    setDialog(null)
  }

  async function slett() {
    if (!aktiv || analyser.length < 2) return
    await hentKommandoBehandler().utfor(byggSlettAnalyseKommando(prosjektId, aktiv))
    const igjen = await last()
    velg(igjen[0].id)
    setNyligSlettet(aktiv)
    setDialog(null)
  }

  async function angreSletting() {
    if (!nyligSlettet) return
    await hentKommandoBehandler().utfor(byggGjenopprettAnalyseKommando(prosjektId, nyligSlettet))
    await last()
    velg(nyligSlettet.id)
    setNyligSlettet(null)
  }

  // Vises midt i flaten der lerretet kommer.
  if (!aktiv) {
    return (
      <div className="analysefaner analysefaner--laster" aria-busy="true">
        <p role="status">{t.analyse.laster}</p>
      </div>
    )
  }

  return (
    <div className="analysefaner">
      <div className="analysefaner__faner">
        <div className="analysefaner__topp">
          <div className="analysefaner__velger">
            <label htmlFor="analyse-versjon" className="analysefaner__etikett">
              {t.analyse.versjon}
            </label>
            <Select id="analyse-versjon" data-size="sm" aria-label={t.analyse.versjoner} value={aktiv.id} onChange={(e) => velg(e.target.value)}>
              {analyser.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.navn}
                </option>
              ))}
            </Select>
            <Tooltip content={t.analyse.giNyttNavnPaa(aktiv.navn)}>
              <Button type="button" icon variant="tertiary" data-size="sm" aria-label={t.analyse.giNyttNavnPaa(aktiv.navn)} onClick={() => setDialog('navn')}>
                <PencilIcon aria-hidden="true" />
              </Button>
            </Tooltip>
            <Tooltip content={t.analyse.slettVersjonPaa(aktiv.navn)}>
              <Button type="button" icon variant="tertiary" data-color="danger" data-size="sm" aria-label={t.analyse.slettVersjonPaa(aktiv.navn)} disabled={analyser.length < 2} onClick={() => setDialog('slett')}>
                <TrashIcon aria-hidden="true" />
              </Button>
            </Tooltip>
          </div>
          <div className="analysefaner__knapper">
            <Tooltip content={t.temaforslag.hjelp}>
              <Button type="button" variant="secondary" data-color="brand2" aria-busy={foreslar ? true : undefined} disabled={Boolean(foreslar)} onClick={() => startForesla()}>
                {foreslar ? <Spinner aria-hidden="true" /> : <SparklesIcon aria-hidden="true" />}
                {foreslar ? fremdriftTekst(foreslar, 'temaer') : t.temaforslag.knapp}
              </Button>
            </Tooltip>
            {foreslar && foreslar.fase !== 'lagrer' && (
              <Tooltip content={t.forslagFremdrift.avbryt}>
                <Button type="button" icon variant="secondary" data-color="brand2" aria-label={t.forslagFremdrift.avbryt} onClick={() => avbrytForslag('temaer')}>
                  <XMarkIcon aria-hidden="true" />
                </Button>
              </Tooltip>
            )}
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                setNyttNavn(t.analyse.standardNavn(analyser.length + 1))
                setStartFra(aktiv.id)
                setFeil(null)
                setDialog('ny')
              }}
            >
              <PlusIcon aria-hidden="true" />
              {t.analyse.nyVersjon}
            </Button>
          </div>
        </div>
        <div className="analysefaner__panel">{innhold(aktiv.id)}</div>
      </div>

      {nyligSlettet && <Angrevarsel melding={t.analyse.slettet(nyligSlettet.navn)} onAngre={() => void angreSletting()} onLukk={() => setNyligSlettet(null)} />}

      {dialog === 'ny' && (
        <Dialogvindu
          tittel={t.analyse.nyVersjonTittel}
          onLukk={() => setDialog(null)}
          handlinger={
            <>
              <Button type="button" variant="primary" disabled={!nyttNavn.trim()} onClick={() => void opprett()}>
                <PlusIcon aria-hidden="true" />
                {t.analyse.opprettVersjon}
              </Button>
              <Button type="button" variant="secondary" onClick={() => setDialog(null)}>
                {t.app.avbryt}
              </Button>
            </>
          }
        >
          <div className="nytttema">
            <Paragraph data-size="sm">{t.analyse.nyVersjonHjelp}</Paragraph>
            <Textfield label={t.analyse.navn} value={nyttNavn} onChange={(e) => setNyttNavn(e.target.value)} autoFocus />
            <Field>
              <Label>{t.analyse.startFra}</Label>
              <Select value={startFra} onChange={(e) => setStartFra(e.target.value)}>
                {analyser.map((a) => (
                  <option key={a.id} value={a.id}>
                    {t.analyse.kopiAv(a.navn)}
                  </option>
                ))}
                <option value="tom">{t.analyse.bareKodene}</option>
              </Select>
            </Field>
            {feil && (
              <Paragraph role="alert" data-size="sm" className="importkandidat__advarsel">
                {feil}
              </Paragraph>
            )}
          </div>
        </Dialogvindu>
      )}

      {forklarer && (
        <Dialogvindu
          tittel={t.temaforslag.forklaringTittel}
          onLukk={() => setForklarer(false)}
          liten
          handlinger={
            <>
              <Button
                type="button"
                variant="primary"
                data-color="brand2"
                onClick={() => {
                  setForklarer(false)
                  void foresla(omfang)
                }}
              >
                <SparklesIcon aria-hidden="true" />
                {t.temaforslag.forklaringStart}
              </Button>
              <Button type="button" variant="secondary" data-color="brand2" onClick={() => setForklarer(false)}>
                {t.app.avbryt}
              </Button>
            </>
          }
        >
          <div className="temaforslag__forklaring">
            {t.temaforslag.forklaringTekst.map((avsnitt) => (
              <Paragraph key={avsnitt}>{avsnitt}</Paragraph>
            ))}
          </div>
        </Dialogvindu>
      )}

      {dialog === 'navn' && (
        <Dialogvindu tittel={t.analyse.giNyttNavn} onLukk={() => setDialog(null)}>
          <RedigerNavn startverdi={aktiv.navn} etikett={t.analyse.navn} onLagre={(n) => void giNyttNavn(n)} onAvbryt={() => setDialog(null)} />
        </Dialogvindu>
      )}

      {dialog === 'slett' && (
        <Dialogvindu
          tittel={t.analyse.slettTittel(aktiv.navn)}
          onLukk={() => setDialog(null)}
          handlinger={
            <>
              <Button type="button" variant="primary" data-color="danger" onClick={() => void slett()}>
                <TrashIcon aria-hidden="true" />
                {t.analyse.slettBekreft}
              </Button>
              <Button type="button" variant="secondary" onClick={() => setDialog(null)}>
                {t.app.avbryt}
              </Button>
            </>
          }
        >
          <Paragraph>{t.analyse.slettTekst(funnIVersjonen)}</Paragraph>
        </Dialogvindu>
      )}
    </div>
  )
}
