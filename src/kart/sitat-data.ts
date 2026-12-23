// Felles data og filtrering for sitatlistene («Fremhevede sitater» og «Kodede sitater»): begge viser de samme opplysningene og filtreres likt,
// på tema, kode, deltaker og gruppe.
import { useCallback, useEffect, useState } from 'react'
import { medDeltakerInfo } from '../domain/tagger'
import type { Deltaker, Kode, Tema } from '../domain/types'
import { hentSegmenterForProsjekt, type KodeKort, type SegmentMedKontekst } from '../data/segment-repo'
import { hentSitaterForProsjekt, type SitatMedKontekst } from '../data/sitat-repo'
import { hentKoder } from '../data/kode-repo'
import { hentTemaer } from '../data/tema-repo'
import { hentDeltakere, hentGrupper } from '../data/deltaker-repo'

export interface SitatFilterVerdi {
  tema: string
  kode: string
  deltaker: string
  gruppe: string
}

export const TOMT_SITATFILTER: SitatFilterVerdi = { tema: '', kode: '', deltaker: '', gruppe: '' }

export interface SitatData {
  segmenter: SegmentMedKontekst[]
  sitater: SitatMedKontekst[]
  koder: Kode[]
  temaer: Tema[]
  deltakere: Deltaker[]
  grupper: string[]
}

const TOM: SitatData = { segmenter: [], sitater: [], koder: [], temaer: [], deltakere: [], grupper: [] }

/** Laster alt sitatlistene trenger (på nytt når `versjon` endres, eller `last()` kalles). */
export function useSitatData(prosjektId: string, versjon: number): SitatData & { lastet: boolean; last: () => void } {
  const [data, setData] = useState<SitatData>(TOM)
  const [lastet, setLastet] = useState(false)
  const [teller, setTeller] = useState(0)
  useEffect(() => {
    let avbrutt = false
    void Promise.all([hentSegmenterForProsjekt(prosjektId), hentSitaterForProsjekt(prosjektId), hentKoder(prosjektId), hentTemaer(prosjektId), hentDeltakere(prosjektId), hentGrupper(prosjektId)]).then(
      ([segmenter, sitater, koder, temaer, deltakere, grupper]) => {
        if (avbrutt) return
        setData({ segmenter, sitater, koder, temaer, deltakere, grupper })
        setLastet(true)
      },
    )
    return () => {
      avbrutt = true
    }
  }, [prosjektId, versjon, teller])
  const last = useCallback(() => setTeller((v) => v + 1), [])
  return { ...data, lastet, last }
}

/** Ett sitat i listene: det samme uansett om det vises som fremhevet eller kodet. */
export interface SitatElement {
  segmentId: string
  sesjonId: string
  tekst: string
  /** Avsender, gruppe og demografi («P01, Ledere, Alder: 34»), uten tidspunkt. */
  referanse: string
  koder: KodeKort[]
  temaIder: Set<string>
  deltakerKoder: string[]
  gruppe: string | null
  stjernemerket: boolean
  sitat?: SitatMedKontekst
  segment?: SegmentMedKontekst
}

function temaerForKoder(koder: KodeKort[], alleKoder: Kode[]): string[] {
  const kart = new Map(alleKoder.map((k) => [k.id, k.temaId]))
  return koder.map((k) => kart.get(k.id)).filter((id): id is string => Boolean(id))
}

/** De fremhevede sitatene, med kodene og temaene de hører til. */
export function fremhevedeElementer(d: SitatData): SitatElement[] {
  const koderPerSegment = new Map(d.segmenter.map((s) => [s.id, s.koder]))
  return d.sitater
    .filter((s) => s.stjernemerket)
    .map((s) => {
      const koder = koderPerSegment.get(s.segmentId) ?? []
      return {
        segmentId: s.segmentId,
        sesjonId: s.sesjonId,
        tekst: s.tekst,
        referanse: medDeltakerInfo(s.deltakerKode ?? s.taler, s.gruppe, s.tagger),
        koder,
        temaIder: new Set([...s.temaer.map((tm) => tm.id), ...temaerForKoder(koder, d.koder)]),
        deltakerKoder: s.deltakerKode ? [s.deltakerKode] : [],
        gruppe: s.gruppe,
        stjernemerket: true,
        sitat: s,
      }
    })
}

/** Alle kodede sitater (segmenter), med kodene og temaene de hører til, og om de er fremhevet. */
export function kodedeElementer(d: SitatData): SitatElement[] {
  const sitatPerSegment = new Map(d.sitater.map((s) => [s.segmentId, s]))
  return d.segmenter.map((seg) => {
    const sitat = sitatPerSegment.get(seg.id)
    return {
      segmentId: seg.id,
      sesjonId: seg.sesjonId,
      tekst: seg.tekstutdrag,
      referanse: medDeltakerInfo(seg.deltakerKoder.join(', '), seg.gruppe, seg.tagger),
      koder: seg.koder,
      temaIder: new Set([...(sitat?.temaer.map((tm) => tm.id) ?? []), ...temaerForKoder(seg.koder, d.koder)]),
      deltakerKoder: seg.deltakerKoder,
      gruppe: seg.gruppe,
      stjernemerket: Boolean(sitat?.stjernemerket),
      sitat,
      segment: seg,
    }
  })
}

/** Filtrerer likt for begge listene. Er gruppen ikke lenger i bruk (siste deltaker ble tatt ut av den), gjelder ikke gruppefilteret. */
export function filtrerSitater(elementer: SitatElement[], filter: SitatFilterVerdi, grupper: string[]): SitatElement[] {
  const gruppe = grupper.includes(filter.gruppe) ? filter.gruppe : ''
  return elementer.filter(
    (e) =>
      (!filter.tema || e.temaIder.has(filter.tema)) &&
      (!filter.kode || e.koder.some((k) => k.id === filter.kode)) &&
      (!filter.deltaker || e.deltakerKoder.includes(filter.deltaker)) &&
      (!gruppe || e.gruppe === gruppe),
  )
}
