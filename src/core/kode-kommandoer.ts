// Kommandoer for kodeboken: opprette, oppdatere og
// (mykt) slette koder, alt angrebart.
import type { Kommando } from './commands'
import { naTidsstempel } from './commands'
import { hentAktivAnalyseId } from './analyse-kontekst'
import { settKodePosisjon } from './analyse-sql'
import type { Kode } from '../domain/types'

export interface KodeInput {
  navn: string
  definisjon: string
  inklusjonskriterier: string
  eksklusjonskriterier: string
  farge: string
  ikon: string | null
  eksempel: string
}

export function byggOpprettKodeKommando(prosjektId: string, input: KodeInput): { kommando: Kommando; kodeId: string } {
  const na = naTidsstempel()
  const kodeId = crypto.randomUUID()
  return {
    kodeId,
    kommando: {
      etikett: `Opprett kode «${input.navn}»`,
      prosjektId,
      gjor: () => [
        {
          sql: `INSERT INTO kode (id, opprettet, endret, opphav, slettet, prosjekt_id, tema_id, navn, definisjon, inklusjonskriterier, eksklusjonskriterier, farge, ikon, eksempel)
                VALUES (?, ?, ?, 'menneske', 0, ?, NULL, ?, ?, ?, ?, ?, ?, ?)`,
          parametre: [
            kodeId,
            na,
            na,
            prosjektId,
            input.navn,
            input.definisjon,
            input.inklusjonskriterier,
            input.eksklusjonskriterier,
            input.farge,
            input.ikon,
            input.eksempel,
          ],
        },
      ],
      angre: () => [{ sql: 'DELETE FROM kode WHERE id = ?', parametre: [kodeId] }],
    },
  }
}

export function byggOppdaterKodeKommando(prosjektId: string, kode: Kode, input: KodeInput): Kommando {
  const na = naTidsstempel()
  return {
    etikett: `Oppdater kode «${input.navn}»`,
    prosjektId,
    gjor: () => [
      {
        sql: `UPDATE kode SET navn = ?, definisjon = ?, inklusjonskriterier = ?, eksklusjonskriterier = ?, farge = ?, ikon = ?, eksempel = ?, endret = ? WHERE id = ?`,
        parametre: [
          input.navn,
          input.definisjon,
          input.inklusjonskriterier,
          input.eksklusjonskriterier,
          input.farge,
          input.ikon,
          input.eksempel,
          na,
          kode.id,
        ],
      },
    ],
    angre: () => [
      {
        sql: `UPDATE kode SET navn = ?, definisjon = ?, inklusjonskriterier = ?, eksklusjonskriterier = ?, farge = ?, ikon = ?, eksempel = ?, endret = ? WHERE id = ?`,
        parametre: [
          kode.navn,
          kode.definisjon,
          kode.inklusjonskriterier,
          kode.eksklusjonskriterier,
          kode.farge,
          kode.ikon,
          kode.eksempel,
          kode.endret,
          kode.id,
        ],
      },
    ],
  }
}

/** Flytter en ikke-plassert kode til en ny posisjon på lerretet. */
export function byggReposisjonerKodeKommando(prosjektId: string, kode: Kode, x: number, y: number): Kommando {
  const analyseId = hentAktivAnalyseId()
  return {
    etikett: 'Flytt kode på lerretet',
    prosjektId,
    gjor: () => [settKodePosisjon(analyseId, kode.id, x, y)],
    angre: () => [settKodePosisjon(analyseId, kode.id, kode.posisjonX, kode.posisjonY)],
  }
}

export function byggSlettKodeKommando(prosjektId: string, kode: Kode): Kommando {
  const na = naTidsstempel()
  return {
    etikett: `Slett kode «${kode.navn}»`,
    prosjektId,
    gjor: () => [{ sql: 'UPDATE kode SET slettet = 1, endret = ? WHERE id = ?', parametre: [na, kode.id] }],
    angre: () => [{ sql: 'UPDATE kode SET slettet = 0, endret = ? WHERE id = ?', parametre: [kode.endret, kode.id] }],
  }
}
