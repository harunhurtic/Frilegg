// Temaets detaljpanel: delt i tre faner så det ikke blir en lang
// rullegardin — Oversikt (navn, beskrivelse, koder, fordeling), Sitater og
// Notater. All redigering har tydelig «Lagre» og «Avbryt».
import { useEffect, useRef, useState } from 'react'
import { Button, Heading, Paragraph, Tabs, Tag } from '@digdir/designsystemet-react'
import { KodeTagg } from '../components/KodeMerke'
import { medDeltakerInfo } from '../domain/tagger'
import { PencilIcon, PlusIcon, StarFillIcon, StarIcon, TrashIcon } from '@navikt/aksel-icons'
import { t } from '../i18n'
import { hentKommandoBehandler } from '../core/commands'
import { byggOpprettMemoKommando, byggOppdaterMemoKommando, byggSlettMemoKommando } from '../core/memo-kommandoer'
import { byggOppdaterTemaKommando, byggSettTemaUtseendeKommando } from '../core/tema-struktur-kommandoer'
import { byggSettTemaStatusKommando } from '../core/tema-kommandoer'
import { hentSegmenterForProsjekt, type SegmentMedKontekst } from '../data/segment-repo'
import { hentFremhevedeSegmentIder } from '../data/sitat-repo'
import { fjernFremheving, fremhevSegment } from './fremhev'
import { hentTemaer, hentTemaSegmentTellinger } from '../data/tema-repo'
import { hentKoder } from '../data/kode-repo'
import { hentMemoerForObjekt } from '../data/memo-repo'
import { regnUtSegmentTellingerRekursivt } from './kart-modell'
import { RedigerNavn } from '../components/RedigerNavn'
import { BekreftDialog } from '../components/BekreftDialog'
import { UtseendeValg } from '../components/ikonvalg'
import { StatusVelger } from './StatusVelger'
import type { Kode, Memo, Tema, TemaStatus } from '../domain/types'


interface TemaDetaljpanelProps {
  prosjektId: string
  temaId: string
  versjon: number
  onLukk: () => void
  onEndret: () => void
  /** Vises inni et flytende panel som allerede har overskrift og lukkeknapp. */
  innebygd?: boolean
}

