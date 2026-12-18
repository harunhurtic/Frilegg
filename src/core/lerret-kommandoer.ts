// Kommandoer som lerretet trenger i tillegg til de eksisterende (flytt,
// slå sammen, skill ut): flere endringer som ett angresteg, nytt tema på en
// bestemt plass, slett tema, og å løse en kode ut av et tema.
import type { Kommando } from './commands'
import { naTidsstempel } from './commands'
import { hentAktivAnalyseId } from './analyse-kontekst'
import { settKodeTema, settKodeTemaOgPosisjon } from './analyse-sql'
import type { Kode, Tema } from '../domain/types'

/** Flere kommandoer som ett angresteg (f.eks. flytte alle markerte objekter). */
export function samleKommandoer(etikett: string, prosjektId: string, kommandoer: Kommando[]): Kommando {
  return {
    etikett,
    prosjektId,
    gjor: () => kommandoer.flatMap((k) => k.gjor()),
    angre: () => [...kommandoer].reverse().flatMap((k) => k.angre()),
  }
}

/** Nytt tema direkte på en posisjon, med eller uten koder. */
export function byggOpprettTemaPaPosisjonKommando(
  prosjektId: string,
  navn: string,
  koder: Kode[],
  posisjon: { x: number; y: number },
  overordnetTemaId: string | null = null,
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
                VALUES (?, ?, ?, 'menneske', 0, ?, ?, ?, '', 'initielt', ?, ?, ?)`,
          parametre: [temaId, na, na, prosjektId, overordnetTemaId, navn, posisjon.x, posisjon.y, analyseId],
        },
        ...koder.map((k) => (settKodeTema(analyseId, k.id, temaId))),
      ],
      angre: () => [
        ...koder.map((k) => (settKodeTema(analyseId, k.id, k.temaId))),
        { sql: 'DELETE FROM tema WHERE id = ?', parametre: [temaId] },
      ],
    },
  }
}

/** Mykt sletting av et tema: kodene blir ledige og undertemaer flyttes ett nivå opp. Kan angres. */
export function byggSlettTemaKommando(prosjektId: string, tema: Tema, koderITema: Kode[], undertemaer: Tema[]): Kommando {
  const na = naTidsstempel()
  const analyseId = hentAktivAnalyseId()
  return {
    etikett: `Slett tema «${tema.navn}»`,
    prosjektId,
    gjor: () => [
      ...koderITema.map((k) => (settKodeTema(analyseId, k.id, null))),
      ...undertemaer.map((u) => ({ sql: 'UPDATE tema SET overordnet_tema_id = ?, endret = ? WHERE id = ?', parametre: [tema.overordnetTemaId, na, u.id] })),
      { sql: 'UPDATE tema SET slettet = 1, endret = ? WHERE id = ?', parametre: [na, tema.id] },
    ],
    angre: () => [
      { sql: 'UPDATE tema SET slettet = 0, endret = ? WHERE id = ?', parametre: [tema.endret, tema.id] },
      ...undertemaer.map((u) => ({ sql: 'UPDATE tema SET overordnet_tema_id = ?, endret = ? WHERE id = ?', parametre: [u.overordnetTemaId, u.endret, u.id] })),
      ...koderITema.map((k) => (settKodeTema(analyseId, k.id, k.temaId))),
    ],
  }
}

/** Løser en kode ut av temaet og legger den på en ledig plass på lerretet. */
export function byggLosKodeFraTemaKommando(prosjektId: string, kode: Kode, posisjon: { x: number; y: number }): Kommando {
  const analyseId = hentAktivAnalyseId()
  return {
    etikett: `Ta «${kode.navn}» ut av temaet`,
    prosjektId,
    gjor: () => [settKodeTemaOgPosisjon(analyseId, kode.id, null, posisjon.x, posisjon.y)],
    angre: () => [settKodeTemaOgPosisjon(analyseId, kode.id, kode.temaId, kode.posisjonX, kode.posisjonY)],
  }
}
