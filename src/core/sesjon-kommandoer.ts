// Kommando som oppretter en sesjon
// med deltaker (finn eller opprett), medie og transkripsjon/ytringer i én
// kommando, slik at hele importen kan angres som én operasjon.
import type { Setning } from '../data/db-client'
import { finnDeltakerVedKode } from '../data/deltaker-repo'
import type { Kommando } from './commands'
import { naTidsstempel } from './commands'
import type { LagretMedie } from '../import/medielagring'
import type { TolketTranskripsjon } from '../import/typer'

export interface ImporterSesjonInput {
  prosjektId: string
  deltakerKode: string
  dato: string
  moderator: string
  guide: string
  medie: LagretMedie | null
  transkripsjon: TolketTranskripsjon
  /** Hvor teksten kommer fra (standard: opplastet fil). */
  kilde?: 'opplastet' | 'skrevet' | 'maskin' | 'tekstfil'
}

export async function byggImporterSesjonKommando(
  input: ImporterSesjonInput,
): Promise<{ kommando: Kommando; sesjonId: string }> {
  const na = naTidsstempel()
  const sesjonId = crypto.randomUUID()
  const transkripsjonId = crypto.randomUUID()
  const medieId = crypto.randomUUID()

  const eksisterendeDeltaker = await finnDeltakerVedKode(input.prosjektId, input.deltakerKode)
  const deltakerId = eksisterendeDeltaker?.id ?? crypto.randomUUID()

  const gjor: Setning[] = []
  // Angre bygges i omvendt rekkefølge av gjør (barn før foreldre), slik at
  // sletting alltid respekterer fremmednøkkelrekkefølgen.
  const slettYtringer: Setning[] = []
  let slettTranskripsjon: Setning | null = null
  let slettMedie: Setning | null = null
  let slettDeltaker: Setning | null = null

  if (!eksisterendeDeltaker) {
    gjor.push({
      sql: `INSERT INTO deltaker (id, opprettet, endret, opphav, slettet, prosjekt_id, kode, attributter, samtykkestatus, sletteplan_dato)
            VALUES (?, ?, ?, 'menneske', 0, ?, ?, '{}', 'ikke_innhentet', NULL)`,
      parametre: [deltakerId, na, na, input.prosjektId, input.deltakerKode],
    })
    slettDeltaker = { sql: 'DELETE FROM deltaker WHERE id = ?', parametre: [deltakerId] }
  }

  gjor.push({
    sql: `INSERT INTO sesjon (id, opprettet, endret, opphav, slettet, prosjekt_id, dato, moderator, guide, status)
          VALUES (?, ?, ?, 'menneske', 0, ?, ?, ?, ?, 'ra')`,
    parametre: [sesjonId, na, na, input.prosjektId, input.dato, input.moderator, input.guide],
  })
  gjor.push({
    sql: 'INSERT INTO sesjon_deltaker (sesjon_id, deltaker_id) VALUES (?, ?)',
    parametre: [sesjonId, deltakerId],
  })

  if (input.medie) {
    gjor.push({
      sql: `INSERT INTO medie (id, opprettet, endret, opphav, slettet, sesjon_id, filsti, varighet_sekunder, hash, type)
            VALUES (?, ?, ?, 'menneske', 0, ?, ?, ?, ?, ?)`,
      parametre: [medieId, na, na, sesjonId, input.medie.filsti, input.medie.varighetSekunder, input.medie.hash, input.medie.type],
    })
    slettMedie = { sql: 'DELETE FROM medie WHERE id = ?', parametre: [medieId] }
  }

  gjor.push({
    sql: `INSERT INTO transkripsjon (id, opprettet, endret, opphav, slettet, sesjon_id, medie_id, versjon, kilde)
          VALUES (?, ?, ?, 'menneske', 0, ?, ?, 1, ?)`,
    parametre: [transkripsjonId, na, na, sesjonId, input.medie ? medieId : '', input.kilde ?? 'opplastet'],
  })
  slettTranskripsjon = { sql: 'DELETE FROM transkripsjon WHERE id = ?', parametre: [transkripsjonId] }

  for (const ytring of input.transkripsjon.ytringer) {
    const ytringId = crypto.randomUUID()
    gjor.push({
      sql: `INSERT INTO ytring (id, opprettet, endret, opphav, slettet, transkripsjon_id, taler, start_sekund, slutt_sekund, tekst, ord_tidskoder, tid_satt)
            VALUES (?, ?, ?, 'menneske', 0, ?, ?, ?, ?, ?, ?, ?)`,
      parametre: [
        ytringId,
        na,
        na,
        transkripsjonId,
        ytring.taler ?? 'Ukjent',
        ytring.start,
        ytring.slutt,
        ytring.tekst,
        ytring.ord ? JSON.stringify(ytring.ord) : null,
        input.transkripsjon.harTidskoder ? 1 : 0,
      ],
    })
    slettYtringer.push({ sql: 'DELETE FROM ytring WHERE id = ?', parametre: [ytringId] })
  }

  const angre: Setning[] = [
    ...slettYtringer,
    ...(slettTranskripsjon ? [slettTranskripsjon] : []),
    ...(slettMedie ? [slettMedie] : []),
    { sql: 'DELETE FROM sesjon_deltaker WHERE sesjon_id = ?', parametre: [sesjonId] },
    { sql: 'DELETE FROM sesjon WHERE id = ?', parametre: [sesjonId] },
    ...(slettDeltaker ? [slettDeltaker] : []),
  ]

  const kommando: Kommando = {
    etikett: `Importer sesjon (${input.deltakerKode})`,
    prosjektId: input.prosjektId,
    gjor: () => gjor,
    angre: () => angre,
  }
  return { kommando, sesjonId }
}

