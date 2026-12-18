// Fortløpende kopi av et prosjekt til en mappe på maskinen (og gjenoppretting fra den). Mappen har samme innhold som
// zip-arkivet (manifest.json og data/*.json), men som vanlige filer, og med opptakene og transkripsjonene delt i media/lydfiler, media/videofiler og media/tekstfiler:
//   <valgt mappe>/<prosjektnavn>/manifest.json, LESMEG.txt, data/*.json, media/lydfiler/<fil>, media/videofiler/<fil>, media/tekstfiler/<transkripsjon>
// Det skrives bare det som er endret siden sist, og mediefiler kopieres bare én gang.
import { hentProsjekt } from '../data/prosjekt-repo'
import { PROSJEKT_TABELLER, hentTabellRader, type RaRad } from './prosjekt-tabeller'
import { byggManifest, type ProsjektManifest } from './prosjekt-manifest'
import { lastMedieBlob, MedieMangler, opprettSkrivbarForFilsti } from '../import/medielagring'
import { skrivInnProsjekt, LatIdKart, oversettFilsti, type ImportModus, type ImportResultat } from './prosjekt-zip-import'
import type { MappeKobling } from '../lagring/mappe-lager'
import { eldreMappeStier, mappeStier } from '../lagring/medie-sti'
import { byggTekstfiler } from './tekstfiler'

type Katalog = FileSystemDirectoryHandle
type KatalogMedInnhold = Katalog & { values(): AsyncIterable<FileSystemHandle> }

/** Det som er skrevet til mappen i denne økten, så uendrede filer ikke skrives om igjen. */
export interface SpeilTilstand {
  sisteTekst: Map<string, string>
  kopierteMedier: Set<string>
}

export function nySpeilTilstand(): SpeilTilstand {
  return { sisteTekst: new Map(), kopierteMedier: new Set() }
}

function trygtNavn(navn: string): string {
  const ren = navn.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '-').replace(/\s+/g, ' ').trim().replace(/^\.+/, '')
  return ren.slice(0, 80) || 'Prosjekt'
}

async function undermappe(rot: Katalog, deler: string[], opprett: boolean): Promise<Katalog | null> {
  let k = rot
  for (const del of deler) {
    try {
      k = await k.getDirectoryHandle(del, { create: opprett })
    } catch (feil) {
      if (!opprett && feil instanceof DOMException && feil.name === 'NotFoundError') return null
      throw feil
    }
  }
  return k
}

async function lesTekst(rot: Katalog, sti: string): Promise<string | null> {
  const deler = sti.split('/')
  const filnavn = deler.pop()!
  const katalog = await undermappe(rot, deler, false)
  if (!katalog) return null
  try {
    return await (await (await katalog.getFileHandle(filnavn)).getFile()).text()
  } catch (feil) {
    if (feil instanceof DOMException && feil.name === 'NotFoundError') return null
    throw feil
  }
}

async function skrivFil(rot: Katalog, sti: string, innhold: string | Blob): Promise<void> {
  const deler = sti.split('/')
  const filnavn = deler.pop()!
  const katalog = (await undermappe(rot, deler, true))!
  const skriver = await (await katalog.getFileHandle(filnavn, { create: true })).createWritable()
  if (typeof innhold === 'string') await skriver.write(innhold)
  else await innhold.stream().pipeTo(skriver)
  // pipeTo lukker skriveren selv; write() gjør ikke det.
  if (typeof innhold === 'string') await skriver.close()
}

/** Velger mappenavnet for et nytt prosjekt: prosjektnavnet, med en kort id bak hvis mappen allerede hører til et annet prosjekt. */
export async function velgUndermappenavn(rot: Katalog, prosjektNavn: string, prosjektId: string): Promise<string> {
  const grunn = trygtNavn(prosjektNavn)
  const eksisterende = await lesTekst(rot, `${grunn}/manifest.json`).catch(() => null)
  if (!eksisterende) return grunn
  try {
    if ((JSON.parse(eksisterende) as ProsjektManifest).prosjektId === prosjektId) return grunn
  } catch {
    /* ugyldig manifest: behandles som en annen mappe */
  }
  return `${grunn}-${prosjektId.slice(0, 6)}`
}

function lesmeg(navn: string): string {
  return `Frilegg – prosjektmappe
=======================

Denne mappen er en fortløpende kopi av prosjektet «${navn}» som Frilegg lagrer mens du jobber.
Du trenger ikke åpne filene selv. Slik henter du prosjektet tilbake (for eksempel på en ny maskin):

1. Åpne Frilegg i Chrome, Edge eller Opera.
2. Velg «Åpne fra mappe» i prosjektoversikten.
3. Velg denne mappen.

Innhold:
- manifest.json     versjoner og filliste med kontrollsum
- data/             all data som JSON
- media/lydfiler/   lydopptak som er lagt til i prosjektet
- media/videofiler/ videoopptak som er lagt til i prosjektet
- media/tekstfiler/ transkripsjonene (oppdatert hver gang du endrer teksten)

Ikke endre eller slett filene mens Frilegg er i bruk.
`
}

