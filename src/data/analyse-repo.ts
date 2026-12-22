// Analyseversjoner: hver versjon har egne temaer, egen plassering av koder og
// egne notater på lerretet. Kodene og transkripsjonen er felles og røres ikke
// av det man gjør i en analyse — så å slå sammen eller skille ut temaer i en
// versjon påvirker aldri transkripsjon og koding.
import { hentDb } from './db-client'
import type { Setning } from './db-client'
import { naTidsstempel, type Kommando } from '../core/commands'
import type { Analyse } from '../domain/types'

interface AnalyseRad {
  id: string
  opprettet: string
  endret: string
  opphav: string
  slettet: number
  prosjekt_id: string
  navn: string
  beskrivelse: string
}

function tilAnalyse(r: AnalyseRad): Analyse {
  return {
    id: r.id,
    opprettet: r.opprettet,
    endret: r.endret,
    opphav: r.opphav as Analyse['opphav'],
    slettet: Boolean(r.slettet),
    prosjektId: r.prosjekt_id,
    navn: r.navn,
    beskrivelse: r.beskrivelse,
  }
}

export async function hentAnalyser(prosjektId: string): Promise<Analyse[]> {
  const rader = await hentDb().select<AnalyseRad>('SELECT * FROM analyse WHERE prosjekt_id = ? AND slettet = 0 ORDER BY opprettet, rowid', [prosjektId])
  return rader.map(tilAnalyse)
}

/**
 * Sørger for at prosjektet har minst én analyse. Eldre prosjekter (fra før
 * versjonene fantes) får en første analyse som overtar temaene, plasseringen og
 * notatene som allerede lå på lerretet.
 */
export async function sikreAnalyser(prosjektId: string): Promise<Analyse[]> {
  const db = hentDb()
  let analyser = await hentAnalyser(prosjektId)
  if (analyser.length === 0) {
    const na = naTidsstempel()
    const id = crypto.randomUUID()
    await db.exec("INSERT INTO analyse (id, opprettet, endret, opphav, slettet, prosjekt_id, navn, beskrivelse) VALUES (?, ?, ?, 'menneske', 0, ?, 'Analyse 1', '')", [id, na, na, prosjektId])
    await db.exec(
      `INSERT OR IGNORE INTO analyse_kode (analyse_id, kode_id, tema_id, posisjon_x, posisjon_y)
       SELECT ?, id, tema_id, posisjon_x, posisjon_y FROM kode WHERE prosjekt_id = ? AND (tema_id IS NOT NULL OR posisjon_x IS NOT NULL)`,
      [id, prosjektId],
    )
    analyser = await hentAnalyser(prosjektId)
  }
  // Temaer og notater uten analyse (eldre data) hører til den første.
  await db.exec("UPDATE tema SET analyse_id = ? WHERE prosjekt_id = ? AND analyse_id = ''", [analyser[0].id, prosjektId])
  await db.exec("UPDATE memo SET analyse_id = ? WHERE prosjekt_id = ? AND objekt_type = 'lerret' AND analyse_id = ''", [analyser[0].id, prosjektId])
  // Funn hører til en analyseversjon: eldre funn følger temaet de er koblet til, ellers den første versjonen.
  await db.exec(
    `UPDATE funn SET analyse_id = COALESCE((SELECT tm.analyse_id FROM funn_tema ft JOIN tema tm ON tm.id = ft.tema_id WHERE ft.funn_id = funn.id AND tm.analyse_id <> '' LIMIT 1), ?)
     WHERE prosjekt_id = ? AND analyse_id = ''`,
    [analyser[0].id, prosjektId],
  )
  return analyser
}

function innsetting(tabell: string, rad: Record<string, unknown>): Setning {
  const kolonner = Object.keys(rad)
  return { sql: `INSERT INTO ${tabell} (${kolonner.join(', ')}) VALUES (${kolonner.map(() => '?').join(', ')})`, parametre: kolonner.map((k) => rad[k]) }
}

