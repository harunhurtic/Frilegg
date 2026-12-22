// Innstillinger: ekte valg som styrer appen, delt i faner. «Transkribering»
// velger standard språk og modellstørrelse og administrerer nedlastede
// modeller.
import { useCallback, useEffect, useState } from 'react'
import { Button, Field, Heading, Label, Paragraph, Select, Tabs } from '@digdir/designsystemet-react'
import { TrashIcon } from '@navikt/aksel-icons'
import { t } from '../i18n'
import { Dialogvindu } from '../components/Dialogvindu'
import { BekreftDialog } from '../components/BekreftDialog'
import { listLagredeModeller, slettLagretModell, type LagretModell } from './modell-lager'
import { MODELLSTORRELSER, TRANSKRIBERINGSSPRAK, velgModell, type Modellstorrelse, type Transkriberingssprak } from './modellregister'
import { hentTranskriberingsstandard, lagreTranskriberingsstandard } from './standardvalg'
import { OmFane, OnboardingFane, LisensFane, StottFane, TilbakemeldingFane, KildekodeFane } from './InfoFaner'
import { TEMAFORSLAG_MODELL } from '../tema-forslag/forslag'
import { SKRIVEMODELL } from '../tema-forslag/skriving'
import { LagringFane } from './LagringFane'

export type InnstillingerFane = 'om' | 'onboarding' | 'transkribering' | 'lagring' | 'lisenser' | 'tilbakemelding' | 'kildekode' | 'stott'

interface Props {
  onLukk: () => void
  startFane?: InnstillingerFane
  /** Viser introduksjonen igjen (bare i et åpent prosjekt). */
  onVisIntro?: () => void
  /** Prosjektet som er åpent (hvis noe er det), så plass kan frigjøres bare i det. */
  prosjekt?: { id: string; navn: string } | null
}

const SPRAK_LABEL: Record<Transkriberingssprak, string> = {
  bokmaal: t.transkribering.sprakBokmaal,
  nynorsk: t.transkribering.sprakNynorsk,
  engelsk: t.transkribering.sprakEngelsk,
  automatisk: t.transkribering.sprakAutomatisk,
}

const STORRELSE_LABEL: Record<Modellstorrelse, string> = {
  tiny: t.transkribering.storrelseTiny,
  base: t.transkribering.storrelseBase,
  small: t.transkribering.storrelseSmall,
  medium: t.transkribering.storrelseMedium,
}

