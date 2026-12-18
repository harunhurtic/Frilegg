import { erTranskripsjonsfil, STOTTEDE_TRANSKRIPSJONSFORMATER } from './tolk'

const MEDIE_ENDELSER = ['.mp4', '.mov', '.webm', '.mkv', '.mp3', '.wav', '.m4a']

/** Alt som kan lastes opp: video, lyd og transkripsjoner. */
export const STOTTEDE_ENDELSER: string[] = [...MEDIE_ENDELSER, ...(STOTTEDE_TRANSKRIPSJONSFORMATER as readonly string[])]

export function erStottetFil(filnavn: string): boolean {
  return STOTTEDE_ENDELSER.includes(endelse(filnavn))
}

export interface Filgruppe {
  id: string
  navn: string
  medieFil: File | null
  transkripsjonFil: File | null
}

function endelse(filnavn: string): string {
  const i = filnavn.lastIndexOf('.')
  return i === -1 ? '' : filnavn.slice(i).toLowerCase()
}

function stamme(filnavn: string): string {
  const i = filnavn.lastIndexOf('.')
  return i === -1 ? filnavn : filnavn.slice(0, i)
}

/**
 * Grupperer importerte filer etter filnavn uten etternavn, slik at
 * en video og tilhørende transkripsjon med samme stammenavn parres sammen
 * automatisk.
 */
export function grupperFiler(filer: File[]): Filgruppe[] {
  const grupper = new Map<string, Filgruppe>()
  for (const fil of filer) {
    const nokkel = stamme(fil.name).toLowerCase()
    let gruppe = grupper.get(nokkel)
    if (!gruppe) {
      gruppe = { id: crypto.randomUUID(), navn: stamme(fil.name), medieFil: null, transkripsjonFil: null }
      grupper.set(nokkel, gruppe)
    }
    const ext = endelse(fil.name)
    if (MEDIE_ENDELSER.includes(ext)) gruppe.medieFil = fil
    else if (erTranskripsjonsfil(fil.name)) gruppe.transkripsjonFil = fil
  }
  return [...grupper.values()]
}
