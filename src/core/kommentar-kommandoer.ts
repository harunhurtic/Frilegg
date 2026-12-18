// Kommandoer for kommentartråder: egen tråd per objekt, med
// løst/uløst status og svar via forelder_id.
import type { Kommando } from './commands'
import { naTidsstempel } from './commands'
import type { Kommentar } from '../domain/types'

export function byggOpprettKommentarKommando(
  prosjektId: string,
  objektType: string,
  objektId: string,
  tekst: string,
  forelderId: string | null,
): { kommando: Kommando; kommentarId: string } {
  const na = naTidsstempel()
  const kommentarId = crypto.randomUUID()
  return {
    kommentarId,
    kommando: {
      etikett: 'Legg til kommentar',
      prosjektId,
      gjor: () => [
        {
          sql: `INSERT INTO kommentar (id, opprettet, endret, opphav, slettet, objekt_type, objekt_id, tekst, lost, forelder_id)
                VALUES (?, ?, ?, 'menneske', 0, ?, ?, ?, 0, ?)`,
          parametre: [kommentarId, na, na, objektType, objektId, tekst, forelderId],
        },
      ],
      angre: () => [{ sql: 'DELETE FROM kommentar WHERE id = ?', parametre: [kommentarId] }],
    },
  }
}

export function byggSettKommentarLostKommando(prosjektId: string, kommentar: Kommentar, lost: boolean): Kommando {
  const na = naTidsstempel()
  return {
    etikett: lost ? 'Marker kommentar som løst' : 'Gjenåpne kommentar',
    prosjektId,
    gjor: () => [{ sql: 'UPDATE kommentar SET lost = ?, endret = ? WHERE id = ?', parametre: [lost ? 1 : 0, na, kommentar.id] }],
    angre: () => [{ sql: 'UPDATE kommentar SET lost = ?, endret = ? WHERE id = ?', parametre: [kommentar.lost ? 1 : 0, kommentar.endret, kommentar.id] }],
  }
}
