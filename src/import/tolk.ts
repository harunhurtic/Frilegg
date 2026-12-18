import { tolkVtt } from './tolk-vtt'
import { tolkSrt } from './tolk-srt'
import { tolkDocx } from './tolk-docx'
import { tolkJson } from './tolk-json'
import { tolkTekst } from './tolk-tekst'
import { TolkingsFeil, type TolketTranskripsjon } from './typer'

export const STOTTEDE_TRANSKRIPSJONSFORMATER = ['.vtt', '.srt', '.docx', '.json', '.txt'] as const

function filendelse(filnavn: string): string {
  const punktIndeks = filnavn.lastIndexOf('.')
  return punktIndeks === -1 ? '' : filnavn.slice(punktIndeks).toLowerCase()
}

export function erTranskripsjonsfil(filnavn: string): boolean {
  return (STOTTEDE_TRANSKRIPSJONSFORMATER as readonly string[]).includes(filendelse(filnavn))
}

/** Tolker en transkripsjonsfil. `innhold` må være en ArrayBuffer for .docx, tekst for de andre. */
export async function tolkTranskripsjonsfil(filnavn: string, fil: File): Promise<TolketTranskripsjon> {
  const endelse = filendelse(filnavn)
  switch (endelse) {
    case '.vtt':
      return tolkVtt(await fil.text())
    case '.srt':
      return tolkSrt(await fil.text())
    case '.docx':
      return tolkDocx(await fil.arrayBuffer())
    case '.json':
      return tolkJson(await fil.text())
    case '.txt':
      return tolkTekst(await fil.text())
    default:
      throw new TolkingsFeil(`Filformatet «${endelse}» støttes ikke for transkripsjoner.`)
  }
}
