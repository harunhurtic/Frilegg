// Felles hjelpefunksjon for å laste ned en Blob som en fil, brukt av alle
// eksportformatene i Eksportpanel.
export function lastNedFil(blob: Blob, filnavn: string): void {
  const url = URL.createObjectURL(blob)
  const lenke = document.createElement('a')
  lenke.href = url
  lenke.download = filnavn
  document.body.appendChild(lenke)
  lenke.click()
  lenke.remove()
  URL.revokeObjectURL(url)
}