export function TemaDetaljpanel({ prosjektId, temaId, versjon, onLukk, onEndret, innebygd }: TemaDetaljpanelProps) {
  const [temaer, setTemaer] = useState<Tema[]>([])
  const [koder, setKoder] = useState<Kode[]>([])
  const [memoer, setMemoer] = useState<Memo[]>([])
  const [segmenter, setSegmenter] = useState<SegmentMedKontekst[]>([])
  const [fremhevede, setFremhevede] = useState<Set<string>>(new Set())
  const [direkte, setDirekte] = useState<Map<string, { totalt: number; perDeltaker: Record<string, number> }>>(new Map())
  const [nyttMemoApen, setNyttMemoApen] = useState(false)
  const [redigererBeskrivelse, setRedigererBeskrivelse] = useState(false)

  function lastInn() {
    hentTemaer(prosjektId).then(setTemaer)
    hentKoder(prosjektId).then(setKoder)
    hentMemoerForObjekt('tema', temaId).then(setMemoer)
    hentTemaSegmentTellinger(prosjektId).then(setDirekte)
    hentSegmenterForProsjekt(prosjektId).then(setSegmenter)
    hentFremhevedeSegmentIder(prosjektId).then(setFremhevede)
  }

  useEffect(lastInn, [prosjektId, temaId, versjon])

  // Mens man drar i fargehjulet, vises fargen på temaet med en gang (uten å havne i angre-historikken); valget lagres når hjulet slippes, med fargen fra før som angre-tilstand.
  const fargeForhandsvisning = useRef<{ opprinnelig: Tema; pagar: boolean; neste: string | null } | null>(null)
  const tema = temaer.find((x) => x.id === temaId)
  if (!tema) return null
  const gjeldende: Tema = tema

  const koderITema = koder.filter((k) => k.temaId === temaId)
  // Alle kodede sitater i kodene som ligger i temaet; noen av dem er fremhevet.
  const kodeIder = new Set(koderITema.map((k) => k.id))
  const kodedeSitater = segmenter.filter((seg) => seg.koder.some((k) => kodeIder.has(k.id)))
  const telling = regnUtSegmentTellingerRekursivt(temaer, direkte).get(temaId) ?? { totalt: 0, perDeltaker: {} }

  function endret() {
    lastInn()
    onEndret()
  }

  async function endreStatus(status: TemaStatus) {
    await hentKommandoBehandler().utfor(byggSettTemaStatusKommando(prosjektId, gjeldende.id, gjeldende.status, status))
    endret()
  }

  async function veksleFremheving(seg: SegmentMedKontekst) {
    if (fremhevede.has(seg.id)) await fjernFremheving(prosjektId, seg.id)
    else if (!(await fremhevSegment(prosjektId, seg.sesjonId, seg))) return
    endret()
  }

  async function lagreBeskrivelse(beskrivelse: string) {
    setRedigererBeskrivelse(false)
    await hentKommandoBehandler().utfor(byggOppdaterTemaKommando(prosjektId, gjeldende, gjeldende.navn, beskrivelse))
    endret()
  }

  async function settUtseende(farge: string, ikon: string | null) {
    await hentKommandoBehandler().utfor(byggSettTemaUtseendeKommando(prosjektId, gjeldende, farge, ikon))
    endret()
  }

  async function forhandsvisFarge(farge: string) {
    const st = (fargeForhandsvisning.current ??= { opprinnelig: gjeldende, pagar: false, neste: null })
    st.neste = farge
    if (st.pagar) return
    st.pagar = true
    while (st.neste) {
      const verdi = st.neste
      st.neste = null
      await hentKommandoBehandler().forhandsvis(byggSettTemaUtseendeKommando(prosjektId, st.opprinnelig, verdi, st.opprinnelig.ikon))
      // Er valget lagret i mellomtiden, er det den lagrede fargen som gjelder.
      if (fargeForhandsvisning.current !== st) break
      endret()
    }
    st.pagar = false
  }
  async function lagreFarge(farge: string) {
    const st = fargeForhandsvisning.current
    fargeForhandsvisning.current = null
    if (st) st.neste = null
    const utgangspunkt = st?.opprinnelig ?? gjeldende
    await hentKommandoBehandler().utfor(byggSettTemaUtseendeKommando(prosjektId, utgangspunkt, farge, utgangspunkt.ikon))
    endret()
  }

  async function leggTilMemo(tekst: string) {
    setNyttMemoApen(false)
    const { kommando } = byggOpprettMemoKommando(prosjektId, { objektType: 'tema', objektId: temaId, tekst, forfatter: '', posisjonX: null, posisjonY: null })
    await hentKommandoBehandler().utfor(kommando)
    endret()
  }

  return (
    <div className="temadetaljpanel" role="region" aria-label={t.kart.detaljpanelTittel(tema.navn)}>
      {!innebygd && (
        <div className="temadetaljpanel__header">
          <Heading level={3} data-size="xs">
            {tema.navn}
          </Heading>
          <Button type="button" variant="secondary" data-size="sm" onClick={onLukk}>
            {t.sesjoner.lukkDetaljer}
          </Button>
        </div>
      )}

      <Tabs defaultValue="oversikt" data-size="sm">
        <Tabs.List>
          <Tabs.Tab value="oversikt">{t.lerret.temaPanel.oversikt}</Tabs.Tab>
          <Tabs.Tab value="sitater">{t.lerret.temaPanel.sitater(kodedeSitater.length)}</Tabs.Tab>
          <Tabs.Tab value="notater">{t.lerret.temaPanel.notater(memoer.length)}</Tabs.Tab>
        </Tabs.List>

        <Tabs.Panel value="oversikt" className="temadetaljpanel__fane">
          <section aria-label={t.editor.status}>
            <StatusVelger liten verdi={tema.status} onEndre={(st) => void endreStatus(st)} />
          </section>

          <section aria-label={t.kart.temaBeskrivelse}>
            <Heading level={4} data-size="2xs">
              {t.kart.temaBeskrivelse}
            </Heading>
            {redigererBeskrivelse ? (
              <RedigerNavn flerlinjet tillatTom startverdi={tema.beskrivelse} etikett={t.kart.temaBeskrivelse} onLagre={(b) => void lagreBeskrivelse(b)} onAvbryt={() => setRedigererBeskrivelse(false)} />
            ) : (
              <>
                <Paragraph data-size="sm">{tema.beskrivelse || t.lerret.temaPanel.ingenBeskrivelse}</Paragraph>
                <Button type="button" variant="tertiary" data-size="sm" onClick={() => setRedigererBeskrivelse(true)}>
                  <PencilIcon aria-hidden="true" />
                  {tema.beskrivelse ? t.lerret.temaPanel.endreBeskrivelse : t.lerret.temaPanel.skrivBeskrivelse}
                </Button>
              </>
            )}
          </section>

          <section aria-label={t.utseende.tittel}>
            <Heading level={4} data-size="2xs">
              {t.utseende.tittel}
            </Heading>
            <UtseendeValg gruppe={`tema-${temaId}`} farge={tema.farge} ikon={tema.ikon} onFarge={(f) => void lagreFarge(f)} onFargeLive={(f) => void forhandsvisFarge(f)} onIkon={(i) => void settUtseende(tema.farge, i)} />
          </section>

          <section aria-label={t.kart.koderITema}>
            <Heading level={4} data-size="2xs">
              {t.kart.koderITema}
            </Heading>
            {koderITema.length === 0 ? (
              <Paragraph data-size="sm">{t.kart.ingenKoderITema}</Paragraph>
            ) : (
              <ul className="temadetaljpanel__koder">
                {koderITema.map((k) => (
                  <li key={k.id}>
                    <KodeTagg farge={k.farge} ikon={k.ikon} navn={k.navn} />
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section aria-label={t.lerret.temaPanel.fordeling}>
            <Heading level={4} data-size="2xs">
              {t.lerret.temaPanel.fordeling}
            </Heading>
            <Paragraph data-size="sm">{t.kart.antallSegmenter(telling.totalt)}</Paragraph>
            {Object.keys(telling.perDeltaker).length > 0 && (
              <ul className="temadetaljpanel__koder">
                {Object.entries(telling.perDeltaker).map(([deltaker, antall]) => (
                  <li key={deltaker}>
                    <Tag data-size="sm" data-color="info">
                      {deltaker}: {antall}
                    </Tag>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </Tabs.Panel>

        <Tabs.Panel value="sitater" className="temadetaljpanel__fane">
          <Paragraph data-size="sm">{t.lerret.temaPanel.sitaterHjelp}</Paragraph>
          {kodedeSitater.length === 0 ? (
            <Paragraph data-size="sm">{t.kart.ingenSitaterForTema}</Paragraph>
          ) : (
            <ul className="temadetaljpanel__sitater">
              {kodedeSitater.map((seg) => (
                <li key={seg.id} className="temadetaljpanel__sitat">
                  <blockquote>«{seg.tekstutdrag}»</blockquote>
                  <div className="temadetaljpanel__sitatmeta">
                    <span>{medDeltakerInfo(seg.deltakerKoder.join(', ') || seg.taler, seg.gruppe, seg.tagger)}</span>
                    {seg.koder.map((k) => (
                      <KodeTagg key={k.id} farge={k.farge} ikon={k.ikon} navn={k.navn} />
                    ))}
                    <Button
                      type="button"
                      variant={fremhevede.has(seg.id) ? 'primary' : 'secondary'}
                      data-color="brand2"
                      data-size="sm"
                      aria-pressed={fremhevede.has(seg.id)}
                      title={t.kart.fremhevHjelp}
                      onClick={() => void veksleFremheving(seg)}
                    >
                      {fremhevede.has(seg.id) ? <StarFillIcon aria-hidden="true" /> : <StarIcon aria-hidden="true" />}
                      {fremhevede.has(seg.id) ? t.kart.fremhevet : t.kart.fremhev}
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Tabs.Panel>

        <Tabs.Panel value="notater" className="temadetaljpanel__fane">
          <ul className="temadetaljpanel__memoer">
            {memoer.map((memo) => (
              <TemaMemoRad
                key={memo.id}
                memo={memo}
                onLagre={async (tekst) => {
                  await hentKommandoBehandler().utfor(byggOppdaterMemoKommando(prosjektId, memo, tekst))
                  endret()
                }}
                onSlett={async () => {
                  await hentKommandoBehandler().utfor(byggSlettMemoKommando(prosjektId, memo))
                  endret()
                }}
              />
            ))}
          </ul>
          {memoer.length === 0 && !nyttMemoApen && <Paragraph data-size="sm">{t.lerret.temaPanel.ingenNotater}</Paragraph>}
          {nyttMemoApen ? (
            <RedigerNavn flerlinjet startverdi="" etikett={t.kart.nyttMemo} onLagre={(tekst) => void leggTilMemo(tekst)} onAvbryt={() => setNyttMemoApen(false)} />
          ) : (
            <Button type="button" variant="secondary" data-size="sm" onClick={() => setNyttMemoApen(true)}>
              <PlusIcon aria-hidden="true" />
              {t.kart.leggTilMemo}
            </Button>
          )}
        </Tabs.Panel>
      </Tabs>
    </div>
  )
}

function TemaMemoRad({ memo, onLagre, onSlett }: { memo: Memo; onLagre: (tekst: string) => void; onSlett: () => void }) {
  const [redigerer, setRedigerer] = useState(false)
  const [bekreftSlett, setBekreftSlett] = useState(false)
  return (
    <li className="memorad">
      {redigerer ? (
        <RedigerNavn
          flerlinjet
          startverdi={memo.tekst}
          etikett={t.kart.memoTekst}
          onLagre={(tekst) => {
            onLagre(tekst)
            setRedigerer(false)
          }}
          onAvbryt={() => setRedigerer(false)}
        />
      ) : (
        <>
          <p>{memo.tekst}</p>
          <div className="memorad__knapper">
            <Button type="button" variant="tertiary" data-size="sm" onClick={() => setRedigerer(true)}>
              <PencilIcon aria-hidden="true" />
              {t.koding.rediger}
            </Button>
            <Button type="button" variant="tertiary" data-size="sm" data-color="danger" onClick={() => setBekreftSlett(true)}>
              <TrashIcon aria-hidden="true" />
              {t.koding.slettKode}
            </Button>
          </div>
        </>
      )}
      {bekreftSlett && (
        <BekreftDialog
          tittel={t.lerret.temaPanel.slettNotatTittel}
          tekst={t.lerret.temaPanel.slettNotatTekst}
          bekreftTekst={t.lerret.temaPanel.slettNotatBekreft}
          onBekreft={() => {
            setBekreftSlett(false)
            onSlett()
          }}
          onAvbryt={() => setBekreftSlett(false)}
        />
      )}
    </li>
  )
}
