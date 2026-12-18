// Kodebok og temastruktur i lesbart xlsx-format for prosjektarkivet
// (kodebok.xlsx i zip-strukturen).
import { genererXlsx, type XlsxArk } from '../eksport/xlsx-eksport'
import type { Kode, Tema } from '../domain/types'

export function genererKodebokXlsx(koder: Kode[], temaer: Tema[]): Blob {
  const temaNavnPerId = new Map(temaer.map((t) => [t.id, t.navn]))
  const ark: XlsxArk[] = [
    {
      navn: 'Kodebok',
      rader: [
        ['Navn', 'Beskrivelse', 'Inklusjonskriterier', 'Eksklusjonskriterier', 'Eksempel', 'Tema'],
        ...koder.map((k) => [k.navn, k.definisjon, k.inklusjonskriterier, k.eksklusjonskriterier, k.eksempel, k.temaId ? (temaNavnPerId.get(k.temaId) ?? '') : '']),
      ],
    },
    {
      navn: 'Temaer',
      rader: [
        ['Navn', 'Beskrivelse', 'Status', 'Overordnet tema'],
        ...temaer.map((t) => [t.navn, t.beskrivelse, t.status, t.overordnetTemaId ? (temaNavnPerId.get(t.overordnetTemaId) ?? '') : '']),
      ],
    },
  ]
  return genererXlsx(ark)
}
