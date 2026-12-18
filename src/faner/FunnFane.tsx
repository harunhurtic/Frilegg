// Funn: egne konklusjoner og anbefalinger, med kobling til temaer og sitater.
// Funn kan tas med i rapporten (fanen Rapport).
import { useEffect, useState } from 'react'
import { useOnboardingTilstand } from '../onboarding/styring'
import { Funnoversikt } from '../funn/Funnoversikt'
import { Funnskjema } from '../funn/Funnskjema'
import type { Funn } from '../domain/types'

export function FunnFane({ prosjektId }: { prosjektId: string }) {
  const [versjon, setVersjon] = useState(0)
  const [redigererFunn, setRedigererFunn] = useState<Funn | null | 'ny'>(null)
  const varsleEndring = () => setVersjon((v) => v + 1)
  const dataVersjon = useOnboardingTilstand().dataVersjon
  useEffect(() => {
    if (dataVersjon > 0) setVersjon((v) => v + 1)
  }, [dataVersjon])

  return (
    <section className="rapportfane">
      <Funnoversikt prosjektId={prosjektId} versjon={versjon} onRediger={(f) => setRedigererFunn(f)} onNyttFunn={() => setRedigererFunn('ny')} onEndret={varsleEndring} />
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