/** Legger en ferdig transkripsjon til et intervju som ennå ikke har tekst (f.eks. en video som ble lastet opp uten). Kan angres. */
export function byggLeggTilTranskripsjonKommando(prosjektId: string, transkripsjonId: string, transkripsjon: TolketTranskripsjon): Kommando {
  const na = naTidsstempel()
  const ytringer = transkripsjon.ytringer.map((y) => ({ id: crypto.randomUUID(), y }))
  return {
    etikett: `Legg til transkripsjon (${ytringer.length} utsagn)`,
    prosjektId,
    gjor: () => [
      { sql: "UPDATE transkripsjon SET kilde = 'opplastet' WHERE id = ?", parametre: [transkripsjonId] },
      ...ytringer.map(({ id, y }) => ({
        sql: `INSERT INTO ytring (id, opprettet, endret, opphav, slettet, transkripsjon_id, taler, start_sekund, slutt_sekund, tekst, ord_tidskoder, tid_satt)
              VALUES (?, ?, ?, 'menneske', 0, ?, ?, ?, ?, ?, ?, ?)`,
        parametre: [id, na, na, transkripsjonId, y.taler ?? 'Ukjent', y.start, y.slutt, y.tekst, y.ord ? JSON.stringify(y.ord) : null, transkripsjon.harTidskoder ? 1 : 0],
      })),
    ],
    angre: () => ytringer.map(({ id }) => ({ sql: 'DELETE FROM ytring WHERE id = ?', parametre: [id] })),
  }
}

/**
 * Erstatter teksten i et intervju med en ny transkripsjon (f.eks. etter at
 * opptaket er transkribert på nytt). Den gamle teksten med tilhørende kodede
 * utdrag og sitater skjules, og alt kan angres.
 */
