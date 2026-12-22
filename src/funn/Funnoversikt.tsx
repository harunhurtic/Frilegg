// Funnoversikt som en tavle, gruppert etter kategori eller prioritet.
import { useEffect, useState, type ReactNode } from 'react'
import { t } from '../i18n'
import { hentKommandoBehandler } from '../core/commands'
import { byggSlettFunnKommando } from '../core/funn-kommandoer'
import { hentFunn, hentTemaerPerFunn, hentDeltakerAntallPerFunn, hentSitatIderPerFunn, type TemaKort } from '../data/funn-repo'
import { hentTemaSegmentTellinger } from '../data/tema-repo'
import { hentSitaterForProsjekt, type SitatMedKontekst } from '../data/sitat-repo'
import { taggTekst } from '../domain/tagger'
import { PlusIcon, PencilIcon, TrashIcon, FolderIcon, ExclamationmarkTriangleIcon, StarFillIcon, SparklesIcon, ChevronDownIcon, ChevronUpIcon, XMarkIcon } from '@navikt/aksel-icons'
import type { Funn, FunnPrioritet } from '../domain/types'
import { BekreftDialog } from '../components/BekreftDialog'
import { Button, Heading, Paragraph, Spinner, ToggleGroup, Tooltip } from '@digdir/designsystemet-react'
import { Dialogvindu } from '../components/Dialogvindu'
import { visVarsel } from '../components/varsler'
import { Avbrutt } from '../tema-forslag/embedding-klient'
import { avbrytForslag, settFremdrift, startKjoring, useFremdrift } from '../tema-forslag/forslag-status'
import { feilDetalj } from '../tema-forslag/feil-tekst'
import { fremdriftTekst } from '../tema-forslag/fremdrift-tekst'
import { IngenGpu } from '../tema-forslag/skriving-klient'
import { foreslaFunn, IngenSitater, IngenTemaerForFunn, IngenUtkast } from '../tema-forslag/foresla-funn'

type Gruppering = 'kategori' | 'prioritet'

const PRIORITETSREKKEFOLGE: FunnPrioritet[] = ['kritisk', 'hoy', 'middels', 'lav']

interface FunnoversiktProps {
  prosjektId: string
  versjon: number
  onRediger: (funn: Funn) => void
  onNyttFunn: () => void
  onEndret: () => void
  /** Valget av analyseversjon (en filterlinje under toppen). */
  versjonsvelger?: ReactNode
}

