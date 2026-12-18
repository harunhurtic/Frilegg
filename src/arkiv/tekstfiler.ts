// Transkripsjonene som vanlige tekstfiler i prosjektmappen (media/tekstfiler/), én per intervju med tekst, alltid med siste versjon og
// de rettelsene som er gjort. Har intervjuet tidskoder, er det en .vtt-fil (som kan åpnes sammen med opptaket); ellers en .txt med «Taler: tekst».
import { genererVtt } from './transkripsjon-eksport'
import type { Ytring } from '../domain/types'

type Rad = Record<string, unknown>
export interface Tekstfil {
  sti: string
  innhold: string
}

function tekstAv(v: unknown): string {
  return typeof v === 'string' ? v : ''
}
function tallAv(v: unknown): number {
  return typeof v === 'number' ? v : Number(v) || 0
}
function trygtFilnavn(navn: string): string {
  return navn.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '-').replace(/\s+/g, ' ').trim().replace(/^\.+/, '').slice(0, 80) || 'Intervju'
}

/** Tekstfilene for prosjektets intervjuer, bygget av tabellradene som speiles til mappen. Slettede intervjuer og utsagn er ikke med. */
export function byggTekstfiler(tabeller: Record<string, Rad[]>): Tekstfil[] {
  const ikkeSlettet = (r: Rad) => !tallAv(r.slettet)
  const deltakere = new Map((tabeller.deltaker ?? []).map((d) => [tekstAv(d.id), tekstAv(d.kode)]))
  const sesjoner = [...(tabeller.sesjon ?? [])].filter(ikkeSlettet).sort((a, b) => tekstAv(a.opprettet).localeCompare(tekstAv(b.opprettet)) || tekstAv(a.id).localeCompare(tekstAv(b.id)))
  const brukt = new Set<string>()
  const ut: Tekstfil[] = []
  for (const sesjon of sesjoner) {
    const sesjonId = tekstAv(sesjon.id)
    const versjoner = (tabeller.transkripsjon ?? []).filter((t) => ikkeSlettet(t) && tekstAv(t.sesjon_id) === sesjonId).sort((a, b) => tallAv(b.versjon) - tallAv(a.versjon))
    const gjeldende = versjoner[0]
    if (!gjeldende) continue
    const rader = (tabeller.ytring ?? []).filter((y) => ikkeSlettet(y) && tekstAv(y.transkripsjon_id) === tekstAv(gjeldende.id)).sort((a, b) => tallAv(a.start_sekund) - tallAv(b.start_sekund))
    if (rader.length === 0) continue
    const ytringer = rader.map((y) => ({ taler: tekstAv(y.taler), startSekund: tallAv(y.start_sekund), sluttSekund: tallAv(y.slutt_sekund), tekst: tekstAv(y.tekst) })) as unknown as Ytring[]
    const harTid = rader.some((y) => tallAv(y.tid_satt) === 1)
    const koder = (tabeller.sesjon_deltaker ?? [])
      .filter((sd) => tekstAv(sd.sesjon_id) === sesjonId)
      .map((sd) => deltakere.get(tekstAv(sd.deltaker_id)) ?? '')
      .filter(Boolean)
      .sort()
    const grunn = trygtFilnavn(koder.join(' + '))
    const endelse = harTid ? 'vtt' : 'txt'
    let navn = `${grunn}.${endelse}`
    for (let n = 2; brukt.has(navn.toLowerCase()); n++) navn = `${grunn} (${n}).${endelse}`
    brukt.add(navn.toLowerCase())
    const innhold = harTid ? genererVtt(ytringer) : rader.map((y) => (tekstAv(y.taler) ? `${tekstAv(y.taler)}: ${tekstAv(y.tekst)}` : tekstAv(y.tekst))).join('\n\n') + '\n'
    ut.push({ sti: `media/tekstfiler/${navn}`, innhold })
  }
  return ut
}