export function byggErstattTranskripsjonKommando(prosjektId: string, transkripsjonId: string, transkripsjon: TolketTranskripsjon, gammelKilde: string = 'opplastet'): Kommando {
  const na = naTidsstempel()
  const nye = transkripsjon.ytringer.map((y) => ({ id: crypto.randomUUID(), y }))
  const segmenter = '(SELECT id FROM segment WHERE transkripsjon_id = ?)'
  return {
    etikett: `Transkriber på nytt (${nye.length} utsagn)`,
    prosjektId,
    gjor: () => [
      { sql: "UPDATE transkripsjon SET kilde = 'maskin' WHERE id = ?", parametre: [transkripsjonId] },
      { sql: `UPDATE sitat SET slettet = 1, endret = ? WHERE slettet = 0 AND segment_id IN ${segmenter}`, parametre: [na, transkripsjonId] },
      { sql: 'UPDATE segment SET slettet = 1, endret = ? WHERE slettet = 0 AND transkripsjon_id = ?', parametre: [na, transkripsjonId] },
      { sql: 'UPDATE ytring SET slettet = 1, endret = ? WHERE slettet = 0 AND transkripsjon_id = ?', parametre: [na, transkripsjonId] },
      ...nye.map(({ id, y }) => ({
        sql: `INSERT INTO ytring (id, opprettet, endret, opphav, slettet, transkripsjon_id, taler, start_sekund, slutt_sekund, tekst, ord_tidskoder, tid_satt)
              VALUES (?, ?, ?, 'menneske', 0, ?, ?, ?, ?, ?, ?, ?)`,
        parametre: [id, na, na, transkripsjonId, y.taler ?? 'Ukjent', y.start, y.slutt, y.tekst, y.ord ? JSON.stringify(y.ord) : null, transkripsjon.harTidskoder ? 1 : 0],
      })),
    ],
    angre: () => [
      { sql: 'UPDATE transkripsjon SET kilde = ? WHERE id = ?', parametre: [gammelKilde, transkripsjonId] },
      ...nye.map(({ id }) => ({ sql: 'DELETE FROM ytring WHERE id = ?', parametre: [id] })),
      { sql: 'UPDATE ytring SET slettet = 0 WHERE slettet = 1 AND endret = ? AND transkripsjon_id = ?', parametre: [na, transkripsjonId] },
      { sql: 'UPDATE segment SET slettet = 0 WHERE slettet = 1 AND endret = ? AND transkripsjon_id = ?', parametre: [na, transkripsjonId] },
      { sql: `UPDATE sitat SET slettet = 0 WHERE slettet = 1 AND endret = ? AND segment_id IN ${segmenter}`, parametre: [na, transkripsjonId] },
    ],
  }
}

/**
 * Sletter et intervju (mykt, kan angres): selve intervjuet, utsagnene,
 * kodede utdrag og sitater som hører til det skjules. Videofilen blir liggende
 * i lagringen til prosjektet slettes, slik at «Angre» gjenoppretter alt.
 * Angre finner igjen nøyaktig de radene denne kommandoen skjulte via
 * tidsstempelet den satte på dem.
 */
export function byggSlettSesjonKommando(prosjektId: string, sesjonId: string, deltakerKode: string): Kommando {
  const na = naTidsstempel()
  const iTranskripsjoner = '(SELECT id FROM transkripsjon WHERE sesjon_id = ?)'
  const iSegmenter = `(SELECT id FROM segment WHERE transkripsjon_id IN ${iTranskripsjoner})`
  return {
    etikett: `Slett data (${deltakerKode})`,
    prosjektId,
    gjor: () => [
      { sql: `UPDATE sitat SET slettet = 1, endret = ? WHERE slettet = 0 AND segment_id IN ${iSegmenter}`, parametre: [na, sesjonId] },
      { sql: `UPDATE segment SET slettet = 1, endret = ? WHERE slettet = 0 AND transkripsjon_id IN ${iTranskripsjoner}`, parametre: [na, sesjonId] },
      { sql: `UPDATE ytring SET slettet = 1, endret = ? WHERE slettet = 0 AND transkripsjon_id IN ${iTranskripsjoner}`, parametre: [na, sesjonId] },
      { sql: 'UPDATE sesjon SET slettet = 1, endret = ? WHERE id = ?', parametre: [na, sesjonId] },
    ],
    angre: () => [
      { sql: 'UPDATE sesjon SET slettet = 0 WHERE id = ? AND endret = ?', parametre: [sesjonId, na] },
      { sql: `UPDATE ytring SET slettet = 0 WHERE slettet = 1 AND endret = ? AND transkripsjon_id IN ${iTranskripsjoner}`, parametre: [na, sesjonId] },
      { sql: `UPDATE segment SET slettet = 0 WHERE slettet = 1 AND endret = ? AND transkripsjon_id IN ${iTranskripsjoner}`, parametre: [na, sesjonId] },
      { sql: `UPDATE sitat SET slettet = 0 WHERE slettet = 1 AND endret = ? AND segment_id IN ${iSegmenter}`, parametre: [na, sesjonId] },
    ],
  }
}
