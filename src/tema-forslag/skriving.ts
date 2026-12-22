// Tekstene språkmodellen får (oppgavene) og hvordan svarene tolkes: navn på temaer og utkast til funn. Svarene fra en liten modell kan være pyntet
// eller avbrutt midt i en setning, så tolkingen er raus på formatet og forkaster det som ikke ligner et svar.
import type { FunnPrioritet, Tiltak } from '../domain/types'

/** Språkmodellen som skriver (Gemma 3, 1 milliard parametere), kjørt lokalt i nettleseren. */
export const SKRIVEMODELL = 'onnx-community/gemma-3-1b-it-ONNX-GQA'
export const SKRIVEMODELL_STORRELSE_MB = 835

export interface Oppgave {
  /** Hva svaret skal brukes til; styrer bare hvilken enkel motor som brukes i tester. */
  type: 'temanavn' | 'funn'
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
  'Du hjelper en forsker med å gi navn til temaer i en kvalitativ analyse av intervjuer. Du får koder (med utdrag fra intervjuene) som hører sammen. Svar bare med et kort temanavn på norsk bokmål (2–5 ord) som beskriver hva kodene har felles. Ikke gjenta kodenavnene ordrett.'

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

/**
 * Oppgaven «foreslå ett nytt funn om dette temaet, bare ut fra sitatene». Funn som finnes fra før (skrevet av forskeren eller foreslått tidligere) nevnes, så
 * modellen ikke gjentar dem, men finner noe nytt.
 */
export function oppgaveFunn(temaNavn: string, sitater: string[], eksisterende: string[] = []): Oppgave {
  const liste = sitater
    .slice(0, 6)
    .map((s) => `- «${kort(s, 240)}»`)
    .join('\n')
  const fraFor = eksisterende.length > 0 ? `\n\nFunn som allerede finnes om temaet (ikke gjenta dem, finn noe annet):\n${eksisterende.slice(0, 6).map((e) => `- ${kort(e, 120)}`).join('\n')}` : ''
  return {
    type: 'funn',
    maksTokens: 220,
    melding: `Tema: ${temaNavn}\n\nSitater fra intervjuer:\n${liste}${fraFor}\n\nSkriv ett${eksisterende.length > 0 ? ' nytt' : ''} funn fra en brukerundersøkelse basert KUN på sitatene. Ikke finn på noe som ikke står i sitatene. Bruk norsk bokmål og ikke bruk fet skrift. Svar nøyaktig i dette formatet:\nTittel: <én setning som sier hva vi fant>\nOppsummering: <to korte setninger>\nTiltakstittel: <kort tittel på ett konkret tiltak, maks seks ord>\nTiltaksbeskrivelse: <én setning som beskriver tiltaket>`,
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
