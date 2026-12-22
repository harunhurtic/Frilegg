// Kommandoer for funn: opprette/oppdatere med kategori,
// prioritet, anbefalinger og kobling til temaer og sitater.
import type { Kommando } from './commands'
import { naTidsstempel } from './commands'
import type { Funn, FunnPrioritet, Tiltak } from '../domain/types'
import type { Setning } from '../data/db-client'
import { hentAktivAnalyseId } from './analyse-kontekst'

export interface FunnInput {
  tittel: string
  innsikt: string
  kategori: string
  prioritet: FunnPrioritet
  anbefalinger: Tiltak[]
}

export function byggOpprettFunnKommando(
  prosjektId: string,
  input: FunnInput,
  temaIder: string[],
  sitatIder: string[],
): { kommando: Kommando; funnId: string } {
  const na = naTidsstempel()
  const analyseId = hentAktivAnalyseId()
  const funnId = crypto.randomUUID()
  return {
    funnId,
    kommando: {
      etikett: `Opprett funn «${input.tittel}»`,
      prosjektId,
      gjor: () => [
        {
          sql: `INSERT INTO funn (id, opprettet, endret, opphav, slettet, prosjekt_id, tittel, innsikt, kategori, prioritet, anbefalinger, analyse_id)
                VALUES (?, ?, ?, 'menneske', 0, ?, ?, ?, ?, ?, ?, ?)`,
          parametre: [funnId, na, na, prosjektId, input.tittel, input.innsikt, input.kategori, input.prioritet, JSON.stringify(input.anbefalinger), analyseId],
        },
        ...temaIder.map((temaId) => ({ sql: 'INSERT INTO funn_tema (funn_id, tema_id) VALUES (?, ?)', parametre: [funnId, temaId] })),
        ...sitatIder.map((sitatId) => ({ sql: 'INSERT INTO funn_sitat (funn_id, sitat_id) VALUES (?, ?)', parametre: [funnId, sitatId] })),
      ],
      angre: () => [
        { sql: 'DELETE FROM funn_tema WHERE funn_id = ?', parametre: [funnId] },
        { sql: 'DELETE FROM funn_sitat WHERE funn_id = ?', parametre: [funnId] },
        { sql: 'DELETE FROM funn WHERE id = ?', parametre: [funnId] },
      ],
    },
  }
}

export function byggOppdaterFunnKommando(
  prosjektId: string,
  funn: Funn,
  input: FunnInput,
  forrigeTemaIder: string[],
  nyeTemaIder: string[],
  forrigeSitatIder: string[],
  nyeSitatIder: string[],
): Kommando {
  const na = naTidsstempel()
  return {
    etikett: `Oppdater funn «${input.tittel}»`,
    prosjektId,
    gjor: () => [
      {
        sql: "UPDATE funn SET tittel = ?, innsikt = ?, kategori = ?, prioritet = ?, anbefalinger = ?, endret = ?, opphav = 'menneske' WHERE id = ?",
        parametre: [input.tittel, input.innsikt, input.kategori, input.prioritet, JSON.stringify(input.anbefalinger), na, funn.id],
      },
      { sql: 'DELETE FROM funn_tema WHERE funn_id = ?', parametre: [funn.id] },
      { sql: 'DELETE FROM funn_sitat WHERE funn_id = ?', parametre: [funn.id] },
      ...nyeTemaIder.map((temaId) => ({ sql: 'INSERT INTO funn_tema (funn_id, tema_id) VALUES (?, ?)', parametre: [funn.id, temaId] })),
      ...nyeSitatIder.map((sitatId) => ({ sql: 'INSERT INTO funn_sitat (funn_id, sitat_id) VALUES (?, ?)', parametre: [funn.id, sitatId] })),
    ],
    angre: () => [
      {
        sql: 'UPDATE funn SET tittel = ?, innsikt = ?, kategori = ?, prioritet = ?, anbefalinger = ?, endret = ?, opphav = ? WHERE id = ?',
        parametre: [funn.tittel, funn.innsikt, funn.kategori, funn.prioritet, JSON.stringify(funn.anbefalinger), funn.endret, funn.opphav, funn.id],
      },
      { sql: 'DELETE FROM funn_tema WHERE funn_id = ?', parametre: [funn.id] },
      { sql: 'DELETE FROM funn_sitat WHERE funn_id = ?', parametre: [funn.id] },
      ...forrigeTemaIder.map((temaId) => ({ sql: 'INSERT INTO funn_tema (funn_id, tema_id) VALUES (?, ?)', parametre: [funn.id, temaId] })),
      ...forrigeSitatIder.map((sitatId) => ({ sql: 'INSERT INTO funn_sitat (funn_id, sitat_id) VALUES (?, ?)', parametre: [funn.id, sitatId] })),
    ],
  }
}