/**
 * Ny analyseversjon. Med `kilde` er den en kopi av en eksisterende versjon
 * (temaer, plassering av koder, notater og koblinger til sitater), som man så
 * kan jobbe videre med uten å endre originalen. Uten `kilde` starter den tom:
 * bare kodene fra transkripsjonen.
 */
export async function byggOpprettAnalyseKommando(prosjektId: string, navn: string, kilde: Analyse | null): Promise<{ kommando: Kommando; analyseId: string }> {
  const db = hentDb()
  const na = naTidsstempel()
  const analyseId = crypto.randomUUID()
  const gjor: Setning[] = [innsetting('analyse', { id: analyseId, opprettet: na, endret: na, opphav: 'menneske', slettet: 0, prosjekt_id: prosjektId, navn, beskrivelse: '' })]
  const angre: Setning[] = []
  const kart = new Map<string, string>()
  const funnIder: string[] = []

  if (kilde) {
    const temaer = await db.select<Record<string, unknown>>('SELECT * FROM tema WHERE analyse_id = ? AND slettet = 0', [kilde.id])
    for (const t of temaer) kart.set(t.id as string, crypto.randomUUID())
    const nyeTemaer = temaer.map((t) => ({ ...t, id: kart.get(t.id as string), analyse_id: analyseId, overordnet_tema_id: null, opprettet: na, endret: na }))
    gjor.push(...nyeTemaer.map((t) => innsetting('tema', t)))
    for (const t of temaer) {
      if (t.overordnet_tema_id && kart.has(t.overordnet_tema_id as string)) {
        gjor.push({ sql: 'UPDATE tema SET overordnet_tema_id = ? WHERE id = ?', parametre: [kart.get(t.overordnet_tema_id as string), kart.get(t.id as string)] })
      }
    }
    const koder = await db.select<Record<string, unknown>>('SELECT * FROM analyse_kode WHERE analyse_id = ?', [kilde.id])
    gjor.push(...koder.map((k) => innsetting('analyse_kode', { ...k, analyse_id: analyseId, tema_id: k.tema_id ? (kart.get(k.tema_id as string) ?? null) : null })))
    const notater = await db.select<Record<string, unknown>>("SELECT * FROM memo WHERE prosjekt_id = ? AND objekt_type = 'lerret' AND analyse_id = ? AND slettet = 0", [prosjektId, kilde.id])
    const notatIder: string[] = []
    for (const n of notater) {
      const id = crypto.randomUUID()
      notatIder.push(id)
      gjor.push(innsetting('memo', { ...n, id, analyse_id: analyseId, opprettet: na, endret: na }))
    }
    for (const t of temaer) {
      const koblinger = await db.select<{ sitat_id: string }>('SELECT sitat_id FROM sitat_tema WHERE tema_id = ?', [t.id])
      gjor.push(...koblinger.map((k) => ({ sql: 'INSERT OR IGNORE INTO sitat_tema (sitat_id, tema_id) VALUES (?, ?)', parametre: [k.sitat_id, kart.get(t.id as string)] })))
    }
    // Funnene i versjonen følger med, koblet til de nye temaene.
    const funnene = await db.select<Record<string, unknown>>('SELECT * FROM funn WHERE analyse_id = ? AND slettet = 0', [kilde.id])
    for (const f of funnene) {
      const nyttId = crypto.randomUUID()
      funnIder.push(nyttId)
      gjor.push(innsetting('funn', { ...f, id: nyttId, analyse_id: analyseId, opprettet: na, endret: na }))
      const temaKoblinger = await db.select<{ tema_id: string }>('SELECT tema_id FROM funn_tema WHERE funn_id = ?', [f.id])
      for (const k of temaKoblinger) if (kart.has(k.tema_id)) gjor.push({ sql: 'INSERT INTO funn_tema (funn_id, tema_id) VALUES (?, ?)', parametre: [nyttId, kart.get(k.tema_id)] })
      const sitatKoblinger = await db.select<{ sitat_id: string }>('SELECT sitat_id FROM funn_sitat WHERE funn_id = ?', [f.id])
      for (const k of sitatKoblinger) gjor.push({ sql: 'INSERT INTO funn_sitat (funn_id, sitat_id) VALUES (?, ?)', parametre: [nyttId, k.sitat_id] })
    }
    for (const nyId of kart.values()) angre.push({ sql: 'DELETE FROM sitat_tema WHERE tema_id = ?', parametre: [nyId] })
    for (const id of funnIder) angre.push({ sql: 'DELETE FROM funn_tema WHERE funn_id = ?', parametre: [id] }, { sql: 'DELETE FROM funn_sitat WHERE funn_id = ?', parametre: [id] }, { sql: 'DELETE FROM funn WHERE id = ?', parametre: [id] })
    for (const id of notatIder) angre.push({ sql: 'DELETE FROM memo WHERE id = ?', parametre: [id] })
  }
  angre.push({ sql: 'DELETE FROM analyse_kode WHERE analyse_id = ?', parametre: [analyseId] })
  if (kilde) {
    angre.push({ sql: 'UPDATE tema SET overordnet_tema_id = NULL WHERE analyse_id = ?', parametre: [analyseId] })
    angre.push({ sql: 'DELETE FROM tema WHERE analyse_id = ?', parametre: [analyseId] })
  }
  angre.push({ sql: 'DELETE FROM analyse WHERE id = ?', parametre: [analyseId] })

  return { analyseId, kommando: { etikett: kilde ? `Ny analyseversjon «${navn}» (kopi av «${kilde.navn}»)` : `Ny analyseversjon «${navn}»`, prosjektId, gjor: () => gjor, angre: () => angre } }
}

