// Eksport av det visuelle tematiske kartet (klyngevisningen) som
// SVG/PNG/PDF. Bygget direkte fra temaenes/memoenes lagrede posisjon —
// ingen DOM-skjermbilde (html2canvas e.l.), så eksporten blir identisk
// uansett hvor i lerretet brukeren har zoomet/panorert.
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { jsPDF } from 'jspdf'
import { HashtagIcon, HexagonGridIcon, StarFillIcon } from '@navikt/aksel-icons'
import { t } from '../i18n'
import { finnIkon, type IkonKomponent } from '../components/ikonvalg-data'
import type { Kode, Memo, Tema } from '../domain/types'
import { notatfarge } from '../kart/notatfarger'
import { STATUSIKON } from '../kart/status-ikon'
import { standardKodePosisjon } from '../lerret/oppsett'

const MARG = 48
const TEMA_BREDDE = 290
const KODE_BREDDE = 260
const NOTAT_BREDDE = 200
const STJERNE = '#b7791f'
const SKRIFT = 'Inter, Helvetica, Arial, sans-serif'

export interface LerretUtdrag {
  /** Id-en til det kodede utdraget (så samme utdrag ikke telles to ganger i et tema). */
  id?: string
  tekst: string
  /** Sitatet er fremhevet (stjernemerket); da vises en stjerne ved det på kartet. */
  fremhevet?: boolean
  /** Hvem som sa det, slik det står på lerretet: deltakerkode, gruppe og demografi («P01, Brukere, Alder: 34»). */
  kilde: string
}

export interface LerretData {
  temaer: Tema[]
  koder: Kode[]
  memoer: Memo[]
  /** De kodede utdragene per kode (som vises på kortene på lerretet). */
  utdragPerKode: Map<string, LerretUtdrag[]>
  /** Antall sitater per tema. */
  antallSitaterPerTema?: Map<string, number>
  /** Antall fremhevede sitater per tema (merkelappen «N fremhevet»). */
  antallFremhevedePerTema?: Map<string, number>
  /** Antall notater festet til hvert tema. */
  antallNotaterPerTema?: Map<string, number>
}

