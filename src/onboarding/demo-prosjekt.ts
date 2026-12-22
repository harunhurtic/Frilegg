// Eksempeldata til gjennomgangen. Et midlertidig prosjekt bygges opp i lag (tomt, så data, koding, temaer,
// funn) etter hvert som gjennomgangen kommer til dem, slik at brukeren ser dem oppstå i stedet for å møte
// ferdig innhold. SQL-en kjøres direkte (ikke gjennom angre-historikken eller endringsloggen), og hele
// prosjektet fjernes når gjennomgangen er ferdig. Det rører aldri brukerens egne prosjekter. Id-en huskes
// slik at eksempeldata som ble liggende igjen (lukket fane midt i gjennomgangen) fjernes ved neste oppstart.
import { hentDb } from '../data/db-client'
import { opprettProsjekt } from '../core/prosjekt-kommandoer'
import { byggImporterSesjonKommando, byggLeggTilTranskripsjonKommando } from '../core/sesjon-kommandoer'
import { byggOpprettKodeKommando } from '../core/kode-kommandoer'
import { byggOpprettSegmentMedKoderKommando } from '../core/segment-kommandoer'
import { byggOpprettTemaPaPosisjonKommando } from '../core/lerret-kommandoer'
import { byggFlyttKodeTilTemaKommando, byggFlyttTemaKommando } from '../core/tema-struktur-kommandoer'
import { byggSettGruppeKommando, byggSettTaggKommando } from '../core/gruppe-kommandoer'
import { byggFremhevSegmentKommando, byggKnyttSitatTilTemaKommando, byggSettStjernemerkeKommando } from '../core/sitat-kommandoer'
import { hentSitatForSegment } from '../data/sitat-repo'
import { byggOpprettFunnKommando } from '../core/funn-kommandoer'
import { byggOpprettMemoKommando } from '../core/memo-kommandoer'
import { settAktivAnalyseId } from '../core/analyse-kontekst'
import { sikreAnalyser } from '../data/analyse-repo'
import { finnDeltakerVedKode } from '../data/deltaker-repo'
import { hentYtringerForSesjon } from '../data/sesjon-repo'
import { hentKoder } from '../data/kode-repo'
import { hentTemaer } from '../data/tema-repo'
import { PROSJEKT_TABELLER } from '../arkiv/prosjekt-tabeller'
import type { Kommando } from '../core/commands'
import type { Prosjekt, Ytring } from '../domain/types'
import type { TolketTranskripsjon } from '../import/typer'

export const DEMO_NOKKEL = 'frilegg:onboarding-demo'

export interface DemoSesjoner {
  video: string
  lyd: string
  tekst: string
}

export interface DemoProsjekt {
  prosjekt: Prosjekt
  /** Id-ene til eksempeldataene som er lagt til så langt (tomme før de er lagt til). */
  sesjoner: DemoSesjoner
}

/** Hvor mye som er bygget: 0 tomt, 1 data, 2 gruppe, 3 transkribert video, 4 koding, 5 fremhevet sitat, 6 tema, 7 kodene samlet, 8 nytt tema, 9 undertema, 10 notat, 11 funn. */
export type DemoLag = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11

/** Utfører en kommandos SQL direkte, uten å legge den i historikken. */
async function kjor(k: Kommando): Promise<void> {
  await hentDb().batch(k.gjor())
}

function transkripsjon(talere: string[], ytringer: [string, number, number, string][]): TolketTranskripsjon {
  return {
    talere,
    harTidskoder: true,
    advarsler: [],
    ytringer: ytringer.map(([taler, start, slutt, tekst]) => {
      // Ordene fordeles jevnt over utsagnet, så teksten kan lyse opp ord for ord når eksempelet spilles av.
      const ordliste = tekst.split(' ')
      const lengde = (slutt - start) / ordliste.length
      return { taler, start, slutt, tekst, ord: ordliste.map((ord, i) => ({ ord, start: start + i * lengde, slutt: start + (i + 1) * lengde, sikkerhet: 1 })) }
    }),
  }
}

const VIDEO = transkripsjon(['Intervjuer', 'P01'], [
  ['Intervjuer', 0, 3, 'Hei, takk for at du ble med i dag.'],
  ['P01', 3, 7, 'Bare hyggelig, dette blir spennende.'],
  ['Intervjuer', 7, 11, 'Hva var førsteinntrykket ditt av tjenesten?'],
  ['P01', 11, 17, 'Jeg følte meg tatt imot, og det var lett å komme i gang.'],
])

