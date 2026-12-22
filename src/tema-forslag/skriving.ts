// Tekstene språkmodellen får (oppgavene) og hvordan svarene tolkes: navn på temaer og utkast til funn. Svarene fra en liten modell kan være pyntet
// eller avbrutt midt i en setning, så tolkingen er raus på formatet og forkaster det som ikke ligner et svar.
import type { FunnPrioritet, Tiltak } from '../domain/types'

/** Språkmodellen som skriver (Gemma 3, 1 milliard parametere), kjørt lokalt i nettleseren. */
export const SKRIVEMODELL = 'onnx-community/gemma-3-1b-it-ONNX-GQA'
export const SKRIVEMODELL_STORRELSE_MB = 835

export interface Oppgave {
  /** Hva svaret skal brukes til; styrer bare hvilken enkel motor som brukes i tester. */
  type: 'temanavn' | 'funnplan' | 'funn'
  melding: string
  maksTokens: number
  /** Eksempler på spørsmål og svar som vises modellen først; små modeller svarer mye bedre med eksempler. */
  eksempler?: { melding: string; svar: string }[]
}

function kort(tekst: string, maks: number): string {
  const ren = tekst.replace(/\s+/g, ' ').trim()
  return ren.length <= maks ? ren : `${ren.slice(0, maks).replace(/\s\S*$/, '')} …`
}

export interface KodeTilNavn {
  navn: string
  utdrag: string
}

const INNLEDNING_TEMANAVN =
  'Du hjelper en forsker med å gi navn til temaer i en kvalitativ analyse av intervjuer. Du får koder (med utdrag fra intervjuene) som hører sammen. Svar bare med et kort temanavn på norsk bokmål (2–5 ord) som beskriver hva kodene har felles. Ikke gjenta kodenavnene ordrett. Bruk et konkret navn som bygger på innholdet i utdragene, og unngå generelle ord som «mønstre», «temaer», «intervjuer», «diverse» og «ulike».'

const EKSEMPLER_TEMANAVN: { liste: string; svar: string }[] = [
  {
    liste: '- Lang reisevei: «Jeg bruker en time hver vei.»\n- Dyr billett: «Månedskortet koster nesten tusen kroner.»\n- Innstilte avganger: «Bussen kom bare ikke.»',
    svar: 'Utfordringer med kollektivtransport',
  },
  {
    liste: '- Rask bestilling: «Jeg var ferdig på to minutter.»\n- Enkel betaling: «Det var bare å trykke på knappen.»',
    svar: 'Enkel og rask kjøpsopplevelse',
  },
]

/** Oppgaven «gi disse kodene et felles temanavn». Kodene står med ett utdrag hver, den mest sentrale først. */
export function oppgaveTemanavn(koder: KodeTilNavn[]): Oppgave {
  const liste = koder
    .slice(0, 8)
    .map((k) => `- ${k.navn}${k.utdrag ? `: «${kort(k.utdrag, 150)}»` : ''}`)
    .join('\n')
  return {
    type: 'temanavn',
    maksTokens: 24,
    melding: `${INNLEDNING_TEMANAVN}\n\n${liste}`,
    eksempler: EKSEMPLER_TEMANAVN.map((e) => ({ melding: `${INNLEDNING_TEMANAVN}\n\n${e.liste}`, svar: e.svar })),
  }
}

