// Plassere deltakere i grupper (f.eks. «Brukere», «Ledere»). Gruppen lagres som attributten
// `gruppe` på deltakeren, slik at den følger deltakeren overalt: i datalisten, på sitatene og i rapporten.
import type { Kommando } from './commands'
import { naTidsstempel } from './commands'
import { taggNokkel, type Attributter } from '../domain/tagger'

export function byggSettGruppeKommando(prosjektId: string, deltakereNa: { id: string; attributter: Attributter }[], gruppe: string | null): Kommando {
  const na = naTidsstempel()
  // Attributtene slik de er nå (kopi), så angre går tilbake til dem selv om deltakerne endres i minnet etterpå.
  const deltakere = deltakereNa.map((d) => ({ id: d.id, attributter: { ...d.attributter } }))
  const medGruppe = (a: Attributter): Attributter => {
    const ny = { ...a }
    if (gruppe) ny.gruppe = gruppe
    else delete ny.gruppe
    return ny
  }
  return {
    etikett: gruppe ? `Sett gruppe: ${gruppe}` : 'Fjern gruppe',
    prosjektId,
    gjor: () => deltakere.map((d) => ({ sql: 'UPDATE deltaker SET attributter = ?, endret = ? WHERE id = ?', parametre: [JSON.stringify(medGruppe(d.attributter)), na, d.id] })),
    angre: () => deltakere.map((d) => ({ sql: 'UPDATE deltaker SET attributter = ?, endret = ? WHERE id = ?', parametre: [JSON.stringify(d.attributter), na, d.id] })),
  }
}

/** Gir en deltaker nytt navn (deltakerkoden). Navnet følger deltakeren overalt: i datalisten, på sitatene og i rapporten. */
export function byggGiDeltakerNyttNavnKommando(prosjektId: string, deltakerId: string, gammel: string, ny: string): Kommando {
  const na = naTidsstempel()
  return {
    etikett: `Endre navn på deltaker: ${gammel} → ${ny}`,
    prosjektId,
    gjor: () => [{ sql: 'UPDATE deltaker SET kode = ?, endret = ? WHERE id = ?', parametre: [ny, na, deltakerId] }],
    angre: () => [{ sql: 'UPDATE deltaker SET kode = ?, endret = ? WHERE id = ?', parametre: [gammel, na, deltakerId] }],
  }
}

/** Setter, endrer eller fjerner en tagg (navn og eventuelt verdi) på deltakerne. `verdi` null fjerner taggen. */
export function byggSettTaggKommando(prosjektId: string, deltakereNa: { id: string; attributter: Attributter }[], navn: string, verdi: string | null): Kommando {
  const na = naTidsstempel()
  const deltakere = deltakereNa.map((d) => ({ id: d.id, attributter: { ...d.attributter } }))
  const med = (a: Attributter): Attributter => {
    const ny = { ...a }
    if (verdi === null) delete ny[taggNokkel(navn)]
    else ny[taggNokkel(navn)] = verdi
    return ny
  }
  return {
    etikett: verdi === null ? `Fjern tagg: ${navn}` : `Sett tagg: ${verdi ? `${navn}: ${verdi}` : navn}`,
    prosjektId,
    gjor: () => deltakere.map((d) => ({ sql: 'UPDATE deltaker SET attributter = ?, endret = ? WHERE id = ?', parametre: [JSON.stringify(med(d.attributter)), na, d.id] })),
    angre: () => deltakere.map((d) => ({ sql: 'UPDATE deltaker SET attributter = ?, endret = ? WHERE id = ?', parametre: [JSON.stringify(d.attributter), na, d.id] })),
  }
}
