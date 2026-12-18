// Hvor opptakene ligger i prosjektmappen på maskinen: media/lydfiler/<filnavn> og media/videofiler/<filnavn> (og media/tekstfiler/ for transkripsjonene), med filnavnet slik opptaket het da det ble lastet opp.
// (Inne i nettleserens egen lagring ligger de under media/originaler/<id>/<fil>; det er bare mappen på maskinen som får den leselige oppdelingen.)
// Har to opptak i samme prosjekt samme filnavn, får det eldste navnet som det er, og de neste «navn (2).ext», «navn (3).ext» og så videre.
// Rekkefølgen er opprettelsestidspunktet (også slettede opptak teller med), så et navn endres ikke når et annet opptak fjernes.

export interface MedieRad {
  filsti: string
  type: string
  opprettet: string
}

export function medieType(type: string): 'lyd' | 'video' {
  return type === 'lyd' ? 'lyd' : 'video'
}

function delOppNavn(filnavn: string): { grunn: string; endelse: string } {
  const punkt = filnavn.lastIndexOf('.')
  return punkt > 0 ? { grunn: filnavn.slice(0, punkt), endelse: filnavn.slice(punkt) } : { grunn: filnavn, endelse: '' }
}

/** Mappestien (relativt til prosjektmappen) til hvert opptak: filsti i nettleserens lagring → «media/lydfiler/…» eller «media/videofiler/…». */
export function mappeStier(rader: MedieRad[]): Map<string, string> {
  const ut = new Map<string, string>()
  const brukt = new Set<string>()
  const sortert = [...rader].sort((a, b) => (a.opprettet < b.opprettet ? -1 : a.opprettet > b.opprettet ? 1 : a.filsti < b.filsti ? -1 : a.filsti > b.filsti ? 1 : 0))
  for (const r of sortert) {
    if (ut.has(r.filsti)) continue
    const mappe = `media/${medieType(r.type) === 'lyd' ? 'lydfiler' : 'videofiler'}`
    const filnavn = r.filsti.split('/').pop() ?? r.filsti
    const { grunn, endelse } = delOppNavn(filnavn)
    let navn = filnavn
    for (let n = 2; brukt.has(`${mappe}/${navn}`.toLowerCase()); n++) navn = `${grunn} (${n})${endelse}`
    const sti = `${mappe}/${navn}`
    brukt.add(sti.toLowerCase())
    ut.set(r.filsti, sti)
  }
  return ut
}

/** Eldre steder en mappe kan ha opptaket (før oppdelingen i lydfiler og videofiler): media/lyd, media/video og media/originaler/<id>. */
export function eldreMappeStier(mappesti: string, filsti: string): string[] {
  return [mappesti.replace('media/lydfiler/', 'media/lyd/').replace('media/videofiler/', 'media/video/'), filsti].filter((s, i, a) => s !== mappesti && a.indexOf(s) === i)
}