/** Renser svaret til et temanavn, eller gir null når det ikke ligner et navn (tomt, flere setninger eller en samtale). */
export function tolkTemanavn(svar: string): string | null {
  const linje = svar.split('\n').map((l) => l.trim()).find((l) => l.length > 0) ?? ''
  const navn = linje
    .replace(/^[*•-]\s+/, '')
    .replace(/^(\*\*)?\s*(tema(navn)?|navn)\s*:\s*(\*\*)?/i, '')
    .replace(/[*_`#]/g, '')
    .replace(/^[«"“'\s-]+|[»"”'\s.:;,]+$/g, '')
    .trim()
  if (navn.length < 3 || navn.length > 60) return null
  if (navn.split(/\s+/).length > 8) return null
  if (/^(ok|jeg|her er|beklager|vennligst|koder fra)\b/i.test(navn) || /kvalitativ analyse|[|:]/.test(navn)) return null
  return navn.charAt(0).toUpperCase() + navn.slice(1)
}

export interface Funnutkast {
  tittel: string
  innsikt: string
  anbefalinger: Tiltak[]
  prioritet: FunnPrioritet
}

export interface TemaTilPlan {
  nr: number
  navn: string
  beskrivelse: string
  koder: string[]
  /** Et utdrag fra intervjuene som hører til temaet. */
  utdrag: string
  notater: string[]
}

function temalinje(t: TemaTilPlan): string {
  const deler = [t.beskrivelse.trim() ? kort(t.beskrivelse, 140) : '', t.koder.length > 0 ? `koder: ${t.koder.slice(0, 5).join(', ')}` : '', t.utdrag ? `utdrag: «${kort(t.utdrag, 120)}»` : '', ...t.notater.slice(0, 2).map((n) => `notat: ${kort(n, 120)}`)].filter(Boolean)
  return `${t.nr}. ${t.navn}${deler.length > 0 ? ` (${deler.join('; ')})` : ''}`
}

const FUNNPLAN_INNLEDNING =
  'Du hjelper en forsker med å finne funn i en kvalitativ analyse av intervjuer. Et funn er en konklusjon som bygger på ett eller flere temaer, og samler temaer som hører sammen. Svar bare med linjer i formatet «Funn: <tittel som en hel setning> | Temaer: <temanumre adskilt med komma>», én linje per funn, uten noe annet.'

const FUNNPLAN_EKSEMPEL = {
  melding: `${FUNNPLAN_INNLEDNING}\n\nTemaer:\n1. Pris (koder: dyrt abonnement; utdrag: «Jeg synes det er dyrt.»)\n2. Kundeservice (koder: ventetid; utdrag: «Jeg ventet i en time.»)\n3. Betaling (koder: uklare gebyrer; utdrag: «Jeg skjønte ikke fakturaen.»)\n\nForeslå opptil 2 funn.`,
  svar: 'Funn: Brukerne synes pris og betaling er uklart og dyrt | Temaer: 1, 3\nFunn: Ventetiden hos kundeservice er for lang | Temaer: 2',
}

/**
 * Første steg i «Foreslå funn»: modellen ser på temaene (med koder, utdrag og notater) og avgjør hvilke funn de gir, og hvilke temaer hvert funn bygger på.
 * Funn som finnes fra før nevnes, så de ikke gjentas.
 */
export function oppgaveFunnplan(temaer: TemaTilPlan[], eksisterende: string[], maksFunn: number): Oppgave {
  const fraFor = eksisterende.length > 0 ? `\n\nFunn som allerede finnes (ikke gjenta dem):\n${eksisterende.slice(0, 8).map((e) => `- ${kort(e, 120)}`).join('\n')}` : ''
  return {
    type: 'funnplan',
    maksTokens: 40 * maksFunn + 20,
    melding: `${FUNNPLAN_INNLEDNING}\n\nTemaer:\n${temaer.map(temalinje).join('\n')}${fraFor}\n\nForeslå opptil ${maksFunn} funn.`,
    eksempler: [FUNNPLAN_EKSEMPEL],
  }
}

export interface FunnPlan {
  tittel: string
  /** Numrene til temaene funnet bygger på. */
  temaNr: number[]
}

/** Leser linjene «Funn: tittel | Temaer: 1, 3» ut av svaret. Forkaster det som ikke ligner, ugyldige temanumre, og titler som finnes fra før. */
export function tolkFunnplan(svar: string, antallTemaer: number, eksisterendeTitler: string[] = []): FunnPlan[] {
  const sett = new Set(eksisterendeTitler.map((t) => t.trim().toLowerCase()))
  const ut: FunnPlan[] = []
  for (const linje of svar.split('\n')) {
    const treff = linje.match(/^[\s*_#>\-\d.)]*funn[^:|]*:\s*(.+?)\s*\|\s*temaer?\s*:\s*(.+)$/i)
    if (!treff) continue
    const tittel = treff[1].replace(/[*_`]/g, '').replace(/^[«"“]+|[»"”.]+$/g, '').trim()
    const nr = [...new Set((treff[2].match(/\d+/g) ?? []).map(Number).filter((n) => n >= 1 && n <= antallTemaer))]
    if (tittel.length < 8 || tittel.length > 200 || nr.length === 0 || sett.has(tittel.toLowerCase())) continue
    sett.add(tittel.toLowerCase())
    ut.push({ tittel, temaNr: nr })
  }
  return ut
}

export interface TemaTilFunn {
  navn: string
  beskrivelse: string
  koder: string[]
}

