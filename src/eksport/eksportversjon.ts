// Hver eksport fryser innholdet og får et versjonsnummer.
// Et enkelt tellerverk i localStorage er nok til det — selve
// rapportinnholdet er allerede hentet fra databasen når eksporten skjer.
const NOKKEL_PREFIX = 'frilegg:eksportversjon:'

export function nesteEksportVersjon(prosjektId: string): number {
  const nokkel = NOKKEL_PREFIX + prosjektId
  const forrige = Number(localStorage.getItem(nokkel) ?? '0')
  const neste = forrige + 1
  localStorage.setItem(nokkel, String(neste))
  return neste
}