export function byggSlettFunnKommando(prosjektId: string, funn: Funn): Kommando {
  const na = naTidsstempel()
  return {
    etikett: `Slett funn «${funn.tittel}»`,
    prosjektId,
    gjor: () => [{ sql: 'UPDATE funn SET slettet = 1, endret = ? WHERE id = ?', parametre: [na, funn.id] }],
    angre: () => [{ sql: 'UPDATE funn SET slettet = 0, endret = ? WHERE id = ?', parametre: [funn.endret, funn.id] }],
  }
}

export interface ForeslattFunn extends FunnInput {
  /** Temaene funnet bygger på (et funn samler ofte flere temaer). */
  temaIder: string[]
  sitatIder: string[]
}

/** Oppretter flere funn på én gang (forslag fra språkmodellen). De merkes som forslag (opphav «ki») til forskeren redigerer dem. */
/** Et segment som løftes til sitat fordi et foreslått funn bygger på det. */
export interface NyttSitat {
  id: string
  segmentId: string
  deltakerId: string
  tekst: string
}

export function byggForeslaFunnKommando(prosjektId: string, forslag: ForeslattFunn[], nyeSitater: NyttSitat[] = []): { kommando: Kommando; funnIder: string[] } {
  const na = naTidsstempel()
  const analyseId = hentAktivAnalyseId()
  const funnIder = forslag.map(() => crypto.randomUUID())
  const gjor: Setning[] = nyeSitater.map((s) => ({
    sql: `INSERT INTO sitat (id, opprettet, endret, opphav, slettet, segment_id, tekst, renske_tekst, deltaker_id, stjernemerket)
          VALUES (?, ?, ?, 'menneske', 0, ?, ?, ?, ?, 0)`,
    parametre: [s.id, na, na, s.segmentId, s.tekst, s.tekst, s.deltakerId],
  }))
  forslag.forEach((f, i) => {
    gjor.push({
      sql: `INSERT INTO funn (id, opprettet, endret, opphav, slettet, prosjekt_id, tittel, innsikt, kategori, prioritet, anbefalinger, analyse_id)
            VALUES (?, ?, ?, 'ki', 0, ?, ?, ?, ?, ?, ?, ?)`,
      parametre: [funnIder[i], na, na, prosjektId, f.tittel, f.innsikt, f.kategori, f.prioritet, JSON.stringify(f.anbefalinger), analyseId],
    })
    for (const temaId of f.temaIder) gjor.push({ sql: 'INSERT INTO funn_tema (funn_id, tema_id) VALUES (?, ?)', parametre: [funnIder[i], temaId] })
    for (const sitatId of f.sitatIder) gjor.push({ sql: 'INSERT INTO funn_sitat (funn_id, sitat_id) VALUES (?, ?)', parametre: [funnIder[i], sitatId] })
  })
  return {
    funnIder,
    kommando: {
      etikett: `Foreslå funn (${forslag.length})`,
      prosjektId,
      gjor: () => gjor,
      angre: (): Setning[] => [
        ...funnIder.flatMap((id): Setning[] => [
          { sql: 'DELETE FROM funn_tema WHERE funn_id = ?', parametre: [id] },
          { sql: 'DELETE FROM funn_sitat WHERE funn_id = ?', parametre: [id] },
          { sql: 'DELETE FROM funn WHERE id = ?', parametre: [id] },
        ]),
        ...nyeSitater.map((s): Setning => ({ sql: 'DELETE FROM sitat WHERE id = ?', parametre: [s.id] })),
      ],
    },
  }
}
