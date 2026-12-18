// Kommandoer for memoer: festet til et objekt eller et
// fritt punkt på lerretet.
import type { Kommando } from './commands'
import { naTidsstempel } from './commands'
import { hentAktivAnalyseId } from './analyse-kontekst'
import type { Memo } from '../domain/types'

export interface MemoInput {
  objektType: string
  objektId: string | null
  tekst: string
  forfatter: string
  posisjonX: number | null
  posisjonY: number | null
}

export function byggOpprettMemoKommando(prosjektId: string, input: MemoInput): { kommando: Kommando; memoId: string } {
  const na = naTidsstempel()
  const memoId = crypto.randomUUID()
  return {
    memoId,
    kommando: {
      etikett: 'Opprett memo',
      prosjektId,
      gjor: () => [
        {
          sql: `INSERT INTO memo (id, opprettet, endret, opphav, slettet, prosjekt_id, objekt_type, objekt_id, tekst, forfatter, posisjon_x, posisjon_y, analyse_id)
                VALUES (?, ?, ?, 'menneske', 0, ?, ?, ?, ?, ?, ?, ?, ?)`,
          parametre: [memoId, na, na, prosjektId, input.objektType, input.objektId, input.tekst, input.forfatter, input.posisjonX, input.posisjonY, hentAktivAnalyseId()],
        },
      ],
      angre: () => [{ sql: 'DELETE FROM memo WHERE id = ?', parametre: [memoId] }],
    },
  }
}

export function byggOppdaterMemoKommando(prosjektId: string, memo: Memo, nyTekst: string): Kommando {
  const na = naTidsstempel()
  return {
    etikett: 'Oppdater memo',
    prosjektId,
    gjor: () => [{ sql: 'UPDATE memo SET tekst = ?, endret = ? WHERE id = ?', parametre: [nyTekst, na, memo.id] }],
    angre: () => [{ sql: 'UPDATE memo SET tekst = ?, endret = ? WHERE id = ?', parametre: [memo.tekst, memo.endret, memo.id] }],
  }
}

export function byggFlyttMemoKommando(prosjektId: string, memo: Memo, x: number, y: number): Kommando {
  const na = naTidsstempel()
  return {
    etikett: 'Flytt memo på lerretet',
    prosjektId,
    gjor: () => [{ sql: 'UPDATE memo SET posisjon_x = ?, posisjon_y = ?, endret = ? WHERE id = ?', parametre: [x, y, na, memo.id] }],
    angre: () => [{ sql: 'UPDATE memo SET posisjon_x = ?, posisjon_y = ?, endret = ? WHERE id = ?', parametre: [memo.posisjonX, memo.posisjonY, memo.endret, memo.id] }],
  }
}

export function byggSlettMemoKommando(prosjektId: string, memo: Memo): Kommando {
  const na = naTidsstempel()
  return {
    etikett: 'Slett memo',
    prosjektId,
    gjor: () => [{ sql: 'UPDATE memo SET slettet = 1, endret = ? WHERE id = ?', parametre: [na, memo.id] }],
    angre: () => [{ sql: 'UPDATE memo SET slettet = 0, endret = ? WHERE id = ?', parametre: [memo.endret, memo.id] }],
  }
}

export function byggSettMemoFargeKommando(prosjektId: string, memoer: Memo[], farge: string): Kommando {
  const na = naTidsstempel()
  return {
    etikett: 'Endre notatfarge',
    prosjektId,
    gjor: () => memoer.map((m) => ({ sql: 'UPDATE memo SET farge = ?, endret = ? WHERE id = ?', parametre: [farge, na, m.id] })),
    angre: () => memoer.map((m) => ({ sql: 'UPDATE memo SET farge = ?, endret = ? WHERE id = ?', parametre: [m.farge, m.endret, m.id] })),
  }
}

/** Fester et fritt notat til et tema (dratt inn i temaet på lerretet): det vises da i «Notater» under temaets detaljer. */
export function byggFestMemoTilTemaKommando(prosjektId: string, memo: Memo, temaId: string): Kommando {
  const na = naTidsstempel()
  return {
    etikett: 'Legg notat i tema',
    prosjektId,
    gjor: () => [{ sql: 'UPDATE memo SET objekt_type = ?, objekt_id = ?, endret = ? WHERE id = ?', parametre: ['tema', temaId, na, memo.id] }],
    angre: () => [{ sql: 'UPDATE memo SET objekt_type = ?, objekt_id = ?, endret = ? WHERE id = ?', parametre: [memo.objektType, memo.objektId, memo.endret, memo.id] }],
  }
}
