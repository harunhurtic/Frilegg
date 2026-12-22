// Formatene en rapport kan lastes ned i, med data til forhåndsvisning og
// nedlasting. Rapportformatene (PDF, PowerPoint, nettside, Markdown)
// bygges av det valgte rapportinnholdet; regnearket og det tematiske kartet
// bygges av hele prosjektet.
import type { ReactNode } from 'react'
import { DownloadIcon, FileCodeIcon, FileExcelIcon, FilePdfIcon, GlobeIcon, ImageIcon, PresentationIcon } from '@navikt/aksel-icons'
import { t } from '../i18n'
import { hentKoder } from '../data/kode-repo'
import { hentTemaer } from '../data/tema-repo'
import { hentSegmenterForProsjekt } from '../data/segment-repo'
import { hentMemoer } from '../data/memo-repo'
import { hentSitaterForProsjekt } from '../data/sitat-repo'
import { formaterSitatReferanse } from '../kart/kart-modell'
import { medDeltakerInfo } from '../domain/tagger'
import type { LerretData } from '../eksport/lerret-eksport'
import type { XlsxArk } from '../eksport/xlsx-eksport'

export type Format = 'pdf' | 'pptx' | 'html' | 'markdown' | 'xlsx' | 'kart-png' | 'kart-pdf'

export interface FormatInfo {
  format: Format
  navn: string
  hjelp: string
  ikon: ReactNode
  /** Bygger på det valgte rapportinnholdet (ikke på hele prosjektet). */
  brukerValg: boolean
}

export const FORMATER: FormatInfo[] = [
  { format: 'pdf', navn: t.rapport.formater.pdf, hjelp: t.rapport.formater.pdfHjelp, ikon: <FilePdfIcon aria-hidden="true" />, brukerValg: true },
  { format: 'pptx', navn: t.rapport.formater.pptx, hjelp: t.rapport.formater.pptxHjelp, ikon: <PresentationIcon aria-hidden="true" />, brukerValg: true },
  { format: 'html', navn: t.rapport.formater.html, hjelp: t.rapport.formater.htmlHjelp, ikon: <GlobeIcon aria-hidden="true" />, brukerValg: true },
  { format: 'markdown', navn: t.rapport.formater.markdown, hjelp: t.rapport.formater.markdownHjelp, ikon: <FileCodeIcon aria-hidden="true" />, brukerValg: true },
  { format: 'xlsx', navn: t.rapport.formater.xlsx, hjelp: t.rapport.formater.xlsxHjelp, ikon: <FileExcelIcon aria-hidden="true" />, brukerValg: false },
  { format: 'kart-png', navn: t.rapport.formater.kartPng, hjelp: t.rapport.formater.kartHjelp, ikon: <ImageIcon aria-hidden="true" />, brukerValg: false },
  { format: 'kart-pdf', navn: t.rapport.formater.kartPdf, hjelp: t.rapport.formater.kartHjelp, ikon: <DownloadIcon aria-hidden="true" />, brukerValg: false },
]

export function formatInfo(format: Format): FormatInfo {
  return FORMATER.find((f) => f.format === format) ?? FORMATER[0]
}

export async function hentXlsxArk(prosjektId: string): Promise<XlsxArk[]> {
  const [koder, temaer, segmenter, sitater] = await Promise.all([hentKoder(prosjektId), hentTemaer(prosjektId), hentSegmenterForProsjekt(prosjektId), hentSitaterForProsjekt(prosjektId)])
  return [
    { navn: 'Kodebok', rader: [['Navn', 'Beskrivelse'], ...koder.map((k) => [k.navn, k.definisjon])] },
    { navn: 'Temaer', rader: [['Navn', 'Beskrivelse'], ...temaer.map((tm) => [tm.navn, tm.beskrivelse])] },
    {
      navn: 'Kodede sitater',
      rader: [['Sitat', 'Taler', 'Start (sek)', 'Slutt (sek)', 'Koder'], ...segmenter.map((s) => [s.tekstutdrag, s.taler, s.startSekund, s.sluttSekund, s.koder.map((k) => k.navn).join(', ')])],
    },
    {
      navn: 'Temaer og sitater',
      rader: [
        ['Sitat', 'Referanse', 'Temaer', 'Fremhevet'],
        ...sitater.map((s) => [s.renskeTekst || s.tekst, formaterSitatReferanse(s.taler, s.startSekund), s.temaer.map((tm) => tm.navn).join(', '), s.stjernemerket ? 'ja' : 'nei']),
      ],
    },
  ]
}

/** Alt som ligger på lerretet: temaer, koder, notater, kodede utdrag og sitater. */
export async function hentLerretData(prosjektId: string): Promise<LerretData> {
  const [temaer, koder, memoer, segmenter, sitater] = await Promise.all([
    hentTemaer(prosjektId),
    hentKoder(prosjektId),
    hentMemoer(prosjektId),
    hentSegmenterForProsjekt(prosjektId),
    hentSitaterForProsjekt(prosjektId),
  ])
  const fremhevedeSegmenter = new Set(sitater.filter((s) => s.stjernemerket).map((s) => s.segmentId))
  const utdragPerKode = new Map<string, { id: string; tekst: string; kilde: string; fremhevet: boolean }[]>()
  for (const seg of [...segmenter].reverse()) {
    for (const k of seg.koder) utdragPerKode.set(k.id, [...(utdragPerKode.get(k.id) ?? []), { id: seg.id, tekst: seg.tekstutdrag, kilde: medDeltakerInfo(seg.deltakerKoder.join(', ') || seg.taler, seg.gruppe, seg.tagger), fremhevet: fremhevedeSegmenter.has(seg.id) }])
  }
  const antallSitaterPerTema = new Map<string, number>()
  for (const s of sitater) for (const tm of s.temaer) antallSitaterPerTema.set(tm.id, (antallSitaterPerTema.get(tm.id) ?? 0) + 1)
  const antallFremhevedePerTema = new Map<string, number>()
  for (const s of sitater) if (s.stjernemerket) for (const tm of s.temaer) antallFremhevedePerTema.set(tm.id, (antallFremhevedePerTema.get(tm.id) ?? 0) + 1)
  const antallNotaterPerTema = new Map<string, number>()
  for (const m of memoer) if (m.objektType === 'tema' && m.objektId) antallNotaterPerTema.set(m.objektId, (antallNotaterPerTema.get(m.objektId) ?? 0) + 1)
  return { temaer, koder, memoer, utdragPerKode, antallSitaterPerTema, antallFremhevedePerTema, antallNotaterPerTema }
}