export function Funnoversikt({ prosjektId, versjon, onRediger, onNyttFunn, onEndret, versjonsvelger }: FunnoversiktProps) {
  const [funn, setFunn] = useState<Funn[]>([])
  const [temaerPerFunn, setTemaerPerFunn] = useState<Map<string, TemaKort[]>>(new Map())
  const [deltakerAntallPerFunn, setDeltakerAntallPerFunn] = useState<Map<string, number>>(new Map())
  const [gruppering, setGruppering] = useState<Gruppering>('kategori')
  const [underlagPerFunn, setUnderlagPerFunn] = useState<Map<string, { utdrag: number; deltakere: number }>>(new Map())
  const [sitaterPerFunn, setSitaterPerFunn] = useState<Map<string, SitatMedKontekst[]>>(new Map())

  useEffect(() => {
    hentFunn(prosjektId).then(async (liste) => {
      setFunn(liste)
      setTemaerPerFunn(await hentTemaerPerFunn(liste.map((f) => f.id)))
      const temaerPerFunnKart = await hentTemaerPerFunn(liste.map((f) => f.id))
      const deltakerAntall = await hentDeltakerAntallPerFunn(liste.map((f) => f.id))
      setDeltakerAntallPerFunn(deltakerAntall)
      // Underlaget er sitatene og deltakerne i temaene funnet hører til (som i rapporten); uten tema (eller uten kodet tekst i dem) teller sitatene som er koblet til funnet.
      const tellinger = await hentTemaSegmentTellinger(prosjektId)
      const underlag = new Map<string, { utdrag: number; deltakere: number }>()
      for (const f of liste) {
        const temaTellinger = (temaerPerFunnKart.get(f.id) ?? []).map((tk) => tellinger.get(tk.id)).filter((x): x is NonNullable<typeof x> => Boolean(x))
        const utdrag = temaTellinger.reduce((sum, x) => sum + x.totalt, 0)
        if (utdrag > 0) underlag.set(f.id, { utdrag, deltakere: new Set(temaTellinger.flatMap((x) => Object.keys(x.perDeltaker))).size })
      }
      setUnderlagPerFunn(underlag)
      const [ider, alle] = await Promise.all([hentSitatIderPerFunn(liste.map((f) => f.id)), hentSitaterForProsjekt(prosjektId)])
      const perId = new Map(alle.map((si) => [si.id, si]))
      const kart = new Map<string, SitatMedKontekst[]>()
      for (const [funnId, sitatIder] of ider) {
        // Fremhevede sitater først.
        const sitater = sitatIder.map((id) => perId.get(id)).filter((si): si is SitatMedKontekst => Boolean(si))
        kart.set(funnId, [...sitater.filter((si) => si.stjernemerket), ...sitater.filter((si) => !si.stjernemerket)])
      }
      setSitaterPerFunn(kart)
    })
  }, [prosjektId, versjon])

  const [slettKandidat, setSlettKandidat] = useState<Funn | null>(null)
  const foreslar = useFremdrift('funn')

  const [forklarer, setForklarer] = useState(false)
  // Forslaget forklares i en dialog hver gang man trykker på knappen, og starter først når man bekrefter.
  function startForesla() {
    if (!foreslar) setForklarer(true)
  }

  async function foresla() {
    if (foreslar) return
    settFremdrift('funn', { fase: 'laster-skrivemodell', andel: null })
    const signal = startKjoring('funn')
    try {
      const r = await foreslaFunn(prosjektId, (f) => settFremdrift('funn', f), signal)
      onEndret()
      visVarsel({ tittel: t.funn.foreslaFerdigTittel, tekst: t.funn.foreslaFerdigTekst(r.antall) })
    } catch (e) {
      if (e instanceof Avbrutt) {
        visVarsel({ tittel: t.forslagFremdrift.avbruttTittel, tekst: t.forslagFremdrift.avbruttTekst })
        return
      }
      const forklaring = e instanceof IngenTemaerForFunn ? t.funn.foreslaIngenTemaer : e instanceof IngenSitater ? t.funn.foreslaIngenSitater : e instanceof IngenUtkast ? t.funn.foreslaIngenUtkast : e instanceof IngenGpu ? t.funn.foreslaIngenGpu : null
      if (!forklaring) console.error('Foreslå funn feilet:', e)
      visVarsel({ tittel: forklaring ? t.temaforslag.ingenForslagTittel : t.funn.foreslaFeil, tekst: forklaring ?? `${t.funn.foreslaFeilHjelp} (${feilDetalj(e)})`, feil: !forklaring })
    } finally {
      settFremdrift('funn', null)
    }
  }

  async function slett(f: Funn) {
    setSlettKandidat(null)
    await hentKommandoBehandler().utfor(byggSlettFunnKommando(prosjektId, f))
    onEndret()
  }

  const grupper = new Map<string, Funn[]>()
  for (const f of funn) {
    const nokkel = gruppering === 'kategori' ? f.kategori || t.funn.ukategorisert : t.funn.prioritetNavn[f.prioritet]
    const liste = grupper.get(nokkel) ?? []
    liste.push(f)
    grupper.set(nokkel, liste)
  }
  const grupperNavn = [...grupper.keys()].sort((a, b) => {
    if (gruppering === 'prioritet') {
      const ia = PRIORITETSREKKEFOLGE.indexOf(funn.find((f) => t.funn.prioritetNavn[f.prioritet] === a)?.prioritet ?? 'lav')
      const ib = PRIORITETSREKKEFOLGE.indexOf(funn.find((f) => t.funn.prioritetNavn[f.prioritet] === b)?.prioritet ?? 'lav')
      return ia - ib
    }
    return a.localeCompare(b, 'nb')
  })

  return (
    <div className="funnoversikt">
      {/* Toppen som under «Data og koding»: tittel og forklaring til venstre, knappene til høyre, og valget av versjon som en filterlinje under. */}
      <div className="intervjuliste__topp">
        <div>
          <Heading level={2} data-size="md">
            {t.funn.oversiktTittel}
          </Heading>
          <Paragraph data-size="sm">{t.funn.versjonHjelp}</Paragraph>
        </div>
        <div className="intervjuliste__topphandlinger">
          <Tooltip content={t.funn.foreslaFunnHjelp}>
            <Button type="button" variant="secondary" data-color="brand2" aria-busy={foreslar ? true : undefined} disabled={Boolean(foreslar)} onClick={startForesla}>
              {foreslar ? <Spinner aria-hidden="true" /> : <SparklesIcon aria-hidden="true" />}
              {foreslar ? fremdriftTekst(foreslar, 'funn') : t.funn.foreslaFunn}
            </Button>
          </Tooltip>
          {foreslar && foreslar.fase !== 'lagrer' && (
            <Tooltip content={t.forslagFremdrift.avbryt}>
              <Button type="button" icon variant="secondary" data-color="brand2" aria-label={t.forslagFremdrift.avbryt} onClick={() => avbrytForslag('funn')}>
                <XMarkIcon aria-hidden="true" />
              </Button>
            </Tooltip>
          )}
          <Button type="button" variant="primary" onClick={onNyttFunn}>
            <PlusIcon aria-hidden="true" /> {t.funn.nyttFunn}
          </Button>
        </div>
      </div>
      {versjonsvelger}
      <div className="funnoversikt__gruppering" role="group" aria-label={t.funn.gruppertPa}>
        <span>{t.funn.gruppertPa}</span>
        <ToggleGroup value={gruppering} onChange={(v) => setGruppering(v as Gruppering)} data-size="sm" aria-label={t.funn.gruppertPa}>
          <ToggleGroup.Item value="kategori">
            <FolderIcon aria-hidden="true" />
            {t.funn.kategoriFelt}
          </ToggleGroup.Item>
          <ToggleGroup.Item value="prioritet">
            <ExclamationmarkTriangleIcon aria-hidden="true" />
            {t.funn.prioritetFelt}
          </ToggleGroup.Item>
        </ToggleGroup>
      </div>

      {funn.length === 0 && <p>{t.funn.ingenFunnEnna}</p>}

      {grupperNavn.map((navn) => (
        <section key={navn} className="funnoversikt__gruppe">
          <h4>{navn}</h4>
          <ul className="funnoversikt__tavle">
            {(grupper.get(navn) ?? []).map((f) => (
              <li key={f.id} className="funnkort">
                <div className="funnkort__header">
                  {/* Merkene står over tittelen, så lange titler brytes fritt og merkene aldri havner utenfor kortet. */}
                  <div className="funnkort__merker">
                    <span className={`merke merke--prioritet-${f.prioritet}`}>{t.funn.prioritetNavn[f.prioritet]}</span>
                    {f.opphav === 'ki' && (
                      <Tooltip content={t.funn.forslagMerkeHjelp}>
                        <span className="merke merke--forslag">
                          <SparklesIcon aria-hidden="true" />
                          {t.funn.forslagMerke}
                        </span>
                      </Tooltip>
                    )}
                  </div>
                  <strong className="funnkort__tittel">{f.tittel}</strong>
                </div>
                {f.innsikt && <p className="funnkort__innsikt">{f.innsikt}</p>}
                <p className="funnkort__meta">
                  {underlagPerFunn.has(f.id)
                    ? t.rapport.utdragFra(underlagPerFunn.get(f.id)!.utdrag, underlagPerFunn.get(f.id)!.deltakere)
                    : t.rapport.utdragFra((sitaterPerFunn.get(f.id) ?? []).length, deltakerAntallPerFunn.get(f.id) ?? 0)}
                  {(temaerPerFunn.get(f.id) ?? []).length > 0 && ` · ${(temaerPerFunn.get(f.id) ?? []).map((tk) => tk.navn).join(', ')}`}
                </p>
                <SitaterUnderFunn sitater={sitaterPerFunn.get(f.id) ?? []} />
                <div className="funnkort__handlinger">
                  <Button type="button" variant="secondary" data-size="sm" onClick={() => onRediger(f)}>
                    <PencilIcon aria-hidden="true" />
                    {t.koding.rediger}
                  </Button>
                  <Button type="button" variant="secondary" data-size="sm" data-color="danger" onClick={() => setSlettKandidat(f)}>
                    <TrashIcon aria-hidden="true" />
                    {t.koding.slettKode}
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      ))}

      {forklarer && (
        <Dialogvindu
          tittel={t.funn.forklaringTittel}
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
                  void foresla()
                }}
              >
                <SparklesIcon aria-hidden="true" />
                {t.funn.forklaringStart}
              </Button>
              <Button type="button" variant="secondary" data-color="brand2" onClick={() => setForklarer(false)}>
                {t.app.avbryt}
              </Button>
            </>
          }
        >
          <div className="temaforslag__forklaring">
            {t.funn.forklaringTekst.map((avsnitt) => (
              <Paragraph key={avsnitt}>{avsnitt}</Paragraph>
            ))}
          </div>
        </Dialogvindu>
      )}

      {slettKandidat && (
        <BekreftDialog
          tittel={t.funn.slettFunnTittel(slettKandidat.tittel)}
          tekst={t.funn.slettFunnTekst}
          bekreftTekst={t.funn.slettFunnBekreft}
          onBekreft={() => void slett(slettKandidat)}
          onAvbryt={() => setSlettKandidat(null)}
        />
      )}
    </div>
  )
}