const LYD = transkripsjon(['Intervjuer', 'P02'], [
  ['Intervjuer', 0, 4, 'Hvordan opplevde du å logge inn første gang?'],
  ['P02', 4, 10, 'Det gikk greit, men jeg ønsket litt mer hjelp underveis.'],
  ['Intervjuer', 10, 14, 'Hva hadde gjort det enklere?'],
  ['P02', 14, 20, 'En kort veiledning på første side, tror jeg.'],
])

const TEKST = transkripsjon(['P03'], [
  ['P03', 0, 5, 'Notat fra samtalen: brukeren savnet en tydeligere startside.'],
  ['P03', 5, 10, 'Hun ville gjerne se hva som kom videre uten å lete.'],
])

/** En stille lydfil (WAV) med gitt lengde. Brukes som opptak i eksempeldataene, så avspillingen virker på ekte. */
export function lagStilleWav(sekunder: number): Blob {
  const antall = Math.max(1, Math.round(sekunder * 8000))
  const stille = new Uint8Array(44 + antall)
  const v = new DataView(stille.buffer)
  const skriv = (o: number, tekst: string) => [...tekst].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)))
  skriv(0, 'RIFF')
  v.setUint32(4, 36 + antall, true)
  skriv(8, 'WAVEfmt ')
  v.setUint32(16, 16, true)
  v.setUint16(20, 1, true)
  v.setUint16(22, 1, true)
  v.setUint32(24, 8000, true)
  v.setUint32(28, 8000, true)
  v.setUint16(32, 1, true)
  v.setUint16(34, 8, true)
  skriv(36, 'data')
  v.setUint32(40, antall, true)
  stille.fill(128, 44)
  return new Blob([stille], { type: 'audio/wav' })
}

/** Små eksempelfiler som vises i opplastingsdialogen (de lastes aldri opp eller importeres). */
export function lagEksempelFiler(): File[] {
  const lyd = lagStilleWav(1)
  return [
    new File([new Uint8Array([0, 0, 0, 24, 102, 116, 121, 112])], 'intervju-video.mp4', { type: 'video/mp4' }),
    new File([lyd], 'intervju-lyd.wav', { type: 'audio/wav' }),
  ]
}

// ---------------------------------------------------------------------------------------------
// Bygging i lag
// ---------------------------------------------------------------------------------------------

interface Byggetilstand {
  prosjektId: string
  lag: DemoLag
  sesjoner: DemoSesjoner
  video: Ytring[]
  kodeA: string
  kodeB: string
  segmentA: string
  sitat: string
  temaA: string
  temaB: string
}

let b: Byggetilstand | null = null
let kø: Promise<unknown> = Promise.resolve()

async function sikreAnalyseOgAktiver(prosjektId: string): Promise<void> {
  const analyser = await sikreAnalyser(prosjektId)
  settAktivAnalyseId(analyser[0].id)
}

