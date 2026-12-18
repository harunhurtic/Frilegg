// Lagrer ferdige transkriberinger i intervjuet de hører til, uansett om
// dialogen de ble startet fra fortsatt er åpen. Jobber uten mål (maal) berøres ikke.
import { hentKommandoBehandler } from '../core/commands'
import { byggErstattTranskripsjonKommando } from '../core/sesjon-kommandoer'
import { hentTranskripsjonForSesjon } from '../data/sesjon-repo'
import { t } from '../i18n'
import { lastMedieBlob } from '../import/medielagring'
import { abonnerPaaEndringerUtenfra } from '../data/db-client'
import { deltTranskriberingsko, type KoJobb } from './ko'

const anvendt = new Set<string>()
const feilVarslet = new Set<string>()
const lyttere = new Set<() => void>()
let startet = false

/** Kalles når en ferdig transkripsjon er lagret i et intervju (lister og editor kan laste på nytt). */
export function abonnerPaaAnvendt(lytter: () => void): () => void {
  lyttere.add(lytter)
  return () => {
    lyttere.delete(lytter)
  }
}

// Endrer en annen fane dataene (for eksempel når en transkribering der blir ferdig), lastes lister og editor på nytt her også.
abonnerPaaEndringerUtenfra(() => {
  for (const lytter of lyttere) lytter()
})

export interface FerdigMelding {
  navn: string
  ok: boolean
  prosjektId: string
  sesjonId: string
}

const ferdigLyttere = new Set<(r: FerdigMelding) => void>()

/** Kalles når en transkribering i køen er ferdig (og lagret i intervjuet), eller feilet. */
export function abonnerPaaFerdig(lytter: (r: FerdigMelding) => void): () => void {
  ferdigLyttere.add(lytter)
  return () => {
    ferdigLyttere.delete(lytter)
  }
}

async function anvend(jobb: KoJobb): Promise<void> {
  if (!jobb.maal || !jobb.resultat) return
  try {
    const transkripsjon = await hentTranskripsjonForSesjon(jobb.maal.sesjonId)
    if (!transkripsjon) throw new Error('Fant ikke intervjuet som transkripsjonen hører til.')
    if (jobb.resultat.ytringer.length === 0) throw new Error(t.editor.transkriberTom)
    await hentKommandoBehandler().utfor(byggErstattTranskripsjonKommando(jobb.maal.prosjektId, transkripsjon.id, jobb.resultat, transkripsjon.kilde))
    deltTranskriberingsko.fjern(jobb.id)
    for (const l of ferdigLyttere) l({ navn: jobb.navn, ok: true, prosjektId: jobb.maal.prosjektId, sesjonId: jobb.maal.sesjonId })
  } catch (feil) {
    anvendt.delete(jobb.id)
    deltTranskriberingsko.markerFeil(jobb.id, feil instanceof Error ? feil.message : String(feil))
  } finally {
    for (const lytter of lyttere) lytter()
  }
}

/** Starter lyttingen på transkriberingskøen én gang for hele appen. */
export function startBakgrunnsanvendelse(): void {
  if (startet) return
  startet = true
  void deltTranskriberingsko.gjenopprett(lastMedieBlob)
  deltTranskriberingsko.abonner((jobber) => {
    for (const jobb of jobber) {
      if (jobb.maal && jobb.status === 'feil' && !feilVarslet.has(jobb.id)) {
        feilVarslet.add(jobb.id)
        for (const l of ferdigLyttere) l({ navn: jobb.navn, ok: false, prosjektId: jobb.maal.prosjektId, sesjonId: jobb.maal.sesjonId })
      } else if (jobb.status !== 'feil') feilVarslet.delete(jobb.id)
      if (jobb.maal && jobb.status === 'ferdig' && jobb.resultat && !anvendt.has(jobb.id)) {
        anvendt.add(jobb.id)
        void anvend(jobb)
      }
    }
  })
}
