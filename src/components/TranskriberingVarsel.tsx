// Varsel når en transkribering i køen er ferdig (eller feilet), med «Åpne» som tar deg til intervjuet. Det er et
// vanlig varsel i appen, ikke et nettleservarsel, og det vises også i andre prosjekter og på prosjektlisten.
import { useEffect } from 'react'
import { t } from '../i18n'
import { hentProsjekt } from '../data/prosjekt-repo'
import { abonnerPaaFerdig } from '../transkribering/bakgrunn'
import { visVarsel } from './varsler'
import { Varselstabel } from './Varselstabel'

export function TranskriberingVarsel({ onApne }: { onApne: (prosjektId: string, sesjonId: string) => void }) {
  useEffect(
    () =>
      abonnerPaaFerdig((m) => {
        void hentProsjekt(m.prosjektId).then((p) => {
          const prosjekt = p?.navn ?? ''
          visVarsel({
            tittel: m.ok ? t.transkribering.varselFerdig : t.transkribering.varselFeilet,
            tekst: (m.ok ? t.transkribering.varselTekstFerdig : t.transkribering.varselTekstFeilet)(m.navn, prosjekt),
            feil: !m.ok,
            handling: { tekst: t.transkribering.varselApne, utfor: () => onApne(m.prosjektId, m.sesjonId) },
          })
        })
      }),
    [onApne],
  )
  return <Varselstabel />
}