export function byggGiAnalyseNyttNavnKommando(prosjektId: string, analyse: Analyse, nyttNavn: string): Kommando {
  const na = naTidsstempel()
  return {
    etikett: `Gi analysen nytt navn: «${nyttNavn}»`,
    prosjektId,
    gjor: () => [{ sql: 'UPDATE analyse SET navn = ?, endret = ? WHERE id = ?', parametre: [nyttNavn, na, analyse.id] }],
    angre: () => [{ sql: 'UPDATE analyse SET navn = ?, endret = ? WHERE id = ?', parametre: [analyse.navn, analyse.endret, analyse.id] }],
  }
}

/**
 * Skjuler en analyseversjon (kan angres). Temaene i den røres ikke, men funnene som hører til versjonen slettes med den (slettet = 2 skiller dem fra
 * funn man har slettet selv, så bare de kommer tilbake når slettingen angres).
 */
export function byggSlettAnalyseKommando(prosjektId: string, analyse: Analyse): Kommando {
  const na = naTidsstempel()
  return {
    etikett: `Slett analysen «${analyse.navn}»`,
    prosjektId,
    gjor: () => [
      { sql: 'UPDATE analyse SET slettet = 1, endret = ? WHERE id = ?', parametre: [na, analyse.id] },
      { sql: 'UPDATE funn SET slettet = 2, endret = ? WHERE analyse_id = ? AND slettet = 0', parametre: [na, analyse.id] },
    ],
    angre: () => [
      { sql: 'UPDATE analyse SET slettet = 0, endret = ? WHERE id = ?', parametre: [analyse.endret, analyse.id] },
      { sql: 'UPDATE funn SET slettet = 0 WHERE analyse_id = ? AND slettet = 2', parametre: [analyse.id] },
    ],
  }
}

/** Henter en slettet analyseversjon tilbake (knappen «Angre» rett etter at den ble slettet). */
export function byggGjenopprettAnalyseKommando(prosjektId: string, analyse: Analyse): Kommando {
  const slett = byggSlettAnalyseKommando(prosjektId, analyse)
  return { etikett: `Gjenopprett analysen «${analyse.navn}»`, prosjektId, gjor: slett.angre, angre: slett.gjor }
}
