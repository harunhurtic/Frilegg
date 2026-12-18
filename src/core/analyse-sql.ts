// SQL for hvor en kode ligger i en analyse (tema og posisjon). Selve koden og
// transkripsjonen røres aldri: å flytte, slå sammen eller slette temaer endrer
// bare analysen.
import type { Setning } from '../data/db-client'

export function settKodeTema(analyseId: string, kodeId: string, temaId: string | null): Setning {
  return {
    sql: `INSERT INTO analyse_kode (analyse_id, kode_id, tema_id) VALUES (?, ?, ?)
          ON CONFLICT(analyse_id, kode_id) DO UPDATE SET tema_id = excluded.tema_id`,
    parametre: [analyseId, kodeId, temaId],
  }
}

export function settKodePosisjon(analyseId: string, kodeId: string, x: number | null, y: number | null): Setning {
  return {
    sql: `INSERT INTO analyse_kode (analyse_id, kode_id, posisjon_x, posisjon_y) VALUES (?, ?, ?, ?)
          ON CONFLICT(analyse_id, kode_id) DO UPDATE SET posisjon_x = excluded.posisjon_x, posisjon_y = excluded.posisjon_y`,
    parametre: [analyseId, kodeId, x, y],
  }
}

export function settKodeTemaOgPosisjon(analyseId: string, kodeId: string, temaId: string | null, x: number | null, y: number | null): Setning {
  return {
    sql: `INSERT INTO analyse_kode (analyse_id, kode_id, tema_id, posisjon_x, posisjon_y) VALUES (?, ?, ?, ?, ?)
          ON CONFLICT(analyse_id, kode_id) DO UPDATE SET tema_id = excluded.tema_id, posisjon_x = excluded.posisjon_x, posisjon_y = excluded.posisjon_y`,
    parametre: [analyseId, kodeId, temaId, x, y],
  }
}