export function InnstillingerDialog({ onLukk, startFane = 'om', onVisIntro, prosjekt }: Props) {
  const [modeller, setModeller] = useState<LagretModell[] | null>(null)
  const [standard, setStandard] = useState(hentTranskriberingsstandard)

  const lastModeller = useCallback(() => {
    listLagredeModeller().then(setModeller)
  }, [])

  useEffect(() => {
    lastModeller()
  }, [lastModeller])

  function endreStandard(ny: Partial<typeof standard>) {
    const oppdatert = { ...standard, ...ny }
    setStandard(oppdatert)
    lagreTranskriberingsstandard(oppdatert)
  }

  const [slettModellId, setSlettModellId] = useState<string | null>(null)

  async function slett(modellId: string) {
    setSlettModellId(null)
    await slettLagretModell(modellId)
    lastModeller()
  }

  const valgt = velgModell(standard.sprak, standard.storrelse)
  const erForslagsmodell = (m: LagretModell) => m.modellId === TEMAFORSLAG_MODELL || m.modellId === SKRIVEMODELL
  const transkriberingsmodeller = modeller?.filter((m) => !erForslagsmodell(m)) ?? null
  const forslagsmodeller = modeller?.filter(erForslagsmodell) ?? null

  function modellListe(liste: LagretModell[] | null) {
    if (!liste) return null
    if (liste.length === 0) return <Paragraph data-size="sm">{t.innstillinger.ingenModellerLagret}</Paragraph>
    return (
      <ul className="innstillinger__modeller">
        {liste.map((modell) => (
          <li key={modell.modellId}>
            <span>
              <strong>{modell.modellId}</strong>
              <br />
              <small>{t.innstillinger.modellStorrelse(Math.round(modell.storrelseBytes / (1024 * 1024)))}</small>
            </span>
            <Button type="button" variant="tertiary" data-color="danger" data-size="sm" onClick={() => setSlettModellId(modell.modellId)}>
              <TrashIcon aria-hidden="true" />
              {t.innstillinger.slettModell}
            </Button>
          </li>
        ))}
      </ul>
    )
  }

  return (
    <>
    <Dialogvindu tittel={t.info.tittel} onLukk={onLukk} stor>
      <Tabs defaultValue={startFane} data-size="sm" className="innstillinger__faner">
        <Tabs.List>
          <Tabs.Tab value="om">{t.info.fanerOm}</Tabs.Tab>
          <Tabs.Tab value="onboarding">{t.info.fanerOnboarding}</Tabs.Tab>
          <Tabs.Tab value="transkribering">{t.innstillinger.fanerTranskribering}</Tabs.Tab>
          <Tabs.Tab value="lagring">{t.info.fanerLagring}</Tabs.Tab>
          <Tabs.Tab value="lisenser">{t.info.fanerLisenser}</Tabs.Tab>
          <Tabs.Tab value="tilbakemelding">{t.info.fanerTilbakemelding}</Tabs.Tab>
          <Tabs.Tab value="kildekode">{t.info.fanerKildekode}</Tabs.Tab>
          <Tabs.Tab value="stott">{t.info.fanerStott}</Tabs.Tab>
        </Tabs.List>

        <Tabs.Panel value="om" className="innstillinger__fane">
          <OmFane />
        </Tabs.Panel>

        <Tabs.Panel value="onboarding" className="innstillinger__fane">
          <OnboardingFane onVisIntro={onVisIntro} />
        </Tabs.Panel>

        <Tabs.Panel value="lagring" className="innstillinger__fane">
          <LagringFane prosjekt={prosjekt} />
        </Tabs.Panel>

        <Tabs.Panel value="lisenser" className="innstillinger__fane">
          <LisensFane />
        </Tabs.Panel>

        <Tabs.Panel value="tilbakemelding" className="innstillinger__fane">
          <TilbakemeldingFane />
        </Tabs.Panel>

        <Tabs.Panel value="kildekode" className="innstillinger__fane">
          <KildekodeFane />
        </Tabs.Panel>

        <Tabs.Panel value="stott" className="innstillinger__fane">
          <StottFane />
        </Tabs.Panel>

        <Tabs.Panel value="transkribering" className="innstillinger__fane">
          <Heading level={3} data-size="xs">{t.innstillinger.standardTittel}</Heading>
          <Paragraph data-size="sm">{t.innstillinger.standardHjelp}</Paragraph>
          <div className="innstillinger__felt">
            <Field>
              <Label>{t.transkribering.sprak}</Label>
              <Select value={standard.sprak} onChange={(e) => endreStandard({ sprak: e.target.value as Transkriberingssprak })}>
                {TRANSKRIBERINGSSPRAK.map((s) => (
                  <option key={s} value={s}>{SPRAK_LABEL[s]}</option>
                ))}
              </Select>
            </Field>
            <Field>
              <Label>{t.transkribering.modellstorrelse}</Label>
              <Select value={standard.storrelse} onChange={(e) => endreStandard({ storrelse: e.target.value as Modellstorrelse })}>
                {MODELLSTORRELSER.map((s) => (
                  <option key={s} value={s}>{STORRELSE_LABEL[s]}</option>
                ))}
              </Select>
            </Field>
          </div>
          <Paragraph data-size="sm">{t.innstillinger.valgtModell(valgt.modellId, valgt.anslattStorrelseMb)}</Paragraph>

          <Heading level={3} data-size="2xs">{t.innstillinger.transkriberingsmodeller}</Heading>
          <Paragraph data-size="sm">{t.innstillinger.transkriberingsmodellerHjelp}</Paragraph>
          {modellListe(transkriberingsmodeller)}

          <Heading level={3} data-size="2xs">{t.innstillinger.forslagsmodeller}</Heading>
          <Paragraph data-size="sm">{t.innstillinger.forslagsmodellerHjelp}</Paragraph>
          {modellListe(forslagsmodeller)}
        </Tabs.Panel>

      </Tabs>
    </Dialogvindu>
    {slettModellId && (
      <BekreftDialog
        tittel={t.innstillinger.slettModellTittel(slettModellId)}
        tekst={t.innstillinger.slettModellTekst}
        bekreftTekst={t.innstillinger.slettModellBekreft}
        onBekreft={() => void slett(slettModellId)}
        onAvbryt={() => setSlettModellId(null)}
      />
    )}
    </>
  )
}
