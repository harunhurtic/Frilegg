// «Lagring» i Info: hvor mye plass nettleseren gir Frilegg og hvor mye som er brukt, om lagringen er varig, og hva man kan gjøre
// i nettleseren man bruker (grensene og rådene varierer mellom Chrome/Edge, Firefox og Safari).
import { useCallback, useEffect, useState } from 'react'
import { TrashIcon } from '@navikt/aksel-icons'
import { Button, Heading, Paragraph } from '@digdir/designsystemet-react'
import { t } from '../i18n'
import { erLavPlass, formaterBytes, hentPlass, type Plass } from '../data/lagringsplass'
import { fjernSlettedeMedier, listOpptak, maalMediebruk, type Mediebruk, type Opptak } from '../data/medielager-opprydding'
import { fjernMedieFil } from '../import/medielagring'
import { listLagredeModeller } from './modell-lager'
import { BekreftDialog } from '../components/BekreftDialog'
import { hentFullModus } from '../lagring/full-lagring'
import { MEDIEMAPPE_ENDRET, mediemappenavn } from '../lagring/medie-mappe'

/** Opptakene delt opp etter prosjekt: prosjektet som tar mest plass først, og størst fil først i hvert prosjekt. */
function grupperEtterProsjekt(opptak: Opptak[]): { prosjektId: string; prosjekt: string; bytes: number; opptak: Opptak[] }[] {
  const kart = new Map<string, { prosjektId: string; prosjekt: string; bytes: number; opptak: Opptak[] }>()
  for (const o of opptak) {
    const g = kart.get(o.prosjektId) ?? { prosjektId: o.prosjektId, prosjekt: o.prosjekt, bytes: 0, opptak: [] }
    g.bytes += o.bytes
    g.opptak.push(o)
    kart.set(o.prosjektId, g)
  }
  return [...kart.values()].sort((a, b) => b.bytes - a.bytes)
}