function escapeXml(tekst: string): string {
  return tekst.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

let malekontekst: CanvasRenderingContext2D | null | undefined
/** Tekstbredde i piksler. Bruker canvas når det finnes, ellers et grovt anslag (f.eks. i tester). */
function bredde(tekst: string, px: number, fet = false): number {
  if (malekontekst === undefined) {
    try {
      malekontekst = typeof document !== 'undefined' ? document.createElement('canvas').getContext('2d') : null
    } catch {
      malekontekst = null
    }
  }
  if (malekontekst) {
    malekontekst.font = `${fet ? '700' : '400'} ${px}px ${SKRIFT}`
    return malekontekst.measureText(tekst).width
  }
  return tekst.length * px * (fet ? 0.58 : 0.54)
}

/** Bryter tekst i linjer som får plass i `maks` piksler. */
export function brytTekst(tekst: string, maks: number, px: number, fet = false, maksLinjer = Infinity): string[] {
  const ord = tekst.replace(/\s+/g, ' ').trim().split(' ').filter(Boolean)
  const linjer: string[] = []
  let gjeldende = ''
  for (const o of ord) {
    const kandidat = gjeldende ? `${gjeldende} ${o}` : o
    if (bredde(kandidat, px, fet) <= maks || !gjeldende) gjeldende = kandidat
    else {
      linjer.push(gjeldende)
      gjeldende = o
    }
  }
  if (gjeldende) linjer.push(gjeldende)
  if (linjer.length > maksLinjer) {
    const kuttet = linjer.slice(0, maksLinjer)
    kuttet[maksLinjer - 1] = `${kuttet[maksLinjer - 1].replace(/[\s.,;:]+$/, '')}…`
    return kuttet
  }
  return linjer
}

interface Tegning {
  svg: string
  x: number
  y: number
  b: number
  h: number
}

function tekstLinjer(linjer: string[], x: number, y: number, px: number, farge: string, opts: { fet?: boolean; kursiv?: boolean } = {}): string {
  return linjer
    .map((l, i) => `<text x="${x}" y="${y + i * px * 1.4}" font-family="${SKRIFT}" font-size="${px}" ${opts.fet ? 'font-weight="700"' : ''} ${opts.kursiv ? 'font-style="italic"' : ''} fill="${farge}">${escapeXml(l)}</text>`)
    .join('')
}

// ---- Ikoner og små elementer, tegnet som på lerretet --------------------------------------------------------

const TEKST = '#1f2937'
const DEMPET = '#4b5563'
const KANT = '#d5d9e0'
const AKSENT = '#0B6259'
const NEUTRAL_BAKGRUNN = '#eceff3'
const INFO_BAKGRUNN = '#dbe9f7'
const INFO_TEKST = '#1e4a7a'

/** Et Aksel-ikon som innebygd SVG på gitt sted og størrelse (samme ikoner som på lerretet). */
function ikon(Komponent: IkonKomponent | typeof HexagonGridIcon, x: number, y: number, storrelse: number, farge: string): string {
  return renderToStaticMarkup(createElement(Komponent, { x, y, width: storrelse, height: storrelse, color: farge, 'aria-hidden': true } as never))
}

/** Kodens merke: avrundet firkant i kodens farge med # eller kodens eget ikon, som overalt i appen. */
function kodemerke(x: number, y: number, farge: string, kodeIkon: string | null, stor = false): string {
  const bokstorrelse = stor ? 26 : 20
  const ikonstorrelse = stor ? 18 : 14
  let inni: string
  const valgt = finnIkon(kodeIkon)
  if (valgt) inni = ikon(valgt, x + (bokstorrelse - ikonstorrelse) / 2, y + (bokstorrelse - ikonstorrelse) / 2, ikonstorrelse, '#ffffff')
  else if (kodeIkon) inni = `<text x="${x + bokstorrelse / 2}" y="${y + bokstorrelse / 2 + 5}" text-anchor="middle" font-family="${SKRIFT}" font-size="${ikonstorrelse}" fill="#ffffff">${escapeXml(kodeIkon)}</text>`
  else inni = ikon(HashtagIcon, x + (bokstorrelse - ikonstorrelse) / 2, y + (bokstorrelse - ikonstorrelse) / 2, ikonstorrelse, '#ffffff')
  return `<rect x="${x}" y="${y}" width="${bokstorrelse}" height="${bokstorrelse}" rx="${(bokstorrelse * 0.22).toFixed(1)}" fill="${farge}"/>${inni}`
}

/** En merkelapp (som «3 sitater» eller statusen), med bredde etter teksten. */
function merkelapp(tekst: string, x: number, y: number, type: 'neutral' | 'info', ikonet?: IkonKomponent | typeof HexagonGridIcon | null, stiplet = false): { svg: string; b: number } {
  const plassTilIkon = ikonet ? 18 : 0
  const b = Math.ceil(bredde(tekst, 12, true)) + 16 + plassTilIkon
  const bakgrunn = type === 'info' ? INFO_BAKGRUNN : NEUTRAL_BAKGRUNN
  const farge = type === 'info' ? INFO_TEKST : TEKST
  return {
    svg: `<rect x="${x}" y="${y}" width="${b}" height="24" rx="6" fill="${bakgrunn}"${stiplet ? ` stroke="${farge}" stroke-width="1.5" stroke-dasharray="4 3"` : ''}/>${ikonet ? ikon(ikonet, x + 7, y + 6, 12, farge) : ''}${tekstLinjer([tekst], x + 8 + plassTilIkon, y + 16, 12, farge, { fet: true })}`,
    b,
  }
}

/** De kodede utdragene med strek i kortets farge, og hvem som sa det (deltakerkode, gruppe og demografi), som på lerretet. */
function utdragSvg(utdrag: LerretUtdrag[], antall: number, x: number, y: number, maks: number, farge: string): { svg: string; hoyde: number } {
  let svg = ''
  let dy = 0
  for (const u of utdrag.slice(0, antall)) {
    const linjer = brytTekst(`«${u.tekst}»`, maks - 13, 13, false, 4)
    const kilde = brytTekst(u.kilde, maks - 13, 12, false, 3)
    const hoyde = linjer.length * 18 + kilde.length * 17 + 4
    svg += `<rect x="${x}" y="${y + dy}" width="3" height="${hoyde}" fill="${farge}"/>`
    svg += tekstLinjer(linjer, x + 13, y + dy + 13, 13, TEKST)
    // Fremhevede sitater har stjerne foran kilden, som stjernen på lerretet.
    if (u.fremhevet) svg += ikon(StarFillIcon, x + 13, y + dy + linjer.length * 18 + 1, 14, STJERNE)
    svg += tekstLinjer(kilde, x + 13 + (u.fremhevet ? 18 : 0), y + dy + linjer.length * 18 + 12, 12, DEMPET)
    dy += hoyde + 8
  }
  return { svg, hoyde: Math.max(0, dy - 8) }
}

/** Rammen sier statusen, som på lerretet: korte streker (initielt), lange streker (under revisjon), hel (endelig og forkastet). */
const RAMMEMONSTER: Record<string, string> = {
  initielt: ' stroke-dasharray="5 5"',
  under_revisjon: ' stroke-dasharray="16 5"',
  endelig: '',
  forkastet: '',
}

function temakort(tema: Tema, data: LerretData, overordnet: Tema | undefined, valg: LerretValg): Tegning {
  const x = tema.posisjonX
  const y = tema.posisjonY
  const farge = tema.farge || AKSENT
  const indre = TEMA_BREDDE - 32 - 4
  const gap = 12
  let dy = 18
  let svg = ''
  // Ikon og navn
  const statusMerke = merkelapp(t.koding.temaStatus[tema.status], 0, 0, 'info', STATUSIKON[tema.status], tema.status === 'initielt')
  const tittel = brytTekst(tema.navn, indre - 30 - statusMerke.b - 8, 17, true, 3)
  const toppHoyde = Math.max(22, tittel.length * 24 - 2)
  const temaIkon = finnIkon(tema.ikon)
  svg += ikon(temaIkon ?? HexagonGridIcon, x + 18, y + dy + (toppHoyde - 22) / 2, 22, farge)
  svg += tekstLinjer(tittel, x + 18 + 30, y + dy + 18 + (toppHoyde - tittel.length * 24 + 2) / 2, 17, TEKST, { fet: true })
  // Statusen øverst til høyre, som på lerretet.
  svg += merkelapp(t.koding.temaStatus[tema.status], x + TEMA_BREDDE - 18 - 2 - statusMerke.b, y + dy + (toppHoyde - 24) / 2, 'info', STATUSIKON[tema.status], tema.status === 'initielt').svg
  dy += toppHoyde
  if (overordnet) {
    svg += tekstLinjer([`Undertema av «${overordnet.navn}»`], x + 18, y + dy + 14, 12, DEMPET)
    dy += 18
  }
  dy += gap

  // Koder som merkelapper med kodens merke
  const koder = data.koder.filter((k) => k.temaId === tema.id)
  if (koder.length === 0) {
    // Ingen plassholder («Dra koder hit»): kartet er et bilde, og kan ikke tas imot koder.
    dy -= gap
  } else {
    let kx = 0
    let ky = dy
    for (const k of koder) {
      const navn = brytTekst(k.navn, indre - 50, 13, false, 1)[0] ?? ''
      const bb = Math.ceil(bredde(navn, 13)) + 6 + 20 + 8 + 14
      if (kx > 0 && kx + bb > indre) {
        kx = 0
        ky += 32 + 12
      }
      svg += `<rect x="${x + 18 + kx}" y="${y + ky}" width="${bb}" height="32" rx="16" fill="#ffffff" stroke="${KANT}"/>`
      svg += kodemerke(x + 18 + kx + 6, y + ky + 6, k.farge, k.ikon)
      svg += tekstLinjer([navn], x + 18 + kx + 34, y + ky + 20, 13, TEKST)
      kx += bb + 12
    }
    dy = ky + 32
  }
  dy += gap

  // Tellinger og status
  const alleUtdrag = [...new Map(koder.flatMap((k) => data.utdragPerKode.get(k.id) ?? []).map((u, i) => [u.id ?? `u${i}${u.tekst}`, u] as const)).values()]
  const fremhevede = data.antallFremhevedePerTema?.get(tema.id) ?? 0
  const notater = data.antallNotaterPerTema?.get(tema.id) ?? 0
  const merker: { tekst: string; type: 'neutral' | 'info' }[] = [{ tekst: t.lerret.temaKort.utdrag(alleUtdrag.length), type: 'neutral' }]
  if (fremhevede > 0) merker.push({ tekst: t.lerret.temaKort.sitater(fremhevede), type: 'neutral' })
  if (notater > 0) merker.push({ tekst: t.lerret.temaKort.notater(notater), type: 'neutral' })
  let mx = 0
  let my = dy
  for (const m of merker) {
    const mk = merkelapp(m.tekst, 0, 0, m.type)
    if (mx > 0 && mx + mk.b > indre) {
      mx = 0
      my += 30
    }
    const p = merkelapp(m.tekst, x + 18 + mx, y + my, m.type)
    svg += p.svg
    mx += p.b + 6
  }
  dy = my + 24

  // Sitatene vises bare når de er valgt med (alle, ikke bare ett), og uten knapper som «Vis alle»: kartet er et bilde.
  if (valg.medSitater && alleUtdrag.length > 0) {
    dy += gap
    const u = utdragSvg(alleUtdrag, alleUtdrag.length, x + 18, y + dy, indre, farge)
    svg += u.svg
    dy += u.hoyde
  }
  const h = dy + 18
  // Hvit bunn under, så linjene til undertemaene ikke skinner gjennom kortet.
  const kort = `<rect x="${x}" y="${y}" width="${TEMA_BREDDE}" height="${h}" rx="12" fill="#ffffff"/><rect x="${x}" y="${y}" width="${TEMA_BREDDE}" height="${h}" rx="12" fill="${tema.farge ? `${farge}14` : '#e9f3f1'}" stroke="${farge}" stroke-width="2"${RAMMEMONSTER[tema.status]}/>`
  // Forkastede temaer er nedtonet (og grå), som på lerretet.
  const innhold = kort + svg
  return { svg: tema.status === 'forkastet' ? `<g opacity="0.5" style="filter: grayscale(1)">${innhold}</g>` : innhold, x, y, b: TEMA_BREDDE, h }
}

function kodekort(kode: Kode, data: LerretData, x: number, y: number, valg: LerretValg): Tegning {
  const pad = 12
  const venstre = x + 6 + pad
  const indre = KODE_BREDDE - 6 - pad * 2
  let svg = ''
  const navn = brytTekst(kode.navn, indre - 34, 16, true, 3)
  const toppHoyde = Math.max(26, navn.length * 22)
  svg += kodemerke(venstre, y + pad + (toppHoyde - 26) / 2, kode.farge, kode.ikon, true)
  svg += tekstLinjer(navn, venstre + 34, y + pad + 17 + (toppHoyde - navn.length * 22) / 2, 16, TEKST, { fet: true })
  let dy = pad + toppHoyde + 8
  if (kode.eksempel) {
    const eks = brytTekst(`«${kode.eksempel}»`, indre, 13, false, 2)
    svg += tekstLinjer(eks, venstre, y + dy + 12, 13, DEMPET)
    dy += eks.length * 18 + 8
  }
  const utdrag = data.utdragPerKode.get(kode.id) ?? []
  if (valg.medSitater && utdrag.length > 0) {
    const u = utdragSvg(utdrag, utdrag.length, venstre, y + dy, indre, kode.farge)
    svg += u.svg
    dy += u.hoyde + 8
  }
  const mk = merkelapp(t.lerret.kodeKort.utdrag(utdrag.length), venstre, y + dy, 'neutral')
  svg += mk.svg
  dy += 24
  const h = dy + pad
  const klipp = `klipp-${kode.id.replace(/[^a-zA-Z0-9_-]/g, '')}`
  const kort = `<clipPath id="${klipp}"><rect x="${x}" y="${y}" width="${KODE_BREDDE}" height="${h}" rx="12"/></clipPath><rect x="${x}" y="${y}" width="${KODE_BREDDE}" height="${h}" rx="12" fill="#ffffff"/><rect x="${x}" y="${y}" width="6" height="${h}" fill="${kode.farge}" clip-path="url(#${klipp})"/><rect x="${x + 0.5}" y="${y + 0.5}" width="${KODE_BREDDE - 1}" height="${h - 1}" rx="11.5" fill="none" stroke="${KANT}"/>`
  return { svg: kort + svg, x, y, b: KODE_BREDDE, h }
}

function notatkort(memo: Memo, x: number, y: number): Tegning {
  const f = notatfarge(memo.farge)
  const linjer = brytTekst(memo.tekst || 'Tomt notat', NOTAT_BREDDE - 24, 13, false, 12)
  const h = Math.max(70, linjer.length * 18 + 30)
  const svg =
    `<rect x="${x}" y="${y}" width="${NOTAT_BREDDE}" height="${h}" rx="8" fill="${f.bakgrunn}" stroke="${f.kant}"/>` + tekstLinjer(linjer, x + 12, y + 24, 13, TEKST)
  return { svg, x, y, b: NOTAT_BREDDE, h }
}

/**
 * Bygger hele lerretet som et frittstående SVG-dokument: temaer med koder og
 * utdrag, frie koder, notater i sin farge og linjene mellom tema og undertema —
 * på lagret posisjon, så kartet ser ut som lerretet, uansett hvor det er zoomet.
 */
export interface LerretValg {
  /** Ta med sitatene som vises på temaene og kodene (alle), ellers bare antallet. */
  medSitater?: boolean
}

export interface Boks {
  nokkel: string
  x: number
  y: number
  b: number
  h: number
}

/**
 * Flytter kort nedover til de ikke overlapper (med litt luft imellom). Kortene kan bli høyere enn på lerretet (f.eks. med alle sitatene),
 * og ville ellers lagt seg oppå naboene under seg. Gir bare de som er flyttet.
 */
export function fjernOverlapp(bokser: Boks[], luft = 24): Map<string, { x: number; y: number }> {
  const sortert = bokser.map((b) => ({ ...b })).sort((a, b) => a.y - b.y || a.x - b.x)
  const plassert: Boks[] = []
  const flyttet = new Map<string, { x: number; y: number }>()
  for (const boks of sortert) {
    const opprinneligY = boks.y
    for (let forsok = 0; forsok < 1000; forsok++) {
      const i = plassert.find((p) => boks.x < p.x + p.b + luft && p.x < boks.x + boks.b + luft && boks.y < p.y + p.h + luft && p.y < boks.y + boks.h + luft)
      if (!i) break
      boks.y = i.y + i.h + luft
    }
    if (boks.y !== opprinneligY) flyttet.set(boks.nokkel, { x: boks.x, y: boks.y })
    plassert.push(boks)
  }
  return flyttet
}

export function byggLerretSvg(data: LerretData, valg: LerretValg = {}): string {
  const frieKoder = data.koder.filter((k) => k.temaId === null)
  const uten = frieKoder.filter((k) => k.posisjonX === null || k.posisjonY === null)

  function tegnAlt(flyttet: Map<string, { x: number; y: number }>): { tegninger: Tegning[]; bokser: Boks[]; temaTegning: Map<string, Tegning> } {
    const tegninger: Tegning[] = []
    const bokser: Boks[] = []
    const temaTegning = new Map<string, Tegning>()
    const ta = (nokkel: string, t: Tegning) => {
      tegninger.push(t)
      bokser.push({ nokkel, x: t.x, y: t.y, b: t.b, h: t.h })
    }
    for (const tema of data.temaer) {
      const nokkel = `tema:${tema.id}`
      const p = flyttet.get(nokkel)
      const t = temakort(p ? { ...tema, posisjonX: p.x, posisjonY: p.y } : tema, data, data.temaer.find((o) => o.id === tema.overordnetTemaId), valg)
      temaTegning.set(tema.id, t)
      ta(nokkel, t)
    }
    for (const kode of frieKoder) {
      const nokkel = `kode:${kode.id}`
      const egen = kode.posisjonX !== null && kode.posisjonY !== null ? { x: kode.posisjonX, y: kode.posisjonY } : standardKodePosisjon(Math.max(0, uten.findIndex((k) => k.id === kode.id)))
      const p = flyttet.get(nokkel) ?? egen
      ta(nokkel, kodekort(kode, data, p.x, p.y, valg))
    }
    for (const memo of data.memoer) {
      if (memo.objektType !== 'lerret' || memo.posisjonX === null || memo.posisjonY === null) continue
      const nokkel = `notat:${memo.id}`
      const p = flyttet.get(nokkel) ?? { x: memo.posisjonX, y: memo.posisjonY }
      ta(nokkel, notatkort(memo, p.x, p.y))
    }
    return { tegninger, bokser, temaTegning }
  }

  // Først tegnes alt der det ligger, for å se hvor store kortene blir; overlapper noen (f.eks. med alle sitatene), flyttes de nedover og alt tegnes på nytt.
  const forste = tegnAlt(new Map())
  const flyttet = fjernOverlapp(forste.bokser)
  const { tegninger, temaTegning } = flyttet.size > 0 ? tegnAlt(flyttet) : forste

  // Linjer fra tema til undertema (som på lerretet).
  const linjer = data.temaer
    .filter((tm) => tm.overordnetTemaId)
    .map((tm) => {
      const fra = temaTegning.get(tm.overordnetTemaId!)
      const til = temaTegning.get(tm.id)
      if (!fra || !til) return ''
      const fx = fra.x + fra.b / 2
      const fy = fra.y + fra.h
      const tx = til.x + til.b / 2
      const ty = til.y
      const midt = (fy + ty) / 2
      return `<path d="M ${fx} ${fy} C ${fx} ${midt}, ${tx} ${midt}, ${tx} ${ty}" fill="none" stroke="#94a3b8" stroke-width="2"/>`
    })
    .join('')

  const minX = tegninger.length ? Math.min(...tegninger.map((t) => t.x)) : 0
  const minY = tegninger.length ? Math.min(...tegninger.map((t) => t.y)) : 0
  const maksX = tegninger.length ? Math.max(...tegninger.map((t) => t.x + t.b)) : 400
  const maksY = tegninger.length ? Math.max(...tegninger.map((t) => t.y + t.h)) : 300
  const vx = minX - MARG
  const vy = minY - MARG
  const b = Math.ceil(maksX - minX + MARG * 2)
  const h = Math.ceil(maksY - minY + MARG * 2)

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${b}" height="${h}" viewBox="${vx} ${vy} ${b} ${h}"><rect x="${vx}" y="${vy}" width="${b}" height="${h}" fill="#f6f7f9"/>${linjer}${tegninger.map((t) => t.svg).join('')}</svg>`
}

/** Rasteriserer SVG-en til PNG via et frakoblet canvas-element (må kjøres i nettleser). */
export function genererLerretPng(svgTekst: string, skalering = 2): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const bilde = new Image()
    const svgBlob = new Blob([svgTekst], { type: 'image/svg+xml;charset=utf-8' })
    const url = URL.createObjectURL(svgBlob)
    bilde.onload = () => {
      const lerret = document.createElement('canvas')
      lerret.width = bilde.width * skalering
      lerret.height = bilde.height * skalering
      const ctx = lerret.getContext('2d')
      if (!ctx) {
        URL.revokeObjectURL(url)
        reject(new Error('Fikk ikke 2d-kontekst for canvas'))
        return
      }
      ctx.scale(skalering, skalering)
      ctx.drawImage(bilde, 0, 0)
      URL.revokeObjectURL(url)
      lerret.toBlob((blob) => {
        if (blob) resolve(blob)
        else reject(new Error('Klarte ikke å generere PNG'))
      }, 'image/png')
    }
    bilde.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('Klarte ikke å laste SVG-en for rasterisering'))
    }
    bilde.src = url
  })
}

