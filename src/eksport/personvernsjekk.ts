// Personvernsjekk før eksport. Ren mønstergjenkjenning i teksten som
// eksporteres — ingen garanti for å finne alt, men fanger de vanligste
// tilfellene (e-post, telefonnummer, fødselsnummer). Sjekken varsler bare når
// den finner noe. Samtykke kan ikke registreres i appen, så det sjekkes ikke.

export interface PersonvernFunn {
  type: 'epost' | 'telefon' | 'fodselsnummer'
  beskrivelse: string
}

const EPOST_MONSTER = /[\w.+-]+@[\w-]+\.[\w.-]+/g
const TELEFON_MONSTER = /\b(?:\+?47[ -]?)?(?:\d[ -]?){8}\b/g
const FODSELSNUMMER_MONSTER = /\b\d{6}[ -]?\d{5}\b/g

/** Skanner en samling tekster (sitater, funninnsikt osv.) for personopplysninger som ofte glemmes. */
export function finnMuligPii(tekster: string[]): PersonvernFunn[] {
  const funn: PersonvernFunn[] = []
  const samletTekst = tekster.join('\n')

  const epost = samletTekst.match(EPOST_MONSTER)
  if (epost) funn.push({ type: 'epost', beskrivelse: `Mulig e-postadresse funnet: ${[...new Set(epost)].join(', ')}` })

  const fodselsnummer = samletTekst.match(FODSELSNUMMER_MONSTER)
  if (fodselsnummer) funn.push({ type: 'fodselsnummer', beskrivelse: 'Mulig fødselsnummer eller annet 11-sifret nummer funnet i teksten.' })

  const telefon = samletTekst.match(TELEFON_MONSTER)
  if (telefon && !fodselsnummer) funn.push({ type: 'telefon', beskrivelse: 'Mulig telefonnummer funnet i teksten.' })

  return funn
}
