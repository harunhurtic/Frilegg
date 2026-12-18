// Kommandoer for det visuelle tematiske kartet: flytte
// koder inn i temaer og temaer inn i temaer, reposisjonere på
// lerretet, slå sammen og splitte temaer. Syklussjekk ved
// nesting gjøres av kalleren via `erSyklisk` i kart-modell.ts, før kommandoen
// bygges — selve kommandoen utfører bare SQL-en.
import type { Kommando } from './commands'
import { naTidsstempel } from './commands'
import { hentAktivAnalyseId } from './analyse-kontekst'
import { settKodeTema } from './analyse-sql'
import type { Kode, Tema } from '../domain/types'

export function byggFlyttKodeTilTemaKommando(prosjektId: string, kode: Kode, nyTemaId: string | null): Kommando {
  const analyseId = hentAktivAnalyseId()
  return {
    etikett: nyTemaId ? `Flytt kode «${kode.navn}» til tema` : `Fjern kode «${kode.navn}» fra tema`,
    prosjektId,
    gjor: () => [settKodeTema(analyseId, kode.id, nyTemaId)],
    angre: () => [settKodeTema(analyseId, kode.id, kode.temaId)],
  }
}

export function byggFlyttTemaKommando(prosjektId: string, tema: Tema, nyOverordnetTemaId: string | null): Kommando {
  const na = naTidsstempel()
  return {
    etikett: `Flytt tema «${tema.navn}»`,
    prosjektId,
    gjor: () => [{ sql: 'UPDATE tema SET overordnet_tema_id = ?, endret = ? WHERE id = ?', parametre: [nyOverordnetTemaId, na, tema.id] }],
    angre: () => [{ sql: 'UPDATE tema SET overordnet_tema_id = ?, endret = ? WHERE id = ?', parametre: [tema.overordnetTemaId, tema.endret, tema.id] }],
  }
}

export function byggReposisjonerTemaKommando(prosjektId: string, tema: Tema, x: number, y: number): Kommando {
  const na = naTidsstempel()
  return {
    etikett: 'Flytt tema på lerretet',
    prosjektId,
    gjor: () => [{ sql: 'UPDATE tema SET posisjon_x = ?, posisjon_y = ?, endret = ? WHERE id = ?', parametre: [x, y, na, tema.id] }],
    angre: () => [{ sql: 'UPDATE tema SET posisjon_x = ?, posisjon_y = ?, endret = ? WHERE id = ?', parametre: [tema.posisjonX, tema.posisjonY, tema.endret, tema.id] }],
  }
}

export function byggOppdaterTemaKommando(prosjektId: string, tema: Tema, navn: string, beskrivelse: string): Kommando {
  const na = naTidsstempel()
  return {
    etikett: `Oppdater tema «${tema.navn}»`,
    prosjektId,
    gjor: () => [{ sql: 'UPDATE tema SET navn = ?, beskrivelse = ?, endret = ? WHERE id = ?', parametre: [navn, beskrivelse, na, tema.id] }],
    angre: () => [{ sql: 'UPDATE tema SET navn = ?, beskrivelse = ?, endret = ? WHERE id = ?', parametre: [tema.navn, tema.beskrivelse, tema.endret, tema.id] }],
  }
}

export function byggSettTemaUtseendeKommando(prosjektId: string, tema: Tema, farge: string, ikon: string | null): Kommando {
  const na = naTidsstempel()
  return {
    etikett: `Endre utseende på tema «${tema.navn}»`,
    prosjektId,
    gjor: () => [{ sql: 'UPDATE tema SET farge = ?, ikon = ?, endret = ? WHERE id = ?', parametre: [farge, ikon, na, tema.id] }],
    angre: () => [{ sql: 'UPDATE tema SET farge = ?, ikon = ?, endret = ? WHERE id = ?', parametre: [tema.farge, tema.ikon, tema.endret, tema.id] }],
  }
}

export interface SlaSammenKilde {
  tema: Tema
  koder: Kode[]
  undertemaer: Tema[]
  sitatIder: string[]
}

