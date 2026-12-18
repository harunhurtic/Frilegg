// Tematisering: et lerret over hele fanen, med en «Liste»-visning som
// alternativ (tastatur og skjermleser) i stedet for sammenleggbare seksjoner.
import { useEffect, useState } from 'react'
import { useOnboardingTilstand } from '../onboarding/styring'
import { ToggleGroup, Tabs, Heading, Paragraph } from '@digdir/designsystemet-react'
import { t } from '../i18n'
import { naviger } from '../core/router'
import { Analysefaner } from './Analysefaner'
import { TemaLerret } from '../kart/TemaLerret'
import { Kodebok } from '../koding/Kodebok'
import { TemaListe } from '../koding/TemaListe'
import { SegmentBrowser } from '../koding/SegmentBrowser'
import { Hierarkivisning } from '../kart/Hierarkivisning'
import { Sitatbibliotek } from '../kart/Sitatbibliotek'

interface TematiseringProps {
  prosjektId: string
}

type Visning = 'lerret' | 'liste'

function AnalyseInnhold({ prosjektId }: TematiseringProps) {
  const [versjon, setVersjon] = useState(0)
  const [visning, setVisning] = useState<Visning>('lerret')
  const [valgtTemaId, setValgtTemaId] = useState<string | null>(null)
  const varsleEndring = () => setVersjon((v) => v + 1)
  // Eksempeldataene i gjennomgangen endres underveis; visningen laster på nytt.
  const dataVersjon = useOnboardingTilstand().dataVersjon
  useEffect(() => {
    if (dataVersjon > 0) setVersjon((v) => v + 1)
  }, [dataVersjon])

  const velger = (
    <ToggleGroup value={visning} onChange={(v) => setVisning(v as Visning)} aria-label={t.lerret.visning} data-size="sm">
      <ToggleGroup.Item value="lerret">{t.lerret.visningLerret}</ToggleGroup.Item>
      <ToggleGroup.Item value="liste">{t.lerret.visningListe}</ToggleGroup.Item>
    </ToggleGroup>
  )

  return (
    <div className="tematisering__innhold">
      <h2 className="skjult-visuelt">{t.lerret.sideTittel}</h2>
      {/* Samme plass i begge visninger, så bryteren aldri flytter seg. */}
      <div className="flytende flytende--visning">{velger}</div>
      {visning === 'lerret' ? (
        <>
          <TemaLerret prosjektId={prosjektId} versjon={versjon} onEndret={varsleEndring} onTilIntervjuer={() => naviger('data-og-koding')} />
        </>
      ) : (
        <div className="listevisning">
          <div className="listevisning__topp">
            <div>
              <Heading level={2} data-size="md">
                {t.lerret.listeTittel}
              </Heading>
              <Paragraph data-size="sm">{t.lerret.listeHjelp}</Paragraph>
            </div>
          </div>
          <Tabs defaultValue="temaer">
            <Tabs.List>
              <Tabs.Tab value="temaer">{t.kart.hierarkiTittel}</Tabs.Tab>
              <Tabs.Tab value="koder">{t.kart.kodebokSeksjonTittel}</Tabs.Tab>
              <Tabs.Tab value="utdrag">{t.koding.segmenterTittel}</Tabs.Tab>
              <Tabs.Tab value="sitater">{t.kart.sitatbibliotekTittel}</Tabs.Tab>
            </Tabs.List>
            <Tabs.Panel value="temaer">
              <TemaListe prosjektId={prosjektId} versjon={versjon} onEndret={varsleEndring} />
              <Hierarkivisning prosjektId={prosjektId} versjon={versjon} valgtTemaId={valgtTemaId} onVelgTema={setValgtTemaId} onEndret={varsleEndring} />
            </Tabs.Panel>
            <Tabs.Panel value="koder">
              <Kodebok prosjektId={prosjektId} />
            </Tabs.Panel>
            <Tabs.Panel value="utdrag">
              <SegmentBrowser prosjektId={prosjektId} versjon={versjon} onEndret={varsleEndring} />
            </Tabs.Panel>
            <Tabs.Panel value="sitater">
              <Sitatbibliotek prosjektId={prosjektId} versjon={versjon} onEndret={varsleEndring} />
            </Tabs.Panel>
          </Tabs>
        </div>
      )}
    </div>
  )
}

/** Analyse: faner for versjoner av analysen. Hver versjon har egne temaer og eget lerret. */
export function Tematisering({ prosjektId }: TematiseringProps) {
  return (
    <section className="tematisering">
      <Analysefaner prosjektId={prosjektId} innhold={(analyseId) => <AnalyseInnhold key={analyseId} prosjektId={prosjektId} />} />
    </section>
  )
}
