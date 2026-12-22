// «Foreslå temaer»: grupperer kodene som ligner hverandre og lager en ny analyseversjon med de foreslåtte temaene. Modellen kjører lokalt i
// nettleseren, har ingen chat og skriver ingen tekst; temaene får navn etter koden som ligger nærmest midten i hver gruppe.
import { useEffect, useMemo, useRef, useState } from 'react'
import { Button, Field, Label, Paragraph, Heading, Tag, Textfield } from '@digdir/designsystemet-react'
import { t } from '../i18n'
import { Dialogvindu } from '../components/Dialogvindu'
import { hentKommandoBehandler } from '../core/commands'
import { hentKoder } from '../data/kode-repo'
import { hentSegmenterForProsjekt } from '../data/segment-repo'
import type { Kode } from '../domain/types'
import { Avbrutt, beregnVektorer, type Fremdrift } from './embedding-klient'
import { lagForslag, TEMAFORSLAG_STORRELSE_MB, tekstForKode, vektorerForKoder, type KodeMedUtdrag, type Temaforslag } from './forslag'
import { foreslaAntallTemaer } from './gruppering'
import { byggForeslaTemaerKommando } from './forslag-kommando'

interface Props {
  prosjektId: string
  onLukk: () => void
  /** Den nye versjonen er laget; åpne den. */
  onFerdig: (analyseId: string) => void
}

type Tilstand = 'start' | 'jobber' | 'resultat' | 'feil'

