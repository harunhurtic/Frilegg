// SQL-skjema for Frilegg sin lokale SQLite-database (OPFS).
// Felles felt på alle rader: id, opprettet, endret, opphav, slettet (myk sletting).

export const SKJEMAVERSJON = 1

export const SKJEMA_DDL = `
CREATE TABLE IF NOT EXISTS skjemaversjon (
  versjon INTEGER PRIMARY KEY
);

CREATE TABLE IF NOT EXISTS prosjekt (
  id TEXT PRIMARY KEY,
  opprettet TEXT NOT NULL,
  endret TEXT NOT NULL,
  opphav TEXT NOT NULL DEFAULT 'menneske',
  slettet INTEGER NOT NULL DEFAULT 0,
  arkivert INTEGER NOT NULL DEFAULT 0,
  navn TEXT NOT NULL,
  forskningssporsmal TEXT NOT NULL DEFAULT '',
  metode TEXT NOT NULL DEFAULT '',
  ki_policy TEXT NOT NULL DEFAULT 'av'
);

CREATE TABLE IF NOT EXISTS deltaker (
  id TEXT PRIMARY KEY,
  opprettet TEXT NOT NULL,
  endret TEXT NOT NULL,
  opphav TEXT NOT NULL DEFAULT 'menneske',
  slettet INTEGER NOT NULL DEFAULT 0,
  prosjekt_id TEXT NOT NULL REFERENCES prosjekt(id),
  kode TEXT NOT NULL,
  attributter TEXT NOT NULL DEFAULT '{}',
  -- samtykkestatus og sletteplan_dato brukes ikke lenger av appen; kolonnene beholdes så eldre databaser og prosjektarkiver fortsatt passer.
  samtykkestatus TEXT NOT NULL DEFAULT 'ikke_innhentet',
  sletteplan_dato TEXT
);

CREATE TABLE IF NOT EXISTS sesjon (
  id TEXT PRIMARY KEY,
  opprettet TEXT NOT NULL,
  endret TEXT NOT NULL,
  opphav TEXT NOT NULL DEFAULT 'menneske',
  slettet INTEGER NOT NULL DEFAULT 0,
  prosjekt_id TEXT NOT NULL REFERENCES prosjekt(id),
  dato TEXT NOT NULL DEFAULT '',
  moderator TEXT NOT NULL DEFAULT '',
  guide TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'ra'
);

CREATE TABLE IF NOT EXISTS sesjon_deltaker (
  sesjon_id TEXT NOT NULL REFERENCES sesjon(id),
  deltaker_id TEXT NOT NULL REFERENCES deltaker(id),
  PRIMARY KEY (sesjon_id, deltaker_id)
);

CREATE TABLE IF NOT EXISTS medie (
  id TEXT PRIMARY KEY,
  opprettet TEXT NOT NULL,
  endret TEXT NOT NULL,
  opphav TEXT NOT NULL DEFAULT 'menneske',
  slettet INTEGER NOT NULL DEFAULT 0,
  sesjon_id TEXT NOT NULL REFERENCES sesjon(id),
  filsti TEXT NOT NULL,
  varighet_sekunder REAL NOT NULL DEFAULT 0,
  hash TEXT NOT NULL DEFAULT '',
  type TEXT NOT NULL DEFAULT 'video'
);

CREATE TABLE IF NOT EXISTS transkripsjon (
  id TEXT PRIMARY KEY,
  opprettet TEXT NOT NULL,
  endret TEXT NOT NULL,
  opphav TEXT NOT NULL DEFAULT 'menneske',
  slettet INTEGER NOT NULL DEFAULT 0,
  sesjon_id TEXT NOT NULL REFERENCES sesjon(id),
  medie_id TEXT NOT NULL REFERENCES medie(id),
  versjon INTEGER NOT NULL DEFAULT 1,
  kilde TEXT NOT NULL DEFAULT 'opplastet'
);

CREATE TABLE IF NOT EXISTS ytring (
  id TEXT PRIMARY KEY,
  opprettet TEXT NOT NULL,
  endret TEXT NOT NULL,
  opphav TEXT NOT NULL DEFAULT 'menneske',
  slettet INTEGER NOT NULL DEFAULT 0,
  transkripsjon_id TEXT NOT NULL REFERENCES transkripsjon(id),
  taler TEXT NOT NULL DEFAULT '',
  start_sekund REAL NOT NULL,
  slutt_sekund REAL NOT NULL,
  tekst TEXT NOT NULL DEFAULT '',
  ord_tidskoder TEXT,
  markert_usikker INTEGER NOT NULL DEFAULT 0,
  -- 0: tidspunktet er bare en plassholder (tekst uten tidskoder), og vises ikke før brukeren setter det.
  tid_satt INTEGER NOT NULL DEFAULT 1
);
CREATE INDEX IF NOT EXISTS idx_ytring_transkripsjon ON ytring(transkripsjon_id);

CREATE TABLE IF NOT EXISTS segment (
  id TEXT PRIMARY KEY,
  opprettet TEXT NOT NULL,
  endret TEXT NOT NULL,
  opphav TEXT NOT NULL DEFAULT 'menneske',
  slettet INTEGER NOT NULL DEFAULT 0,
  transkripsjon_id TEXT NOT NULL REFERENCES transkripsjon(id),
  ytring_id_start TEXT NOT NULL REFERENCES ytring(id),
  ytring_id_slutt TEXT NOT NULL REFERENCES ytring(id),
  tekstutdrag TEXT NOT NULL DEFAULT '',
  start_sekund REAL NOT NULL,
  slutt_sekund REAL NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_segment_transkripsjon ON segment(transkripsjon_id);

CREATE TABLE IF NOT EXISTS analyse (
  id TEXT PRIMARY KEY,
  opprettet TEXT NOT NULL,
  endret TEXT NOT NULL,
  opphav TEXT NOT NULL DEFAULT 'menneske',
  slettet INTEGER NOT NULL DEFAULT 0,
  prosjekt_id TEXT NOT NULL REFERENCES prosjekt(id),
  navn TEXT NOT NULL,
  beskrivelse TEXT NOT NULL DEFAULT ''
);

-- Hvor hver kode ligger i en analyseversjon: i hvilket tema, og hvor på lerretet.
-- Kodene selv hører til transkripsjonen; temaene og plasseringen hører til analysen.
CREATE TABLE IF NOT EXISTS analyse_kode (
  analyse_id TEXT NOT NULL REFERENCES analyse(id),
  kode_id TEXT NOT NULL REFERENCES kode(id),
  tema_id TEXT REFERENCES tema(id),
  posisjon_x REAL,
  posisjon_y REAL,
  PRIMARY KEY (analyse_id, kode_id)
);

CREATE TABLE IF NOT EXISTS tema (
  id TEXT PRIMARY KEY,
  opprettet TEXT NOT NULL,
  endret TEXT NOT NULL,
  opphav TEXT NOT NULL DEFAULT 'menneske',
  slettet INTEGER NOT NULL DEFAULT 0,
  prosjekt_id TEXT NOT NULL REFERENCES prosjekt(id),
  overordnet_tema_id TEXT REFERENCES tema(id),
  navn TEXT NOT NULL,
  beskrivelse TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'initielt',
  posisjon_x REAL NOT NULL DEFAULT 0,
  posisjon_y REAL NOT NULL DEFAULT 0,
  farge TEXT NOT NULL DEFAULT '',
  ikon TEXT,
  analyse_id TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_tema_overordnet ON tema(overordnet_tema_id);

CREATE TABLE IF NOT EXISTS kode (
  id TEXT PRIMARY KEY,
  opprettet TEXT NOT NULL,
  endret TEXT NOT NULL,
  opphav TEXT NOT NULL DEFAULT 'menneske',
  slettet INTEGER NOT NULL DEFAULT 0,
  prosjekt_id TEXT NOT NULL REFERENCES prosjekt(id),
  tema_id TEXT REFERENCES tema(id),
  navn TEXT NOT NULL,
  definisjon TEXT NOT NULL DEFAULT '',
  inklusjonskriterier TEXT NOT NULL DEFAULT '',
  eksklusjonskriterier TEXT NOT NULL DEFAULT '',
  farge TEXT NOT NULL DEFAULT '#6b7280',
  ikon TEXT,
  eksempel TEXT NOT NULL DEFAULT '',
  posisjon_x REAL,
  posisjon_y REAL
);
CREATE INDEX IF NOT EXISTS idx_kode_tema ON kode(tema_id);

CREATE TABLE IF NOT EXISTS segment_kode (
  segment_id TEXT NOT NULL REFERENCES segment(id),
  kode_id TEXT NOT NULL REFERENCES kode(id),
  PRIMARY KEY (segment_id, kode_id)
);
CREATE INDEX IF NOT EXISTS idx_segment_kode_kode ON segment_kode(kode_id);

CREATE TABLE IF NOT EXISTS sitat (
  id TEXT PRIMARY KEY,
  opprettet TEXT NOT NULL,
  endret TEXT NOT NULL,
  opphav TEXT NOT NULL DEFAULT 'menneske',
  slettet INTEGER NOT NULL DEFAULT 0,
  segment_id TEXT NOT NULL REFERENCES segment(id),
  tekst TEXT NOT NULL DEFAULT '',
  renske_tekst TEXT NOT NULL DEFAULT '',
  deltaker_id TEXT NOT NULL REFERENCES deltaker(id),
  stjernemerket INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS sitat_tema (
  sitat_id TEXT NOT NULL REFERENCES sitat(id),
  tema_id TEXT NOT NULL REFERENCES tema(id),
  PRIMARY KEY (sitat_id, tema_id)
);

CREATE TABLE IF NOT EXISTS memo (
  id TEXT PRIMARY KEY,
  opprettet TEXT NOT NULL,
  endret TEXT NOT NULL,
  opphav TEXT NOT NULL DEFAULT 'menneske',
  slettet INTEGER NOT NULL DEFAULT 0,
  prosjekt_id TEXT NOT NULL DEFAULT '',
  objekt_type TEXT NOT NULL,
  objekt_id TEXT,
  tekst TEXT NOT NULL DEFAULT '',
  forfatter TEXT NOT NULL DEFAULT '',
  posisjon_x REAL,
  posisjon_y REAL,
  farge TEXT NOT NULL DEFAULT '',
  analyse_id TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_memo_objekt ON memo(objekt_type, objekt_id);

CREATE TABLE IF NOT EXISTS kommentar (
  id TEXT PRIMARY KEY,
  opprettet TEXT NOT NULL,
  endret TEXT NOT NULL,
  opphav TEXT NOT NULL DEFAULT 'menneske',
  slettet INTEGER NOT NULL DEFAULT 0,
  objekt_type TEXT NOT NULL,
  objekt_id TEXT NOT NULL,
  tekst TEXT NOT NULL DEFAULT '',
  lost INTEGER NOT NULL DEFAULT 0,
  forelder_id TEXT REFERENCES kommentar(id)
);
CREATE INDEX IF NOT EXISTS idx_kommentar_objekt ON kommentar(objekt_type, objekt_id);

CREATE TABLE IF NOT EXISTS funn (
  id TEXT PRIMARY KEY,
  opprettet TEXT NOT NULL,
  endret TEXT NOT NULL,
  opphav TEXT NOT NULL DEFAULT 'menneske',
  slettet INTEGER NOT NULL DEFAULT 0,
  prosjekt_id TEXT NOT NULL REFERENCES prosjekt(id),
  tittel TEXT NOT NULL DEFAULT '',
  innsikt TEXT NOT NULL DEFAULT '',
  kategori TEXT NOT NULL DEFAULT '',
  prioritet TEXT NOT NULL DEFAULT 'middels',
  anbefalinger TEXT NOT NULL DEFAULT '[]',
  analyse_id TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS funn_tema (
  funn_id TEXT NOT NULL REFERENCES funn(id),
  tema_id TEXT NOT NULL REFERENCES tema(id),
  PRIMARY KEY (funn_id, tema_id)
);

CREATE TABLE IF NOT EXISTS funn_sitat (
  funn_id TEXT NOT NULL REFERENCES funn(id),
  sitat_id TEXT NOT NULL REFERENCES sitat(id),
  PRIMARY KEY (funn_id, sitat_id)
);

CREATE TABLE IF NOT EXISTS rapportkapittel (
  id TEXT PRIMARY KEY,
  opprettet TEXT NOT NULL,
  endret TEXT NOT NULL,
  opphav TEXT NOT NULL DEFAULT 'menneske',
  slettet INTEGER NOT NULL DEFAULT 0,
  prosjekt_id TEXT NOT NULL REFERENCES prosjekt(id),
  tittel TEXT NOT NULL DEFAULT '',
  rekkefolge INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS rapportkapittel_funn (
  kapittel_id TEXT NOT NULL REFERENCES rapportkapittel(id),
  funn_id TEXT NOT NULL REFERENCES funn(id),
  rekkefolge INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (kapittel_id, funn_id)
);

CREATE TABLE IF NOT EXISTS ki_forslag (
  id TEXT PRIMARY KEY,
  opprettet TEXT NOT NULL,
  endret TEXT NOT NULL,
  opphav TEXT NOT NULL DEFAULT 'ki',
  slettet INTEGER NOT NULL DEFAULT 0,
  prosjekt_id TEXT NOT NULL REFERENCES prosjekt(id),
  type TEXT NOT NULL,
  objekt_type TEXT NOT NULL,
  objekt_id TEXT,
  innhold TEXT NOT NULL DEFAULT '',
  begrunnelse TEXT NOT NULL DEFAULT '',
  kilde_segment_ider TEXT NOT NULL DEFAULT '[]',
  modell TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'ubehandlet'
);

-- Logg over alle kall til KI-modeller (hva som ble sendt, hva som kom tilbake).
CREATE TABLE IF NOT EXISTS ki_logg (
  id TEXT PRIMARY KEY,
  tidspunkt TEXT NOT NULL,
  prosjekt_id TEXT NOT NULL REFERENCES prosjekt(id),
  oppgave TEXT NOT NULL,
  tilkobling_navn TEXT NOT NULL DEFAULT '',
  modell TEXT NOT NULL DEFAULT '',
  ekstern INTEGER NOT NULL DEFAULT 0,
  instruks TEXT NOT NULL DEFAULT '',
  antall_tegn INTEGER NOT NULL DEFAULT 0,
  resultat TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'ok',
  antall_forslag INTEGER NOT NULL DEFAULT 0,
  antall_forkastet INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_ki_logg_prosjekt ON ki_logg(prosjekt_id, tidspunkt);

-- Endringslogg: ett rad per utført kommando, grunnlag for angre/gjør om på tvers av økter
-- og for sporbarhet (hvem/hva endret et objekt).
CREATE TABLE IF NOT EXISTS endringslogg (
  id TEXT PRIMARY KEY,
  tidspunkt TEXT NOT NULL,
  prosjekt_id TEXT NOT NULL,
  etikett TEXT NOT NULL,
  gjor_sql TEXT NOT NULL,
  angre_sql TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_endringslogg_prosjekt ON endringslogg(prosjekt_id, tidspunkt);
`
