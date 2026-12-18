// Kommando for å kode et tekstutvalg i en ytring: oppretter ett
// segment og kobler det til ett eller flere koder i samme angrebare handling.
// Segmentet er avgrenset til én ytring i denne versjonen;
// start/slutt-sekund settes derfor lik ytringens.
import type { Kommando } from './commands'
import { naTidsstempel } from './commands'
import type { Ytring } from '../domain/types'

export function byggOpprettSegmentMedKoderKommando(
  prosjektId: string,
  ytring: Ytring,
  tekstutdrag: string,
  kodeIder: string[],
): Kommando {
  const na = naTidsstempel()
  const segmentId = crypto.randomUUID()
  return {
    etikett: `Kod utvalg (${kodeIder.length} kode(r))`,
    prosjektId,
    gjor: () => [
      {
        sql: `INSERT INTO segment (id, opprettet, endret, opphav, slettet, transkripsjon_id, ytring_id_start, ytring_id_slutt, tekstutdrag, start_sekund, slutt_sekund)
              VALUES (?, ?, ?, 'menneske', 0, ?, ?, ?, ?, ?, ?)`,
        parametre: [segmentId, na, na, ytring.transkripsjonId, ytring.id, ytring.id, tekstutdrag, ytring.startSekund, ytring.sluttSekund],
      },
      ...kodeIder.map((kodeId) => ({
        sql: 'INSERT INTO segment_kode (segment_id, kode_id) VALUES (?, ?)',
        parametre: [segmentId, kodeId],
      })),
    ],
    angre: () => [
      { sql: 'DELETE FROM segment_kode WHERE segment_id = ?', parametre: [segmentId] },
      { sql: 'DELETE FROM segment WHERE id = ?', parametre: [segmentId] },
    ],
  }
}

export function byggFjernSegmentKommando(prosjektId: string, segmentId: string): Kommando {
  const na = naTidsstempel()
  return {
    etikett: 'Fjern koding',
    prosjektId,
    gjor: () => [{ sql: 'UPDATE segment SET slettet = 1, endret = ? WHERE id = ?', parametre: [na, segmentId] }],
    angre: () => [{ sql: 'UPDATE segment SET slettet = 0, endret = ? WHERE id = ?', parametre: [na, segmentId] }],
  }
}
