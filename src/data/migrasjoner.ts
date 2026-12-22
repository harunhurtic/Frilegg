// Lettvekts skjemamigrering: nye kolonner på eksisterende tabeller legges til
// idempotent, slik at en bruker som allerede har et prosjekt lokalt ikke
// mister dataene sine når skjemaet utvides i en senere versjon av appen
// Større endringer (nye tabeller,
// omdøping) håndteres av `CREATE TABLE IF NOT EXISTS` i schema.ts og trenger
// ikke denne mekanismen.
import type { OpfsSAHPoolDatabase, Database } from '@sqlite.org/sqlite-wasm'

interface KolonneMigrasjon {
  tabell: string
  kolonne: string
  definisjon: string
}

const KOLONNE_MIGRASJONER: KolonneMigrasjon[] = [
  { tabell: 'prosjekt', kolonne: 'arkivert', definisjon: "INTEGER NOT NULL DEFAULT 0" },
  { tabell: 'ytring', kolonne: 'markert_usikker', definisjon: 'INTEGER NOT NULL DEFAULT 0' },
  { tabell: 'ytring', kolonne: 'tid_satt', definisjon: 'INTEGER NOT NULL DEFAULT 1' },
  { tabell: 'kode', kolonne: 'inklusjonskriterier', definisjon: "TEXT NOT NULL DEFAULT ''" },
  { tabell: 'kode', kolonne: 'eksklusjonskriterier', definisjon: "TEXT NOT NULL DEFAULT ''" },
  { tabell: 'memo', kolonne: 'prosjekt_id', definisjon: "TEXT NOT NULL DEFAULT ''" },
  { tabell: 'memo', kolonne: 'posisjon_x', definisjon: 'REAL' },
  { tabell: 'memo', kolonne: 'posisjon_y', definisjon: 'REAL' },
  { tabell: 'kode', kolonne: 'posisjon_x', definisjon: 'REAL' },
  { tabell: 'kode', kolonne: 'posisjon_y', definisjon: 'REAL' },
  { tabell: 'tema', kolonne: 'farge', definisjon: "TEXT NOT NULL DEFAULT ''" },
  { tabell: 'tema', kolonne: 'ikon', definisjon: 'TEXT' },
  { tabell: 'transkripsjon', kolonne: 'kilde', definisjon: "TEXT NOT NULL DEFAULT 'opplastet'" },
  { tabell: 'tema', kolonne: 'analyse_id', definisjon: "TEXT NOT NULL DEFAULT ''" },
  { tabell: 'memo', kolonne: 'analyse_id', definisjon: "TEXT NOT NULL DEFAULT ''" },
  { tabell: 'memo', kolonne: 'farge', definisjon: "TEXT NOT NULL DEFAULT ''" },
  { tabell: 'funn', kolonne: 'analyse_id', definisjon: "TEXT NOT NULL DEFAULT ''" },
  { tabell: 'endringslogg', kolonne: 'angret', definisjon: 'INTEGER NOT NULL DEFAULT 0' },
]

export function kjorMigrasjoner(db: Database | OpfsSAHPoolDatabase): void {
  for (const migrasjon of KOLONNE_MIGRASJONER) {
    const kolonner = db.selectObjects(`PRAGMA table_info(${migrasjon.tabell})`) as { name: string }[]
    const finnesAllerede = kolonner.some((k) => k.name === migrasjon.kolonne)
    if (!finnesAllerede) {
      db.exec(`ALTER TABLE ${migrasjon.tabell} ADD COLUMN ${migrasjon.kolonne} ${migrasjon.definisjon}`)
    }
  }
}
