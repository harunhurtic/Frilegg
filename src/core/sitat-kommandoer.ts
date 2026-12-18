// Kommandoer for sitater: løfte et segment til sitat, rensket versjon,
// stjernemerking og temakobling.
import type { Kommando } from './commands'
import { naTidsstempel } from './commands'
import type { Sitat } from '../domain/types'

export function byggLoftSegmentTilSitatKommando(
  prosjektId: string,
  segmentId: string,
  deltakerId: string,
  originalTekst: string,
): { kommando: Kommando; sitatId: string } {
  const na = naTidsstempel()
  const sitatId = crypto.randomUUID()
  return {
    sitatId,
    kommando: {
      etikett: 'Løft segment til sitat',
      prosjektId,
      gjor: () => [
        {
          sql: `INSERT INTO sitat (id, opprettet, endret, opphav, slettet, segment_id, tekst, renske_tekst, deltaker_id, stjernemerket)
                VALUES (?, ?, ?, 'menneske', 0, ?, ?, ?, ?, 0)`,
          parametre: [sitatId, na, na, segmentId, originalTekst, originalTekst, deltakerId],
        },
      ],
      angre: () => [{ sql: 'DELETE FROM sitat WHERE id = ?', parametre: [sitatId] }],
    },
  }
}

export function byggOppdaterRensketSitatKommando(prosjektId: string, sitat: Sitat, nyRenskeTekst: string): Kommando {
  const na = naTidsstempel()
  return {
    etikett: 'Oppdater rensket sitat',
    prosjektId,
    gjor: () => [{ sql: 'UPDATE sitat SET renske_tekst = ?, endret = ? WHERE id = ?', parametre: [nyRenskeTekst, na, sitat.id] }],
    angre: () => [{ sql: 'UPDATE sitat SET renske_tekst = ?, endret = ? WHERE id = ?', parametre: [sitat.renskeTekst, sitat.endret, sitat.id] }],
  }
}

export function byggSettStjernemerkeKommando(prosjektId: string, sitat: Sitat, merket: boolean): Kommando {
  const na = naTidsstempel()
  return {
    etikett: merket ? 'Stjernemerk sitat' : 'Fjern stjernemerke',
    prosjektId,
    gjor: () => [{ sql: 'UPDATE sitat SET stjernemerket = ?, endret = ? WHERE id = ?', parametre: [merket ? 1 : 0, na, sitat.id] }],
    angre: () => [{ sql: 'UPDATE sitat SET stjernemerket = ?, endret = ? WHERE id = ?', parametre: [sitat.stjernemerket ? 1 : 0, sitat.endret, sitat.id] }],
  }
}

export function byggKnyttSitatTilTemaKommando(prosjektId: string, sitatId: string, temaId: string): Kommando {
  return {
    etikett: 'Knytt sitat til tema',
    prosjektId,
    gjor: () => [{ sql: 'INSERT OR IGNORE INTO sitat_tema (sitat_id, tema_id) VALUES (?, ?)', parametre: [sitatId, temaId] }],
    angre: () => [{ sql: 'DELETE FROM sitat_tema WHERE sitat_id = ? AND tema_id = ?', parametre: [sitatId, temaId] }],
  }
}

export function byggFjernSitatFraTemaKommando(prosjektId: string, sitatId: string, temaId: string): Kommando {
  return {
    etikett: 'Fjern sitat fra tema',
    prosjektId,
    gjor: () => [{ sql: 'DELETE FROM sitat_tema WHERE sitat_id = ? AND tema_id = ?', parametre: [sitatId, temaId] }],
    angre: () => [{ sql: 'INSERT OR IGNORE INTO sitat_tema (sitat_id, tema_id) VALUES (?, ?)', parametre: [sitatId, temaId] }],
  }
}

/**
 * Fremhever et kodet sitat (segment) i ett steg: lager sitatet i biblioteket om det ikke finnes,
 * stjernemerker det, og knytter det til temaene kodene hører til. Kan angres som ett steg.
 */
export function byggFremhevSegmentKommando(input: {
  prosjektId: string
  segmentId: string
  deltakerId: string
  tekst: string
  /** Sitatet i biblioteket hvis det finnes fra før. */
  eksisterende?: Sitat
  /** Temaer sitatet skal knyttes til og som ikke er knyttet fra før. */
  nyeTemaIder: string[]
}): Kommando {
  const na = naTidsstempel()
  const sitatId = input.eksisterende?.id ?? crypto.randomUUID()
  return {
    etikett: 'Fremhev sitat',
    prosjektId: input.prosjektId,
    gjor: () => [
      input.eksisterende
        ? { sql: 'UPDATE sitat SET stjernemerket = 1, endret = ? WHERE id = ?', parametre: [na, sitatId] }
        : {
            sql: `INSERT INTO sitat (id, opprettet, endret, opphav, slettet, segment_id, tekst, renske_tekst, deltaker_id, stjernemerket)
                  VALUES (?, ?, ?, 'menneske', 0, ?, ?, ?, ?, 1)`,
            parametre: [sitatId, na, na, input.segmentId, input.tekst, input.tekst, input.deltakerId],
          },
      ...input.nyeTemaIder.map((temaId) => ({ sql: 'INSERT OR IGNORE INTO sitat_tema (sitat_id, tema_id) VALUES (?, ?)', parametre: [sitatId, temaId] })),
    ],
    angre: () => [
      ...input.nyeTemaIder.map((temaId) => ({ sql: 'DELETE FROM sitat_tema WHERE sitat_id = ? AND tema_id = ?', parametre: [sitatId, temaId] })),
      input.eksisterende
        ? { sql: 'UPDATE sitat SET stjernemerket = ?, endret = ? WHERE id = ?', parametre: [input.eksisterende.stjernemerket ? 1 : 0, input.eksisterende.endret, sitatId] }
        : { sql: 'DELETE FROM sitat WHERE id = ?', parametre: [sitatId] },
    ],
  }
}
