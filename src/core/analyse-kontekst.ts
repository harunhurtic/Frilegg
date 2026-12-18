// Hvilken analyseversjon som er åpen. Temaer, plassering av koder og notater
// på lerretet hører til en analyse, så lesing og kommandoer trenger å vite
// hvilken. Settes når et prosjekt åpnes og når man bytter fane i Analyse.
let aktiv = ''

export function settAktivAnalyseId(id: string): void {
  aktiv = id
}

export function hentAktivAnalyseId(): string {
  return aktiv
}