/** Andre steg: skriv funnet ut fra temaene det bygger på, notatene og sitatene (bare det som står der). */
export function oppgaveFunn(arbeidstittel: string, temaer: TemaTilFunn[], sitater: string[], notater: string[] = [], eksisterende: string[] = []): Oppgave {
  const temaliste = temaer.map((t) => `- ${t.navn}${t.beskrivelse.trim() ? `: ${kort(t.beskrivelse, 160)}` : ''}${t.koder.length > 0 ? ` (koder: ${t.koder.slice(0, 6).join(', ')})` : ''}`).join('\n')
  const liste = sitater
    .slice(0, 6)
    .map((s) => `- «${kort(s, 240)}»`)
    .join('\n')
  const notatdel = notater.length > 0 ? `\n\nNotater fra forskeren:\n${notater.slice(0, 4).map((n) => `- ${kort(n, 200)}`).join('\n')}` : ''
  const fraFor = eksisterende.length > 0 ? `\n\nFunn som allerede finnes (ikke gjenta dem):\n${eksisterende.slice(0, 6).map((e) => `- ${kort(e, 120)}`).join('\n')}` : ''
  return {
    type: 'funn',
    maksTokens: 220,
    melding: `Funn (arbeidstittel): ${arbeidstittel}\n\nTemaer funnet bygger på:\n${temaliste}${notatdel}\n\nSitater fra intervjuer:\n${liste}${fraFor}\n\nSkriv funnet fra en brukerundersøkelse basert KUN på temaene, notatene og sitatene. Ikke finn på noe som ikke står der. Bruk norsk bokmål og ikke bruk fet skrift. Svar nøyaktig i dette formatet:\nTittel: <én setning som sier hva vi fant>\nOppsummering: <to korte setninger>\nTiltakstittel: <kort tittel på ett konkret tiltak, maks seks ord>\nTiltaksbeskrivelse: <én setning som beskriver tiltaket>`,
  }
}

const FELTNAVN = 'tittel|oppsummering|tiltakstittel|tiltaksbeskrivelse|tiltak'

function felt(svar: string, navn: string): string {
  const mønster = new RegExp(`^[\\s*_#-]*${navn}[\\s*_]*:[\\s*_]*(.*)$`, 'im')
  const treff = svar.match(mønster)
  if (!treff) return ''
  // Verdien kan fortsette på neste linjer til neste felt.
  const start = (treff.index ?? 0) + treff[0].length - treff[1].length
  const rest = svar.slice(start)
  const slutt = rest.search(new RegExp(`\\n[\\s*_#-]*(${FELTNAVN})[\\s*_]*:`, 'i'))
  return (slutt === -1 ? rest : rest.slice(0, slutt)).replace(/[*_`]/g, '').replace(/\s+/g, ' ').trim()
}

/** Kutter en avbrutt tekst ved siste hele setning; gir tom tekst hvis ingen setning er hel. */
function heleSetninger(tekst: string): string {
  if (/[.!?]$/.test(tekst)) return tekst
  const siste = Math.max(tekst.lastIndexOf('. '), tekst.lastIndexOf('! '), tekst.lastIndexOf('? '))
  return siste === -1 ? '' : tekst.slice(0, siste + 1)
}

/** Leser «Tittel / Oppsummering / Tiltakstittel / Tiltaksbeskrivelse» ut av svaret, eller gir null når det ikke finnes noen tittel. */
export function tolkFunn(svar: string): Funnutkast | null {
  const tittel = felt(svar, 'tittel').replace(/^[«"“]+|[»"”]+$/g, '').replace(/\.$/, '').trim()
  if (tittel.length < 8 || tittel.length > 200) return null
  const innsikt = heleSetninger(felt(svar, 'oppsummering'))
  // En avbrutt tiltakstittel er ubrukelig; en avbrutt beskrivelse kuttes ved siste hele setning. «Tiltak:» alene brukes som tittel.
  const tiltakTittel = (felt(svar, 'tiltakstittel') || felt(svar, 'tiltak')).replace(/\.$/, '').trim()
  const tiltakBeskrivelse = heleSetninger(felt(svar, 'tiltaksbeskrivelse'))
  const tiltak: Tiltak[] = tiltakTittel.length >= 3 && tiltakTittel.length <= 80 ? [{ tittel: tiltakTittel, beskrivelse: tiltakBeskrivelse }] : []
  return { tittel, innsikt, anbefalinger: tiltak, prioritet: 'middels' }
}
