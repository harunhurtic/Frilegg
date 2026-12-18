const ENHETER = ['B', 'kB', 'MB', 'GB', 'TB'] as const

export function formaterBytes(bytes: number): string {
  if (bytes <= 0) return '0 B'
  const eksponent = Math.min(Math.floor(Math.log10(bytes) / 3), ENHETER.length - 1)
  const verdi = bytes / 1000 ** eksponent
  const desimaler = eksponent === 0 ? 0 : 1
  return `${verdi.toFixed(desimaler)} ${ENHETER[eksponent]}`
}

export function formaterDato(iso: string): string {
  return new Date(iso).toLocaleDateString('nb-NO', { day: 'numeric', month: 'short', year: 'numeric' })
}

/** «2026-12-14» → «14. desember 2026». Tekst som ikke er en dato vises uendret. */
export function formaterLangDato(dato: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(dato)
  if (!m) return dato
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
  return d.toLocaleDateString('nb-NO', { day: 'numeric', month: 'long', year: 'numeric' }).replace(/^(\d+)\.?\s/, '$1. ')
}