async function lagLag(lag: DemoLag): Promise<void> {
  if (!b) return
  const prosjektId = b.prosjektId
  const dato = new Date().toISOString().slice(0, 10)
  const lagSesjon = async (kode: string, tr: TolketTranskripsjon, medie: { type: 'video' | 'lyd'; varighet: number } | null, kilde: 'opplastet' | 'skrevet') => {
    const { kommando: k, sesjonId } = await byggImporterSesjonKommando({
      prosjektId,
      deltakerKode: kode,
      dato,
      moderator: 'Intervjuer',
      guide: '',
      medie: medie ? { filsti: `onboarding/eksempel-${medie.type}.${medie.type === 'video' ? 'mp4' : 'wav'}`, hash: '', varighetSekunder: medie.varighet, type: medie.type } : null,
      transkripsjon: tr,
      kilde,
    })
    await kjor(k)
    return sesjonId
  }

  if (lag === 1) {
    // Videoen har ingen tekst ennå: det er transkriberingen som viser hvordan den kommer til.
    b.sesjoner.video = await lagSesjon('P01', transkripsjon(['P01'], []), { type: 'video', varighet: 17 }, 'opplastet')
    b.sesjoner.lyd = await lagSesjon('P02', LYD, { type: 'lyd', varighet: 20 }, 'opplastet')
    b.sesjoner.tekst = await lagSesjon('P03', TEKST, null, 'skrevet')
    const kodeInput = { definisjon: '', inklusjonskriterier: '', eksklusjonskriterier: '', ikon: null, eksempel: '' }
    const a = byggOpprettKodeKommando(prosjektId, { ...kodeInput, navn: 'Imøtekommenhet', farge: '#2563eb' })
    const k2 = byggOpprettKodeKommando(prosjektId, { ...kodeInput, navn: 'Enkel start', farge: '#16a34a' })
    await kjor(a.kommando)
    await kjor(k2.kommando)
    b.kodeA = a.kodeId
    b.kodeB = k2.kodeId
  } else if (lag === 2) {
    const deltaker = await finnDeltakerVedKode(prosjektId, 'P01')
    await kjor(byggSettGruppeKommando(prosjektId, [{ id: deltaker!.id, attributter: deltaker!.attributter }], 'Nye brukere'))
    await kjor(byggSettTaggKommando(prosjektId, [{ id: deltaker!.id, attributter: { ...deltaker!.attributter, gruppe: 'Nye brukere' } }], 'Alder', '34'))
  } else if (lag === 3) {
    const tr = await hentDb().select<{ id: string }>('SELECT id FROM transkripsjon WHERE sesjon_id = ?', [b.sesjoner.video])
    await kjor(byggLeggTilTranskripsjonKommando(prosjektId, tr[0].id, VIDEO))
    b.video = await hentYtringerForSesjon(b.sesjoner.video)
  } else if (lag === 4) {
    await kjor(byggOpprettSegmentMedKoderKommando(prosjektId, b.video[1], b.video[1].tekst, [b.kodeA]))
    await kjor(byggOpprettSegmentMedKoderKommando(prosjektId, b.video[3], b.video[3].tekst, [b.kodeB]))
    const seg = await hentDb().select<{ id: string }>('SELECT id FROM segment WHERE ytring_id_start = ?', [b.video[1].id])
    b.segmentA = seg[0].id
  } else if (lag === 5) {
    // Kan allerede være fremhevet (et steg viser stjernen på ekte), og da gjøres det ikke to ganger.
    const eksisterende = await hentSitatForSegment(b.segmentA)
    if (!eksisterende) {
      const deltaker = await finnDeltakerVedKode(prosjektId, 'P01')
      await kjor(byggFremhevSegmentKommando({ prosjektId, segmentId: b.segmentA, deltakerId: deltaker!.id, tekst: b.video[1].tekst, nyeTemaIder: [] }))
    } else if (!eksisterende.stjernemerket) {
      await kjor(byggSettStjernemerkeKommando(prosjektId, eksisterende, true))
    }
    b.sitat = (await hentDb().select<{ id: string }>('SELECT id FROM sitat WHERE segment_id = ?', [b.segmentA]))[0].id
  } else if (lag === 6) {
    const koder = await hentKoder(prosjektId)
    const tema = byggOpprettTemaPaPosisjonKommando(prosjektId, 'Åpenhet', koder.filter((k) => k.id === b!.kodeA), { x: 460, y: 40 })
    await kjor(tema.kommando)
    b.temaA = tema.temaId
    await kjor(byggKnyttSitatTilTemaKommando(prosjektId, b.sitat, b.temaA))
  } else if (lag === 7) {
    const kode = (await hentKoder(prosjektId)).find((k) => k.id === b!.kodeB)!
    await kjor(byggFlyttKodeTilTemaKommando(prosjektId, kode, b.temaA))
  } else if (lag === 8) {
    const tema = byggOpprettTemaPaPosisjonKommando(prosjektId, 'Førsteinntrykk', [], { x: 900, y: 320 })
    await kjor(tema.kommando)
    b.temaB = tema.temaId
  } else if (lag === 9) {
    const objekt = (await hentTemaer(prosjektId)).find((x) => x.id === b!.temaB)!
    await kjor(byggFlyttTemaKommando(prosjektId, objekt, b.temaA))
  } else if (lag === 10) {
    await kjor(byggOpprettMemoKommando(prosjektId, { objektType: 'lerret', objektId: null, tekst: 'Sjekk dette mot intervjuguiden.', forfatter: 'Du', posisjonX: 60, posisjonY: 60 }).kommando)
  } else if (lag === 11) {
    await kjor(
      byggOpprettFunnKommando(
        prosjektId,
        { tittel: 'Åpenhet gir tillit', innsikt: 'Deltakerne følte seg tatt imot og kom raskt i gang.', kategori: 'Førsteinntrykk', prioritet: 'middels', anbefalinger: [{ tittel: 'Hils på alle', beskrivelse: 'Ta imot deltakerne ved ankomst, så de føler seg velkomne.' }] },
        [b.temaA],
        [b.sitat],
      ).kommando,
    )
  }
  b.lag = lag
}

