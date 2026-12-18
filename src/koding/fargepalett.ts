// Farger for hurtig-opprettede koder. Hver farge er justert slik at hvit
// tekst (bokstav/ikon) oppå den når minst 4.5:1 kontrast (WCAG AA), siden
// kodemerket i transkripsjonsmargen viser ikon/bokstav direkte på fargen
// (fargelegging og ikoner, ikke bare farge alene).
const FARGEPALETT = ['#2563eb', '#05875e', '#b26205', '#dc2626', '#7c3aed', '#07809d', '#be185d', '#4d7c0f']

export function nesteFarge(antallEksisterendeKoder: number): string {
  return FARGEPALETT[antallEksisterendeKoder % FARGEPALETT.length]
}