/** Sitatene som er koblet til funnet: de fremhevede vises, og resten kommer fram med «Vis alle N sitater» (og skjules igjen med «Vis færre»), som på lerretet. */
function SitaterUnderFunn({ sitater }: { sitater: SitatMedKontekst[] }) {
  const [alle, setAlle] = useState(false)
  if (sitater.length === 0) return null
  const fremhevede = sitater.filter((si) => si.stjernemerket)
  const andre = sitater.filter((si) => !si.stjernemerket)
  const visning = (si: SitatMedKontekst) => (
    <li key={si.id} className="funnkort__sitat">
      {si.stjernemerket && <StarFillIcon aria-label={t.funn.fremhevetSitat} className="funnkort__stjerne" />}
      <span>
        «{si.renskeTekst || si.tekst}» <cite>({[si.taler, si.gruppe, ...Object.entries(si.tagger ?? {}).map(([navn, verdi]) => taggTekst({ navn, verdi }))].filter(Boolean).join(', ')})</cite>
      </span>
    </li>
  )
  return (
    <div className="funnkort__sitater">
      {fremhevede.length > 0 && (
        <ul aria-label={t.funn.fremhevedeSitaterTittel}>{fremhevede.map(visning)}</ul>
      )}
      {andre.length > 0 && alle && <ul>{andre.map(visning)}</ul>}
      {andre.length > 0 && (
        <Button type="button" variant="tertiary" data-size="sm" aria-expanded={alle} onClick={() => setAlle((v) => !v)}>
          {alle ? <ChevronUpIcon aria-hidden="true" /> : <ChevronDownIcon aria-hidden="true" />}
          {alle ? t.lerret.skjulUtdrag : sitater.length === 1 ? t.rapport.visSitatet : t.lerret.visAlleUtdrag(sitater.length)}
        </Button>
      )}
    </div>
  )
}