export function ForeslaaTemaerDialog({ prosjektId, onLukk, onFerdig }: Props) {
  const f = t.temaforslag
  const [koder, setKoder] = useState<Kode[] | null>(null)
  const [utdragPerKode, setUtdragPerKode] = useState<Map<string, string[]>>(new Map())
  const [tilstand, setTilstand] = useState<Tilstand>('start')
  const [antall, setAntall] = useState(0)
  const [navn, setNavn] = useState<string>(f.standardNavn)
  const [fremdrift, setFremdrift] = useState<Fremdrift | null>(null)
  const [forslag, setForslag] = useState<Temaforslag | null>(null)
  const [feil, setFeil] = useState<string | null>(null)
  const [lagrer, setLagrer] = useState(false)
  const avbryt = useRef<AbortController | null>(null)

  useEffect(() => {
    let avbrutt = false
    void (async () => {
      const [k, segmenter] = await Promise.all([hentKoder(prosjektId), hentSegmenterForProsjekt(prosjektId)])
      if (avbrutt) return
      const kart = new Map<string, string[]>()
      for (const s of segmenter) for (const kode of s.koder) kart.set(kode.id, [...(kart.get(kode.id) ?? []), s.tekstutdrag])
      setUtdragPerKode(kart)
      setKoder(k)
      setAntall(foreslaAntallTemaer(k.length))
    })()
    return () => {
      avbrutt = true
      avbryt.current?.abort()
    }
  }, [prosjektId])

  const kodeNavn = useMemo(() => new Map((koder ?? []).map((k) => [k.id, k.navn])), [koder])
  const faaKoder = koder !== null && koder.length < 4

  async function kjor() {
    if (!koder) return
    setTilstand('jobber')
    setFeil(null)
    setFremdrift({ fase: 'laster-modell', andel: null })
    const styring = new AbortController()
    avbryt.current = styring
    try {
      const grunnlag: KodeMedUtdrag[] = koder.map((kode) => ({ kode, utdrag: utdragPerKode.get(kode.id) ?? [] }))
      const tekster = grunnlag.flatMap(tekstForKode)
      const tekstVektorer = await beregnVektorer(tekster, setFremdrift, styring.signal)
      setForslag(lagForslag(koder, vektorerForKoder(grunnlag, tekstVektorer), antall))
      setTilstand('resultat')
    } catch (e) {
      if (e instanceof Avbrutt) return
      setFeil(e instanceof Error ? e.message : String(e))
      setTilstand('feil')
    }
  }

  async function lagVersjon() {
    if (!forslag || forslag.temaer.length === 0 || !navn.trim()) return
    setLagrer(true)
    try {
      const { kommando, analyseId } = byggForeslaTemaerKommando(prosjektId, navn.trim(), f.versjonBeskrivelse, forslag)
      await hentKommandoBehandler().utfor(kommando)
      onFerdig(analyseId)
    } catch (e) {
      setFeil(e instanceof Error ? e.message : String(e))
      setTilstand('feil')
    } finally {
      setLagrer(false)
    }
  }

  function lukk() {
    avbryt.current?.abort()
    onLukk()
  }

  const handlinger =
    tilstand === 'start' ? (
      <>
        <Button type="button" variant="primary" disabled={!koder || faaKoder || antall < 1} onClick={() => void kjor()}>
          {f.foreslaKnapp}
        </Button>
        <Button type="button" variant="secondary" onClick={lukk}>
          {t.app.avbryt}
        </Button>
      </>
    ) : tilstand === 'jobber' ? (
      <Button type="button" variant="secondary" onClick={lukk}>
        {t.app.avbryt}
      </Button>
    ) : tilstand === 'resultat' ? (
      <>
        <Button type="button" variant="primary" disabled={!forslag || forslag.temaer.length === 0 || !navn.trim() || lagrer} aria-busy={lagrer || undefined} onClick={() => void lagVersjon()}>
          {f.lagVersjon}
        </Button>
        <Button type="button" variant="secondary" onClick={() => setTilstand('start')}>
          {f.tilbake}
        </Button>
      </>
    ) : (
      <>
        <Button type="button" variant="primary" onClick={() => void kjor()}>
          {f.proevIgjen}
        </Button>
        <Button type="button" variant="secondary" onClick={lukk}>
          {t.app.avbryt}
        </Button>
      </>
    )

  const prosent = fremdrift?.andel != null ? Math.round(fremdrift.andel * 100) : null

  return (
    <Dialogvindu tittel={f.tittel} onLukk={lukk} middels handlinger={handlinger}>
      <div className="temaforslag">
        {tilstand === 'start' && (
          <>
            <Paragraph>{f.ingress}</Paragraph>
            <Paragraph data-size="sm">{f.modellinfo(TEMAFORSLAG_STORRELSE_MB)}</Paragraph>
            {koder === null ? (
              <Paragraph aria-busy="true">{t.analyse.laster}</Paragraph>
            ) : faaKoder ? (
              <Paragraph role="alert" data-size="sm" className="importkandidat__advarsel">
                {f.forFaaKoder}
              </Paragraph>
            ) : (
              <>
                <Paragraph data-size="sm">{f.grunnlag(koder.length, [...utdragPerKode.values()].reduce((s, u) => s + u.length, 0))}</Paragraph>
                <div className="temaforslag__felt">
                  <Textfield label={f.antallTemaer} description={f.antallHjelp} type="number" min={2} max={Math.max(2, Math.floor(koder.length / 2))} value={String(antall)} onChange={(e) => setAntall(Math.max(1, Number(e.target.value) || 1))} />
                  <Textfield label={f.versjonsnavn} value={navn} onChange={(e) => setNavn(e.target.value)} />
                </div>
              </>
            )}
          </>
        )}

        {tilstand === 'jobber' && (
          <div role="status" aria-live="polite">
            <Paragraph>{fremdrift?.fase === 'regner' ? f.jobberRegner : f.jobberLaster}</Paragraph>
            <progress className="lagringfane__stolpe" aria-label={fremdrift?.fase === 'regner' ? f.jobberRegner : f.jobberLaster} value={prosent ?? undefined} max={100} />
            {prosent !== null && <Paragraph data-size="sm">{prosent} %</Paragraph>}
          </div>
        )}

        {tilstand === 'resultat' && forslag && (
          <>
            {forslag.temaer.length === 0 ? (
              <Paragraph role="status">{f.ingenTemaer}</Paragraph>
            ) : (
              <>
                <Heading level={3} data-size="2xs">
                  {f.resultatTittel(forslag.temaer.length)}
                </Heading>
                <ul className="temaforslag__liste">
                  {forslag.temaer.map((tm) => (
                    <li key={tm.sentralKodeId}>
                      <strong>{tm.navn}</strong> <span className="temaforslag__antall">{f.antallKoder(tm.kodeIder.length)}</span>
                      <div className="temaforslag__koder">
                        {tm.kodeIder.map((id) => (
                          <Tag key={id} data-size="sm" data-color="neutral">
                            {kodeNavn.get(id)}
                          </Tag>
                        ))}
                      </div>
                    </li>
                  ))}
                </ul>
                {forslag.utenTema.length > 0 && (
                  <Field>
                    <Label>{f.utenTema}</Label>
                    <div className="temaforslag__koder">
                      {forslag.utenTema.map((id) => (
                        <Tag key={id} data-size="sm" data-color="neutral">
                          {kodeNavn.get(id)}
                        </Tag>
                      ))}
                    </div>
                  </Field>
                )}
                <Textfield label={f.versjonsnavn} value={navn} onChange={(e) => setNavn(e.target.value)} />
                <Paragraph data-size="sm">{f.merknad}</Paragraph>
              </>
            )}
          </>
        )}

        {tilstand === 'feil' && (
          <>
            <Paragraph role="alert" className="importkandidat__advarsel">
              {f.feil}
            </Paragraph>
            <Paragraph data-size="sm">{f.feilHjelp}</Paragraph>
            {feil && (
              <details>
                <summary>{t.lagring.feilDetaljer}</summary>
                <pre className="temaforslag__feil">{feil}</pre>
              </details>
            )}
          </>
        )}
      </div>
    </Dialogvindu>
  )
}
