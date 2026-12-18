// Rapport: bygges automatisk av temaene og sitatene, kan forhåndsvises og
// lastes ned. Funn fra fanen Funn kan tas med.
import { RapportSide } from '../rapport/RapportSide'

export function RapportFane({ prosjektId, prosjektNavn }: { prosjektId: string; prosjektNavn: string }) {
  return (
    <section className="rapportfane">
      <RapportSide prosjektId={prosjektId} prosjektNavn={prosjektNavn} versjon={0} />
    </section>
  )
}
