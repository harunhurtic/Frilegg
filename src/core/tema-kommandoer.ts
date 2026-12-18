// Kommandoer for initielle temaer. Posisjon på lerretet
// settes til (0, 0) her og justeres der.
import type { Kommando } from './commands'
import { naTidsstempel } from './commands'
import { hentAktivAnalyseId } from './analyse-kontekst'
import { settKodeTema } from './analyse-sql'
import type { Kode, TemaStatus } from '../domain/types'

export function byggOpprettTemaFraKoderKommando(
  prosjektId: string,
  navn: string,
  koder: Kode[],
): { kommando: Kommando; temaId: string } {
  const na = naTidsstempel()
  const analyseId = hentAktivAnalyseId()
  const temaId = crypto.randomUUID()
  return {
    temaId,
    kommando: {
      etikett: `Opprett tema «${navn}»`,
      prosjektId,
      gjor: () => [
        {
          sql: `INSERT INTO tema (id, opprettet, endret, opphav, slettet, prosjekt_id, overordnet_tema_id, navn, beskrivelse, status, posisjon_x, posisjon_y, analyse_id)
                VALUES (?, ?, ?, 'menneske', 0, ?, NULL, ?, '', 'initielt', 0, 0, ?)`,
          parametre: [temaId, na, na, prosjektId, navn, analyseId],
        },
        ...koder.map((kode) => (settKodeTema(analyseId, kode.id, temaId))),
      ],
      angre: () => [
        ...koder.map((kode) => (settKodeTema(analyseId, kode.id, kode.temaId))),
        { sql: 'DELETE FROM tema WHERE id = ?', parametre: [temaId] },
      ],
    },
  }
}

export function byggSettTemaStatusKommando(
  prosjektId: string,
  temaId: string,
  gammelStatus: TemaStatus,
  nyStatus: TemaStatus,
): Kommando {
  const na = naTidsstempel()
  return {
    etikett: `Sett temastatus: ${nyStatus}`,
    prosjektId,
    gjor: () => [{ sql: 'UPDATE tema SET status = ?, endret = ? WHERE id = ?', parametre: [nyStatus, na, temaId] }],
    angre: () => [{ sql: 'UPDATE tema SET status = ?, endret = ? WHERE id = ?', parametre: [gammelStatus, na, temaId] }],
  }
}