export interface SpeilResultat {
  skrevetFiler: number
  kopierteMedier: number
}

/** Kopierer prosjektet til mappen. Kast ved feil (for eksempel mistet tillatelse). */
export async function speilProsjekt(prosjektId: string, kobling: MappeKobling, tilstand: SpeilTilstand): Promise<SpeilResultat> {
  const prosjekt = await hentProsjekt(prosjektId)
  if (!prosjekt) throw new Error(`Fant ikke prosjekt ${prosjektId}`)
  const mal = kobling.undermappe ? (await undermappe(kobling.rot, [kobling.undermappe], true))! : kobling.rot

  // Sikring mot å skrive over et annet prosjekt: mappen må være tom eller allerede høre til dette prosjektet.
  const eksisterende = await lesManifest(mal)
  if (eksisterende && eksisterende.prosjektId !== prosjektId) throw new MappeTilhorerAnnetProsjekt(eksisterende.prosjektNavn)

  const tabeller: Record<string, RaRad[]> = {}
  for (const def of PROSJEKT_TABELLER) tabeller[def.tabell] = await hentTabellRader(def, prosjektId)
  const medier = (tabeller.medie as unknown as { filsti: string; hash: string; type: string; opprettet: string }[]) ?? []
  const stier = mappeStier(medier)

  let skrevetFiler = 0
  const skrivEndret = async (sti: string, tekst: string) => {
    if (tilstand.sisteTekst.get(sti) === tekst) return
    await skrivFil(mal, sti, tekst)
    tilstand.sisteTekst.set(sti, tekst)
    skrevetFiler++
  }

  // Dataene først, så en feil under kopiering av store mediefiler ikke hindrer at selve prosjektet er lagret.
  for (const def of PROSJEKT_TABELLER) await skrivEndret(`data/${def.tabell}.json`, JSON.stringify(tabeller[def.tabell] ?? []))
  const manifest = byggManifest({ prosjektId, prosjektNavn: prosjekt.navn, medMediefiler: true, filer: medier.map((m) => ({ sti: m.filsti, hash: m.hash })) })
  // Tidspunktet endres hver gang; det sammenlignes derfor ikke ved siden av resten.
  const manifestTekst = JSON.stringify(manifest, null, 2)
  const manifestUtenTid = JSON.stringify({ ...manifest, eksportertDato: '' })
  if (tilstand.sisteTekst.get('manifest.json#') !== manifestUtenTid) {
    await skrivFil(mal, 'manifest.json', manifestTekst)
    tilstand.sisteTekst.set('manifest.json#', manifestUtenTid)
    skrevetFiler++
  }
  await skrivEndret('LESMEG.txt', lesmeg(prosjekt.navn))

  let kopierteMedier = 0
  let allePaaPlass = true
  for (const m of medier) {
    const mappesti = stier.get(m.filsti)!
    if (tilstand.kopierteMedier.has(mappesti)) continue
    let blob: Blob
    try {
      blob = await lastMedieBlob(m.filsti)
    } catch (feil) {
      if (feil instanceof MedieMangler) {
        allePaaPlass = false
        continue
      }
      throw feil
    }
    const deler = mappesti.split('/')
    const filnavn = deler.pop()!
    const katalog = await undermappe(mal, deler, true)
    let finnesAlt = false
    try {
      finnesAlt = (await (await katalog!.getFileHandle(filnavn)).getFile()).size === blob.size
    } catch {
      finnesAlt = false
    }
    if (!finnesAlt) {
      await skrivFil(mal, mappesti, blob)
      kopierteMedier++
    }
    tilstand.kopierteMedier.add(mappesti)
  }
  // Transkripsjonene som tekstfiler, oppdatert hver gang teksten er endret. Filer som ikke lenger hører til (slettet intervju, ny deltakerkode) fjernes.
  const tekstfiler = byggTekstfiler(tabeller)
  for (const f of tekstfiler) await skrivEndret(f.sti, f.innhold)
  const forventet = new Set(tekstfiler.map((f) => f.sti.split('/').pop()!))
  const tekstmappe = await undermappe(mal, ['media', 'tekstfiler'], false)
  if (tekstmappe) {
    for await (const h of (tekstmappe as KatalogMedInnhold).values()) {
      if (h.kind === 'file' && /\.(vtt|txt)$/i.test(h.name) && !forventet.has(h.name)) {
        await tekstmappe.removeEntry(h.name).catch(() => undefined)
        tilstand.sisteTekst.delete(`media/tekstfiler/${h.name}`)
      }
    }
  }

  // Eldre mapper hadde opptakene under media/originaler/<id>/ (og en kort tid media/lyd og media/video). Når alle ligger på de nye stedene, fjernes de gamle kopiene.
  if (allePaaPlass) {
    const media = await undermappe(mal, ['media'], false)
    for (const gammel of ['originaler', 'lyd', 'video']) await media?.removeEntry(gammel, { recursive: true }).catch(() => undefined)
  }
  return { skrevetFiler, kopierteMedier }
}

