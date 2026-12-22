// Funn: egne konklusjoner og anbefalinger, med kobling til temaer og sitater.
// Funn kan tas med i rapporten (fanen Rapport).
import { useEffect, useState } from 'react'
import { Select } from '@digdir/designsystemet-react'
import { t } from '../i18n'
import { settAktivAnalyseId, hentAktivAnalyseId } from '../core/analyse-kontekst'
import { sikreAnalyser } from '../data/analyse-repo'
import { ANALYSE_LAGRINGSNOKKEL } from './Analysefaner'
import type { Analyse } from '../domain/types'
import { useOnboardingTilstand } from '../onboarding/styring'
import { Funnoversikt } from '../funn/Funnoversikt'
import { Funnskjema } from '../funn/Funnskjema'
import type { Funn } from '../domain/types'

export function FunnFane({ prosjektId }: { prosjektId: string }) {
  const [versjon, setVersjon] = useState(0)
  const [redigererFunn, setRedigererFunn] = useState<Funn | null | 'ny'>(null)
  const varsleEndring = () => setVersjon((v) => v + 1)
  // Funn hører til en versjon av analysen: her vises hvilken, og den kan byttes (samme valg som i Analyse og Rapport).
  const [analyser, setAnalyser] = useState<Analyse[]>([])
  const [aktivId, setAktivId] = useState(hentAktivAnalyseId())
  useEffect(() => {
    void sikreAnalyser(prosjektId).then(setAnalyser)
  }, [prosjektId])
  function velgVersjon(id: string) {
    settAktivAnalyseId(id)
    try {
      localStorage.setItem(ANALYSE_LAGRINGSNOKKEL + prosjektId, id)
    } catch {
      /* lagring er valgfritt */
    }
    setAktivId(id)
    varsleEndring()
  }
  const dataVersjon = useOnboardingTilstand().dataVersjon
  useEffect(() => {
    if (dataVersjon > 0) setVersjon((v) => v + 1)
  }, [dataVersjon])

  return (
    <section className="rapportfane">
      <Funnoversikt
        prosjektId={prosjektId}
        versjon={versjon}
        onRediger={(f) => setRedigererFunn(f)}
        onNyttFunn={() => setRedigererFunn('ny')}
        onEndret={varsleEndring}
        versjonsvelger={
          analyser.length > 0 ? (
            <div className="intervjuliste__filter" role="group" aria-label={t.funn.versjonAvAnalysen}>
              <span className="intervjuliste__filter-tittel">{t.funn.versjonAvAnalysen}</span>
              <Select data-size="sm" aria-label={t.funn.versjonAvAnalysen} value={analyser.some((a) => a.id === aktivId) ? aktivId : analyser[0].id} onChange={(e) => velgVersjon(e.target.value)}>
                {analyser.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.navn}
                  </option>
                ))}
              </Select>
            </div>
          ) : null
        }
      />
      {redigererFunn && (
        <Funnskjema
          prosjektId={prosjektId}
          funn={redigererFunn === 'ny' ? null : redigererFunn}
          onLukk={() => setRedigererFunn(null)}
          onFerdig={() => {
            setRedigererFunn(null)
            varsleEndring()
          }}
        />
      )}
    </section>
  )
}
