// Kommandoer for prosjekter: opprette, gi nytt navn, duplisere,
// arkivere og (mykt) slette prosjekter. Hver funksjon returnerer en Kommando
// som kjøres via hentKommandoBehandler().utfor(...), slik at alt havner i
// samme angre/gjør om-historikk og endringslogg som resten av appen.
import type { Kommando } from './commands'
import { naTidsstempel } from './commands'
import type { Prosjekt } from '../domain/types'

function tomtProsjekt(id: string, navn: string): Prosjekt {
  const na = naTidsstempel()
  return {
    id,
    opprettet: na,
    endret: na,
    opphav: 'menneske',
    slettet: false,
    arkivert: false,
    navn,
    forskningssporsmal: '',
    metode: '',
    kiPolicy: 'av',
  }
}

export function opprettProsjekt(navn: string): { kommando: Kommando; prosjekt: Prosjekt } {
  const prosjekt = tomtProsjekt(crypto.randomUUID(), navn)
  const kommando: Kommando = {
    etikett: `Opprett prosjekt «${navn}»`,
    prosjektId: prosjekt.id,
    gjor: () => [
      {
        sql: `INSERT INTO prosjekt (id, opprettet, endret, opphav, slettet, arkivert, navn, forskningssporsmal, metode, ki_policy)
              VALUES (?, ?, ?, ?, 0, 0, ?, '', '', 'av')`,
        parametre: [prosjekt.id, prosjekt.opprettet, prosjekt.endret, prosjekt.opphav, navn],
      },
    ],
    angre: () => [{ sql: 'DELETE FROM prosjekt WHERE id = ?', parametre: [prosjekt.id] }],
  }
  return { kommando, prosjekt }
}

export function giProsjektNyttNavn(prosjektId: string, gammeltNavn: string, nyttNavn: string): Kommando {
  return {
    etikett: `Gi prosjekt nytt navn: «${gammeltNavn}» → «${nyttNavn}»`,
    prosjektId,
    gjor: () => [
      {
        sql: 'UPDATE prosjekt SET navn = ?, endret = ? WHERE id = ?',
        parametre: [nyttNavn, naTidsstempel(), prosjektId],
      },
    ],
    angre: () => [
      {
        sql: 'UPDATE prosjekt SET navn = ?, endret = ? WHERE id = ?',
        parametre: [gammeltNavn, naTidsstempel(), prosjektId],
      },
    ],
  }
}

export function settProsjektArkivert(prosjektId: string, navn: string, arkivert: boolean): Kommando {
  return {
    etikett: arkivert ? `Arkiver prosjekt «${navn}»` : `Gjenåpne prosjekt «${navn}»`,
    prosjektId,
    gjor: () => [
      {
        sql: 'UPDATE prosjekt SET arkivert = ?, endret = ? WHERE id = ?',
        parametre: [arkivert ? 1 : 0, naTidsstempel(), prosjektId],
      },
    ],
    angre: () => [
      {
        sql: 'UPDATE prosjekt SET arkivert = ?, endret = ? WHERE id = ?',
        parametre: [arkivert ? 0 : 1, naTidsstempel(), prosjektId],
      },
    ],
  }
}

export function slettProsjekt(prosjektId: string, navn: string): Kommando {
  return {
    etikett: `Slett prosjekt «${navn}»`,
    prosjektId,
    gjor: () => [
      { sql: 'UPDATE prosjekt SET slettet = 1, endret = ? WHERE id = ?', parametre: [naTidsstempel(), prosjektId] },
    ],
    angre: () => [
      { sql: 'UPDATE prosjekt SET slettet = 0, endret = ? WHERE id = ?', parametre: [naTidsstempel(), prosjektId] },
    ],
  }
}

/**
 * Dupliserer et prosjekt. Fundament-steget kopierer kun selve
 * prosjekt-raden (navn, forskningsspørsmål, metode, KI-policy) — innhold
 * (sesjoner, koder, temaer osv.) kopieres når de respektive modulene finnes,
 * slik at duplisering ikke gir et prosjekt som later som det har data det
 * ikke har.
 */
export function dupliserProsjekt(kilde: Prosjekt): { kommando: Kommando; prosjekt: Prosjekt } {
  const kopi = tomtProsjekt(crypto.randomUUID(), `${kilde.navn} (kopi)`)
  kopi.forskningssporsmal = kilde.forskningssporsmal
  kopi.metode = kilde.metode
  kopi.kiPolicy = kilde.kiPolicy
  const kommando: Kommando = {
    etikett: `Dupliser prosjekt «${kilde.navn}»`,
    prosjektId: kopi.id,
    gjor: () => [
      {
        sql: `INSERT INTO prosjekt (id, opprettet, endret, opphav, slettet, arkivert, navn, forskningssporsmal, metode, ki_policy)
              VALUES (?, ?, ?, ?, 0, 0, ?, ?, ?, ?)`,
        parametre: [
          kopi.id,
          kopi.opprettet,
          kopi.endret,
          kopi.opphav,
          kopi.navn,
          kopi.forskningssporsmal,
          kopi.metode,
          kopi.kiPolicy,
        ],
      },
    ],
    angre: () => [{ sql: 'DELETE FROM prosjekt WHERE id = ?', parametre: [kopi.id] }],
  }
  return { kommando, prosjekt: kopi }
}

/** Oppdaterer teksten om studien som brukes i rapporten: forskningsspørsmål og metode/dokumentasjon. */
export function byggOppdaterStudietekstKommando(prosjekt: Prosjekt, ny: { forskningssporsmal: string; metode: string }): Kommando {
  const na = naTidsstempel()
  return {
    etikett: 'Oppdater metode og dokumentasjon',
    prosjektId: prosjekt.id,
    gjor: () => [{ sql: 'UPDATE prosjekt SET forskningssporsmal = ?, metode = ?, endret = ? WHERE id = ?', parametre: [ny.forskningssporsmal, ny.metode, na, prosjekt.id] }],
    angre: () => [{ sql: 'UPDATE prosjekt SET forskningssporsmal = ?, metode = ?, endret = ? WHERE id = ?', parametre: [prosjekt.forskningssporsmal, prosjekt.metode, prosjekt.endret, prosjekt.id] }],
  }
}