/** Legger det rasteriserte lerretet inn på én side i et jsPDF-dokument, i størst mulig skala. */
export async function genererLerretPdf(svgTekst: string, skalering = 2): Promise<Blob> {
  const pngBlob = await genererLerretPng(svgTekst, skalering)
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const leser = new FileReader()
    leser.onload = () => resolve(leser.result as string)
    leser.onerror = () => reject(new Error('Klarte ikke å lese PNG-en'))
    leser.readAsDataURL(pngBlob)
  })

  const bildestorrelse = await new Promise<{ bredde: number; hoyde: number }>((resolve, reject) => {
    const bilde = new Image()
    bilde.onload = () => resolve({ bredde: bilde.width, hoyde: bilde.height })
    bilde.onerror = () => reject(new Error('Klarte ikke å lese bildestørrelsen'))
    bilde.src = dataUrl
  })

  const retning = bildestorrelse.bredde >= bildestorrelse.hoyde ? 'l' : 'p'
  const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: retning })
  const sideBredde = doc.internal.pageSize.getWidth()
  const sideHoyde = doc.internal.pageSize.getHeight()
  const skala = Math.min(sideBredde / bildestorrelse.bredde, sideHoyde / bildestorrelse.hoyde)
  const visBredde = bildestorrelse.bredde * skala
  const visHoyde = bildestorrelse.hoyde * skala
  doc.addImage(dataUrl, 'PNG', (sideBredde - visBredde) / 2, (sideHoyde - visHoyde) / 2, visBredde, visHoyde)
  return doc.output('blob')
}
