// Eksport av en transkripsjon: ren tekst, undertekster (VTT/SRT) og CSV.
import type { Ytring } from '../domain/types'

function pad(n: number, lengde = 2): string {
  return String(n).padStart(lengde, '0')
}

/** hh:mm:ss.mmm (VTT) eller hh:mm:ss,mmm (SRT). */
export function formaterTidskode(sekunder: number, skille: '.' | ','): string {
  const totalt = Math.max(0, Math.round(sekunder * 1000))
  const ms = totalt % 1000
  const s = Math.floor(totalt / 1000) % 60
  const m = Math.floor(totalt / 60000) % 60
  const h = Math.floor(totalt / 3600000)
  return `${pad(h)}:${pad(m)}:${pad(s)}${skille}${pad(ms, 3)}`
}

function kort(sekunder: number): string {
  const m = Math.floor(sekunder / 60)
  const s = Math.floor(sekunder % 60)
  return `${m}:${pad(s)}`
}

export function tilTekst(ytringer: Ytring[], medTid: boolean): string {
  return ytringer.map((y) => `${medTid ? `[${kort(y.startSekund)}] ` : ''}${y.taler}: ${y.tekst}`).join('\n\n') + '\n'
}

export function tilVtt(ytringer: Ytring[]): string {
  const blokker = ytringer.map((y) => `${formaterTidskode(y.startSekund, '.')} --> ${formaterTidskode(Math.max(y.sluttSekund, y.startSekund + 0.5), '.')}\n<v ${y.taler}>${y.tekst}`)
  return `WEBVTT\n\n${blokker.join('\n\n')}\n`
}

export function tilSrt(ytringer: Ytring[]): string {
  return (
    ytringer
      .map((y, i) => `${i + 1}\n${formaterTidskode(y.startSekund, ',')} --> ${formaterTidskode(Math.max(y.sluttSekund, y.startSekund + 0.5), ',')}\n${y.taler}: ${y.tekst}`)
      .join('\n\n') + '\n'
  )
}

function csvFelt(v: string): string {
  return /[",\n;]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v
}

export function tilCsv(ytringer: Ytring[], medTid: boolean): string {
  const topp = medTid ? 'Start;Slutt;Taler;Tekst' : 'Nr;Taler;Tekst'
  const rader = ytringer.map((y, i) =>
    (medTid ? [formaterTidskode(y.startSekund, '.'), formaterTidskode(y.sluttSekund, '.'), y.taler, y.tekst] : [String(i + 1), y.taler, y.tekst]).map(csvFelt).join(';'),
  )
  return `﻿${[topp, ...rader].join('\n')}\n`
}
