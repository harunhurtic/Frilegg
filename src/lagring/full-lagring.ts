// Hva som skjer med nye opptak når nettleserens lagring er full, avhengig av hva nettleseren og prosjektet har:
//   mappe          prosjektet har en tilgjengelig mappe: opptakene lagres rett i den og spilles av derfra
//   velg-mappe     nettleseren kan lagre til mappe, men prosjektet har ingen (ennå): brukeren kan velge en
//   kun-nettleser  nettleseren kan bare lagre i nettleseren: opptak må fjernes, eller man kan bytte nettleser
import { stotterMappelagring } from './mappe-lager'
import { mediemappenavn } from './medie-mappe'

export type FullModus = 'mappe' | 'velg-mappe' | 'kun-nettleser'

export function hentFullModus(): FullModus {
  if (mediemappenavn()) return 'mappe'
  return stotterMappelagring() ? 'velg-mappe' : 'kun-nettleser'
}

/** Sendes (for eksempel fra opplastingsvinduet) for å åpne mappevelgeren for det åpne prosjektet. */
export const VELG_MAPPE_HENDELSE = 'frilegg:velg-mappe'
/** Sendes for å åpne Info › Lagring. */
export const APNE_LAGRING_HENDELSE = 'frilegg:apne-lagring'