export function LagringFane({ prosjekt }: { prosjekt?: { id: string; navn: string } | null }) {
  const [plass, setPlass] = useState<Plass | null | undefined>(undefined)

  const [bruk, setBruk] = useState<{ mediebruk: Mediebruk; modeller: number } | null>(null)
  const [frigjor, setFrigjor] = useState<'alle' | 'prosjekt' | null>(null)
  const [frigjort, setFrigjort] = useState<number | null>(null)
  const [opptak, setOpptak] = useState<Opptak[] | null>(null)
  const [fjernOpptak, setFjernOpptak] = useState<Opptak | null>(null)

  const last = useCallback(async () => {
    setPlass(await hentPlass())
    try {
      const [mediebruk, modeller] = await Promise.all([maalMediebruk(prosjekt?.id), listLagredeModeller()])
      setBruk({ mediebruk, modeller: modeller.reduce((sum, m) => sum + m.storrelseBytes, 0) })
      setOpptak(await listOpptak())
    } catch {
      setBruk(null)
    }
  }, [prosjekt?.id])
  useEffect(() => {
    void last()
  }, [last])

  // Mappen kan bli tilgjengelig mens fanen er åpen.
  const [, oppdaterMappe] = useState(0)
  useEffect(() => {
    const endret = () => oppdaterMappe((v) => v + 1)
    window.addEventListener(MEDIEMAPPE_ENDRET, endret)
    return () => window.removeEventListener(MEDIEMAPPE_ENDRET, endret)
  }, [])
  const fullModus = hentFullModus()
  const andel = plass ? Math.min(1, plass.brukt / plass.kvote) : 0
  return (
    <>
      <section className="info__seksjon lagringfane__sikkerhetskopi">
        <Heading level={3} data-size="2xs">{t.lagringFane.sikkerhetskopiTittel}</Heading>
        <Paragraph>{t.lagringFane.sikkerhetskopi}</Paragraph>
        <Paragraph>{t.lagringFane.sikkerhetskopiMappe}</Paragraph>
      </section>

      <Heading level={3} data-size="xs">{t.lagringFane.tittel}</Heading>
      <Paragraph>{t.lagringFane.ingress}</Paragraph>

      <section className="info__seksjon">
        {plass === undefined ? null : plass ? (
          <>
            <Paragraph>{t.lagringFane.brukt(formaterBytes(plass.brukt), formaterBytes(plass.kvote))}</Paragraph>
            <progress className="lagringfane__stolpe" value={andel} max={1} aria-label={t.lagringFane.brukt(formaterBytes(plass.brukt), formaterBytes(plass.kvote))} />
            <Paragraph data-size="sm">{t.lagringFane.ledig(formaterBytes(Math.max(0, plass.kvote - plass.brukt)))}</Paragraph>
            <Paragraph data-size="sm">{t.lagringFane.anslagNotat}</Paragraph>
            {andel > 0.8 && (
              <Paragraph data-size="sm" role="alert">
                {t.lagringFane.nesten}
              </Paragraph>
            )}
          </>
        ) : (
          <Paragraph>{t.lagringFane.kanIkkeMales}</Paragraph>
        )}
        {plass && erLavPlass(plass) && (
          <>
            <Paragraph data-size="sm" role="alert">
              {t.lagringFane.lavPlassDisk}
            </Paragraph>
            <Paragraph data-size="sm" role="status" className="lagringfane__fullinfo">
              {fullModus === 'mappe' ? t.lagringFane.fullMappeInfo(mediemappenavn() ?? '') : fullModus === 'velg-mappe' ? t.lagringFane.fullVelgMappeInfo : t.lagringFane.fullKunNettleserInfo}
            </Paragraph>
          </>
        )}
      </section>

      <section className="info__seksjon">
        <Heading level={3} data-size="2xs" className="lagringfane__grensetittel">{t.lagringFane.hvaTarPlassTittel}</Heading>
        {bruk && plass && (
          <>
          <Paragraph data-size="sm">{t.lagringFane.plassGjelderNettleser}</Paragraph>
          <ul className="lagringfane__liste">
            <li>
              {t.lagringFane.opptak}: {formaterBytes(bruk.mediebruk.totalt)}
            </li>
            <li>
              {t.lagringFane.modeller}: {formaterBytes(bruk.modeller)}
            </li>
            <li>
              {t.lagringFane.annet}: {formaterBytes(Math.max(0, plass.brukt - bruk.mediebruk.totalt - bruk.modeller))}
            </li>
          </ul>
          </>
        )}
        {bruk && bruk.mediebruk.slettet > 0 ? (
          <>
            <Paragraph data-size="sm">{t.lagringFane.slettetTarPlass(formaterBytes(bruk.mediebruk.slettet))}</Paragraph>
            {prosjekt && bruk.mediebruk.slettetIProsjekt > 0 && (
              <Paragraph data-size="sm">{t.lagringFane.slettetTarPlassIProsjekt(formaterBytes(bruk.mediebruk.slettetIProsjekt), prosjekt.navn)}</Paragraph>
            )}
            <Paragraph data-size="sm">{t.lagringFane.slettetForklaring}</Paragraph>
            <div className="lagringfane__handling">
              {prosjekt && bruk.mediebruk.slettetIProsjekt > 0 && (
                <Button type="button" variant="secondary" data-color="danger" data-size="sm" onClick={() => setFrigjor('prosjekt')}>
                  <TrashIcon aria-hidden="true" />
                  {t.lagringFane.frigjorProsjekt}
                </Button>
              )}
              <Button type="button" variant="secondary" data-color="danger" data-size="sm" onClick={() => setFrigjor('alle')}>
                <TrashIcon aria-hidden="true" />
                {t.lagringFane.frigjor}
              </Button>
            </div>
          </>
        ) : null}
        {frigjort !== null && (
          <Paragraph data-size="sm" role="status">
            {t.lagringFane.frigjort(formaterBytes(frigjort))}
          </Paragraph>
        )}
        <Heading level={3} data-size="2xs" className="lagringfane__grensetittel">{t.lagringFane.opptakTittel}</Heading>
        <Paragraph data-size="sm">{t.lagringFane.opptakForklaring}</Paragraph>
        <Paragraph data-size="sm">{t.lagringFane.opptakMappeNotat}</Paragraph>
        {opptak && opptak.length > 0 && (
          <div className="lagringfane__prosjekter">
            {grupperEtterProsjekt(opptak).map((g) => (
              <section key={g.prosjektId} className="lagringfane__prosjekt" aria-label={g.prosjekt}>
                <Heading level={4} data-size="2xs" className="lagringfane__prosjekttittel">
                  {g.prosjekt}
                  <small>
                    {t.lagringFane.opptakIProsjekt(g.opptak.length)} · {formaterBytes(g.bytes)}
                  </small>
                </Heading>
                <ul className="lagringfane__opptak">
                  {g.opptak.map((o) => (
                    <li key={o.filsti}>
                      <span>
                        <strong>{o.navn}</strong>
                        <br />
                        <small>
                          {t.lagringFane.opptakstype[o.type]} · {formaterBytes(o.bytes)}
                        </small>
                      </span>
                      <Button type="button" variant="secondary" data-color="danger" data-size="sm" aria-label={t.lagringFane.fjernOpptakFor(o.navn)} onClick={() => setFjernOpptak(o)}>
                        <TrashIcon aria-hidden="true" />
                        {t.lagringFane.fjernOpptak}
                      </Button>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        )}
        {opptak && opptak.length === 0 && <Paragraph data-size="sm">{t.lagringFane.ingenOpptak}</Paragraph>}
      </section>
      {fjernOpptak && (
        <BekreftDialog
          tittel={t.lagringFane.fjernOpptakTittel(fjernOpptak.navn, fjernOpptak.prosjekt)}
          tekst={t.lagringFane.fjernOpptakTekst}
          bekreftTekst={t.lagringFane.fjernOpptakBekreft}
          onBekreft={() => {
            const o = fjernOpptak
            setFjernOpptak(null)
            void fjernMedieFil(o.filsti).then(() => {
              setFrigjort(o.bytes)
              void last()
            })
          }}
          onAvbryt={() => setFjernOpptak(null)}
        />
      )}
      {frigjor && (
        <BekreftDialog
          tittel={frigjor === 'prosjekt' && prosjekt ? t.lagringFane.frigjorProsjektTittel(prosjekt.navn) : t.lagringFane.frigjorTittel}
          tekst={frigjor === 'prosjekt' && prosjekt ? t.lagringFane.frigjorProsjektTekst(prosjekt.navn) : t.lagringFane.frigjorTekst}
          bekreftTekst={t.lagringFane.frigjorBekreft}
          onBekreft={() => {
            const omfang = frigjor
            setFrigjor(null)
            void fjernSlettedeMedier(omfang === 'prosjekt' ? prosjekt?.id : undefined).then((b) => {
              setFrigjort(b)
              void last()
            })
          }}
          onAvbryt={() => setFrigjor(null)}
        />
      )}
    </>
  )
}