/** Fjerner Frilegg-filene til et annet prosjekt fra en mappe (manifest, data og medier), så et nytt prosjekt kan lagres der. Andre filer røres ikke. */
export async function ryddProsjektmappe(k: Katalog): Promise<void> {
  for (const navn of ['manifest.json', 'LESMEG.txt']) await k.removeEntry(navn).catch(() => undefined)
  for (const navn of ['data', 'media']) await k.removeEntry(navn, { recursive: true }).catch(() => undefined)
}

/** Manifestet i en mappe som hører til et Frilegg-prosjekt, eller null (ingen manifest, eller ikke et Frilegg-manifest). */
export async function lesManifest(k: Katalog): Promise<ProsjektManifest | null> {
  const tekst = await lesTekst(k, 'manifest.json')
  if (!tekst) return null
  try {
    const m = JSON.parse(tekst) as ProsjektManifest
    return typeof m.prosjektId === 'string' ? m : null
  } catch {
    return null
  }
}

/** Mappen hører til et annet prosjekt enn det som skulle lagres i den: ingenting skrives. */
export class MappeTilhorerAnnetProsjekt extends Error {
  annetNavn: string
  constructor(annetNavn: string) {
    super(`Mappen hører til prosjektet «${annetNavn}»`)
    this.annetNavn = annetNavn
  }
}

/** Mapper (valgt mappe eller direkte undermapper) som ser ut som Frilegg-prosjekter. */
export async function finnProsjektmapper(valgt: Katalog): Promise<{ mappe: Katalog; manifest: ProsjektManifest }[]> {
  const les = lesManifest
  const selv = await les(valgt)
  if (selv) return [{ mappe: valgt, manifest: selv }]
  const funnet: { mappe: Katalog; manifest: ProsjektManifest }[] = []
  for await (const h of (valgt as KatalogMedInnhold).values()) {
    if (h.kind !== 'directory') continue
    const m = await les(h as Katalog)
    if (m) funnet.push({ mappe: h as Katalog, manifest: m })
  }
  return funnet
}

async function lesFraMappe(mappe: Katalog, sti: string): Promise<File | null> {
  const deler = sti.split('/')
  const filnavn = deler.pop()!
  const katalog = await undermappe(mappe, deler, false)
  if (!katalog) return null
  try {
    return await (await katalog.getFileHandle(filnavn)).getFile()
  } catch (feil) {
    if (feil instanceof DOMException && feil.name === 'NotFoundError') return null
    throw feil
  }
}

/** Kopierer opptakene fra mappen tilbake til nettleserens lagring. De ligger i media/lydfiler og media/videofiler (eldre mapper: media/lyd, media/video eller media/originaler). */
async function kopierMedierFraMappe(mappe: Katalog, medier: { filsti: string; type: string; opprettet: string }[], kart: Map<string, string> | null, onFremdrift?: (s: string) => void): Promise<void> {
  const stier = mappeStier(medier)
  for (const m of medier) {
    const ny = stier.get(m.filsti)!
    let fil = await lesFraMappe(mappe, ny)
    for (const eldre of eldreMappeStier(ny, m.filsti)) fil = fil ?? (await lesFraMappe(mappe, eldre))
    if (!fil) continue
    const malSti = kart ? oversettFilsti(m.filsti, kart) : m.filsti
    onFremdrift?.(`Gjenoppretter mediefil ${malSti} …`)
    const skrivbar = await opprettSkrivbarForFilsti(malSti)
    await fil.stream().pipeTo(skrivbar as unknown as WritableStream)
  }
}

/** Henter et prosjekt tilbake fra en mappe laget av `speilProsjekt`. */
export async function importerProsjektFraMappe(mappe: Katalog, modus: ImportModus, onFremdrift?: (status: string) => void): Promise<ImportResultat> {
  onFremdrift?.('Leser mappen …')
  const manifestTekst = await lesTekst(mappe, 'manifest.json')
  if (!manifestTekst) throw new Error('Fant ikke manifest.json i mappen — dette ser ikke ut som en Frilegg-prosjektmappe.')
  const manifest = JSON.parse(manifestTekst) as ProsjektManifest
  const tabellData: Record<string, RaRad[]> = {}
  for (const def of PROSJEKT_TABELLER) {
    const tekst = await lesTekst(mappe, `data/${def.tabell}.json`)
    tabellData[def.tabell] = tekst ? (JSON.parse(tekst) as RaRad[]) : []
  }
  const kart: Map<string, string> = modus === 'kopi' ? new LatIdKart() : new Map()
  await kopierMedierFraMappe(mappe, (tabellData.medie ?? []) as unknown as { filsti: string; type: string; opprettet: string }[], modus === 'kopi' ? kart : null, onFremdrift)
  return skrivInnProsjekt(manifest, tabellData, modus, kart, [], onFremdrift)
}
