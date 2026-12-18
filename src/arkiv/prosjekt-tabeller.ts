// Tabelldefinisjoner for hele prosjektets data:
// hver tabell beskriver hvordan den hentes ut scoped til ett prosjekt, med
// rå databaserader (snake_case, nøyaktig som skjemaet) — ikke de
// domene-mappede typene appen for øvrig bruker. Dette gjør eksport/import
// generisk: samme kode dekker alle tabeller, uansett hvor dypt de er koblet
// til prosjekt_id (direkte eller via foreldretabeller).
import { hentDb } from '../data/db-client'

export interface TabellDefinisjon {
  tabell: string
  /** SQL som henter alle rader for prosjektet. Bruker «?» for prosjektId, gjentatt så mange ganger spørringen trenger det. */
  hentSql: string
  /** Antall ganger prosjektId skal gjentas som parameter i hentSql. */
  antallProsjektIdParametre: number
}

export const PROSJEKT_TABELLER: TabellDefinisjon[] = [
  { tabell: 'prosjekt', hentSql: 'SELECT * FROM prosjekt WHERE id = ?', antallProsjektIdParametre: 1 },
  { tabell: 'deltaker', hentSql: 'SELECT * FROM deltaker WHERE prosjekt_id = ?', antallProsjektIdParametre: 1 },
  { tabell: 'sesjon', hentSql: 'SELECT * FROM sesjon WHERE prosjekt_id = ?', antallProsjektIdParametre: 1 },
  {
    tabell: 'sesjon_deltaker',
    hentSql: 'SELECT * FROM sesjon_deltaker WHERE sesjon_id IN (SELECT id FROM sesjon WHERE prosjekt_id = ?)',
    antallProsjektIdParametre: 1,
  },
  {
    tabell: 'medie',
    hentSql: 'SELECT * FROM medie WHERE sesjon_id IN (SELECT id FROM sesjon WHERE prosjekt_id = ?)',
    antallProsjektIdParametre: 1,
  },
  {
    tabell: 'transkripsjon',
    hentSql: 'SELECT * FROM transkripsjon WHERE sesjon_id IN (SELECT id FROM sesjon WHERE prosjekt_id = ?)',
    antallProsjektIdParametre: 1,
  },
  {
    tabell: 'ytring',
    hentSql:
      'SELECT * FROM ytring WHERE transkripsjon_id IN (SELECT id FROM transkripsjon WHERE sesjon_id IN (SELECT id FROM sesjon WHERE prosjekt_id = ?))',
    antallProsjektIdParametre: 1,
  },
  {
    tabell: 'segment',
    hentSql:
      'SELECT * FROM segment WHERE transkripsjon_id IN (SELECT id FROM transkripsjon WHERE sesjon_id IN (SELECT id FROM sesjon WHERE prosjekt_id = ?))',
    antallProsjektIdParametre: 1,
  },
  { tabell: 'analyse', hentSql: 'SELECT * FROM analyse WHERE prosjekt_id = ?', antallProsjektIdParametre: 1 },
  { tabell: 'tema', hentSql: 'SELECT * FROM tema WHERE prosjekt_id = ?', antallProsjektIdParametre: 1 },
  { tabell: 'kode', hentSql: 'SELECT * FROM kode WHERE prosjekt_id = ?', antallProsjektIdParametre: 1 },
  {
    tabell: 'analyse_kode',
    hentSql: 'SELECT * FROM analyse_kode WHERE analyse_id IN (SELECT id FROM analyse WHERE prosjekt_id = ?)',
    antallProsjektIdParametre: 1,
  },
  {
    tabell: 'segment_kode',
    hentSql:
      'SELECT * FROM segment_kode WHERE segment_id IN (SELECT id FROM segment WHERE transkripsjon_id IN (SELECT id FROM transkripsjon WHERE sesjon_id IN (SELECT id FROM sesjon WHERE prosjekt_id = ?)))',
    antallProsjektIdParametre: 1,
  },
  {
    tabell: 'sitat',
    hentSql:
      'SELECT * FROM sitat WHERE segment_id IN (SELECT id FROM segment WHERE transkripsjon_id IN (SELECT id FROM transkripsjon WHERE sesjon_id IN (SELECT id FROM sesjon WHERE prosjekt_id = ?)))',
    antallProsjektIdParametre: 1,
  },
  {
    tabell: 'sitat_tema',
    hentSql:
      'SELECT * FROM sitat_tema WHERE sitat_id IN (SELECT id FROM sitat WHERE segment_id IN (SELECT id FROM segment WHERE transkripsjon_id IN (SELECT id FROM transkripsjon WHERE sesjon_id IN (SELECT id FROM sesjon WHERE prosjekt_id = ?))))',
    antallProsjektIdParametre: 1,
  },
  { tabell: 'memo', hentSql: 'SELECT * FROM memo WHERE prosjekt_id = ?', antallProsjektIdParametre: 1 },
  {
    tabell: 'kommentar',
    hentSql:
      'SELECT * FROM kommentar WHERE objekt_id IN (SELECT id FROM tema WHERE prosjekt_id = ? UNION SELECT id FROM funn WHERE prosjekt_id = ?)',
    antallProsjektIdParametre: 2,
  },
  { tabell: 'funn', hentSql: 'SELECT * FROM funn WHERE prosjekt_id = ?', antallProsjektIdParametre: 1 },
  {
    tabell: 'funn_tema',
    hentSql: 'SELECT * FROM funn_tema WHERE funn_id IN (SELECT id FROM funn WHERE prosjekt_id = ?)',
    antallProsjektIdParametre: 1,
  },
  {
    tabell: 'funn_sitat',
    hentSql: 'SELECT * FROM funn_sitat WHERE funn_id IN (SELECT id FROM funn WHERE prosjekt_id = ?)',
    antallProsjektIdParametre: 1,
  },
  { tabell: 'rapportkapittel', hentSql: 'SELECT * FROM rapportkapittel WHERE prosjekt_id = ?', antallProsjektIdParametre: 1 },
  {
    tabell: 'rapportkapittel_funn',
    hentSql: 'SELECT * FROM rapportkapittel_funn WHERE kapittel_id IN (SELECT id FROM rapportkapittel WHERE prosjekt_id = ?)',
    antallProsjektIdParametre: 1,
  },
  { tabell: 'ki_forslag', hentSql: 'SELECT * FROM ki_forslag WHERE prosjekt_id = ?', antallProsjektIdParametre: 1 },
  { tabell: 'ki_logg', hentSql: 'SELECT * FROM ki_logg WHERE prosjekt_id = ?', antallProsjektIdParametre: 1 },
  { tabell: 'endringslogg', hentSql: 'SELECT * FROM endringslogg WHERE prosjekt_id = ?', antallProsjektIdParametre: 1 },
]

export type RaRad = Record<string, unknown>

/** Henter rå rader (snake_case) for én tabell, scoped til ett prosjekt. */
export async function hentTabellRader(def: TabellDefinisjon, prosjektId: string): Promise<RaRad[]> {
  const parametre = new Array(def.antallProsjektIdParametre).fill(prosjektId)
  return hentDb().select<RaRad>(def.hentSql, parametre)
}

/** Setter rå rader (snake_case) rett inn i en tabell igjen, ved import. Erstatter en eventuell eksisterende rad med samme id. */
export async function settInnTabellRader(tabell: string, rader: RaRad[]): Promise<void> {
  if (rader.length === 0) return
  const kolonner = Object.keys(rader[0])
  const plassholdere = kolonner.map(() => '?').join(', ')
  const sql = `INSERT OR REPLACE INTO ${tabell} (${kolonner.join(', ')}) VALUES (${plassholdere})`
  await hentDb().batch(rader.map((rad) => ({ sql, parametre: kolonner.map((k) => rad[k]) })))
}