/** Slå sammen to eller flere temaer til ett nytt, med valgt navn/beskrivelse. */
export function byggSlaSammenTemaerKommando(
  prosjektId: string,
  kilder: SlaSammenKilde[],
  navn: string,
  beskrivelse: string,
): { kommando: Kommando; temaId: string } {
  const na = naTidsstempel()
  const analyseId = hentAktivAnalyseId()
  const temaId = crypto.randomUUID()
  return {
    temaId,
    kommando: {
      etikett: `Slå sammen ${kilder.length} temaer til «${navn}»`,
      prosjektId,
      gjor: () => [
        {
          sql: `INSERT INTO tema (id, opprettet, endret, opphav, slettet, prosjekt_id, overordnet_tema_id, navn, beskrivelse, status, posisjon_x, posisjon_y, analyse_id)
                VALUES (?, ?, ?, 'menneske', 0, ?, NULL, ?, ?, 'under_revisjon', 0, 0, ?)`,
          parametre: [temaId, na, na, prosjektId, navn, beskrivelse, analyseId],
        },
        ...kilder.flatMap((k) =>
          k.koder.map((kode) => (settKodeTema(analyseId, kode.id, temaId))),
        ),
        ...kilder.flatMap((k) =>
          k.undertemaer.map((ut) => ({
            sql: 'UPDATE tema SET overordnet_tema_id = ?, endret = ? WHERE id = ?',
            parametre: [temaId, na, ut.id],
          })),
        ),
        ...kilder.flatMap((k) =>
          k.sitatIder.map((sid) => ({ sql: 'INSERT OR IGNORE INTO sitat_tema (sitat_id, tema_id) VALUES (?, ?)', parametre: [sid, temaId] })),
        ),
        ...kilder.map((k) => ({ sql: 'UPDATE tema SET slettet = 1, endret = ? WHERE id = ?', parametre: [na, k.tema.id] })),
      ],
      angre: () => [
        ...kilder.map((k) => ({ sql: 'UPDATE tema SET slettet = 0, endret = ? WHERE id = ?', parametre: [k.tema.endret, k.tema.id] })),
        ...kilder.flatMap((k) =>
          k.sitatIder.map((sid) => ({ sql: 'DELETE FROM sitat_tema WHERE sitat_id = ? AND tema_id = ?', parametre: [sid, temaId] })),
        ),
        ...kilder.flatMap((k) =>
          k.undertemaer.map((ut) => ({
            sql: 'UPDATE tema SET overordnet_tema_id = ?, endret = ? WHERE id = ?',
            parametre: [ut.overordnetTemaId, ut.endret, ut.id],
          })),
        ),
        ...kilder.flatMap((k) =>
          k.koder.map((kode) => (settKodeTema(analyseId, kode.id, kode.temaId))),
        ),
        { sql: 'DELETE FROM tema WHERE id = ?', parametre: [temaId] },
      ],
    },
  }
}

/** Splitte et tema ved å skille ut valgte koder/undertemaer som et nytt tema. */
export function byggSkillUtTemaKommando(
  prosjektId: string,
  kildeTema: Tema,
  navn: string,
  beskrivelse: string,
  koderAFlytte: Kode[],
  undertemaerAFlytte: Tema[],
): { kommando: Kommando; temaId: string } {
  const na = naTidsstempel()
  const analyseId = hentAktivAnalyseId()
  const temaId = crypto.randomUUID()
  return {
    temaId,
    kommando: {
      etikett: `Skill ut nytt tema «${navn}» fra «${kildeTema.navn}»`,
      prosjektId,
      gjor: () => [
        {
          sql: `INSERT INTO tema (id, opprettet, endret, opphav, slettet, prosjekt_id, overordnet_tema_id, navn, beskrivelse, status, posisjon_x, posisjon_y, analyse_id)
                VALUES (?, ?, ?, 'menneske', 0, ?, ?, ?, ?, 'under_revisjon', 0, 0, ?)`,
          parametre: [temaId, na, na, prosjektId, kildeTema.overordnetTemaId, navn, beskrivelse, analyseId],
        },
        ...koderAFlytte.map((k) => (settKodeTema(analyseId, k.id, temaId))),
        ...undertemaerAFlytte.map((ut) => ({
          sql: 'UPDATE tema SET overordnet_tema_id = ?, endret = ? WHERE id = ?',
          parametre: [temaId, na, ut.id],
        })),
      ],
      angre: () => [
        ...undertemaerAFlytte.map((ut) => ({
          sql: 'UPDATE tema SET overordnet_tema_id = ?, endret = ? WHERE id = ?',
          parametre: [ut.overordnetTemaId, ut.endret, ut.id],
        })),
        ...koderAFlytte.map((k) => (settKodeTema(analyseId, k.id, k.temaId))),
        { sql: 'DELETE FROM tema WHERE id = ?', parametre: [temaId] },
      ],
    },
  }
}