/** Sletter alt i eksempelprosjektet unntatt selve prosjektet, og lager analysen på nytt. */
async function tomEksempel(prosjektId: string): Promise<void> {
  const db = hentDb()
  for (const def of [...PROSJEKT_TABELLER].reverse()) {
    // Analyseversjonen beholdes: får den ny id, tegnes hele analysefanen opp på nytt (og vinduer og felt som er åpne forsvinner).
    if (def.tabell === 'prosjekt' || def.tabell === 'analyse') continue
    const slettSql = def.hentSql.replace(/^SELECT \* FROM (\w+)/, 'DELETE FROM $1')
    await db.exec(slettSql, new Array(def.antallProsjektIdParametre).fill(prosjektId))
  }
  await sikreAnalyseOgAktiver(prosjektId)
}

export async function opprettDemoProsjekt(): Promise<DemoProsjekt> {
  const { kommando, prosjekt } = opprettProsjekt('Eksempeldata')
  await kjor(kommando)
  localStorage.setItem(DEMO_NOKKEL, prosjekt.id)
  await sikreAnalyseOgAktiver(prosjekt.id)
  b = { prosjektId: prosjekt.id, lag: 0, sesjoner: { video: '', lyd: '', tekst: '' }, video: [], kodeA: '', kodeB: '', segmentA: '', sitat: '', temaA: '', temaB: '' }
  return { prosjekt, sesjoner: { ...b.sesjoner } }
}

/** Teller hver gang dataene faktisk er endret, så de som viser dem kan se om de henger etter (f.eks. etter et avbrutt steg). */
let versjon = 0

/** Bygger eksempeldataene opp (eller ned) til ønsket lag. Kallene settes i kø, så raske trykk ikke krasjer. */
export function settDemoLag(onsket: DemoLag, paaNytt = false): Promise<{ sesjoner: DemoSesjoner; endret: boolean; versjon: number }> {
  const jobb = kø.then(async () => {
    if (!b) return { sesjoner: { video: '', lyd: '', tekst: '' }, endret: false, versjon }
    const forrige = b.lag
    if (onsket < b.lag || paaNytt) {
      const prosjektId = b.prosjektId
      await tomEksempel(prosjektId)
      versjon++
      b = { ...b, lag: 0, sesjoner: { video: '', lyd: '', tekst: '' } }
    }
    while (b.lag < onsket) {
      await lagLag((b.lag + 1) as DemoLag)
      versjon++
    }
    return { sesjoner: { ...b.sesjoner }, endret: b.lag !== forrige, versjon }
  })
  kø = jobb.catch(() => undefined)
  return jobb
}

/** Sletter alt som hører til eksempelprosjektet. */
export async function fjernDemoProsjekt(prosjektId: string): Promise<void> {
  await kø.catch(() => undefined)
  const db = hentDb()
  for (const def of [...PROSJEKT_TABELLER].reverse()) {
    if (def.tabell === 'prosjekt') continue
    const slettSql = def.hentSql.replace(/^SELECT \* FROM (\w+)/, 'DELETE FROM $1')
    await db.exec(slettSql, new Array(def.antallProsjektIdParametre).fill(prosjektId))
  }
  await db.exec('DELETE FROM prosjekt WHERE id = ?', [prosjektId])
  if (localStorage.getItem(DEMO_NOKKEL) === prosjektId) localStorage.removeItem(DEMO_NOKKEL)
  b = null
}

/** Fjerner eksempeldata som ble liggende igjen (f.eks. fanen ble lukket midt i gjennomgangen). */
export async function ryddOppDemo(): Promise<void> {
  const id = localStorage.getItem(DEMO_NOKKEL)
  if (id) await fjernDemoProsjekt(id)
}
