// Fargene et notat på lerretet kan ha. Teksten er alltid mørk, så den er lesbar på alle.
export const NOTATFARGER = [
  { nokkel: 'gul', navn: 'Gul', bakgrunn: '#fff3b8', kant: '#d9b92e' },
  { nokkel: 'rosa', navn: 'Rosa', bakgrunn: '#fde2e4', kant: '#e29aa4' },
  { nokkel: 'gronn', navn: 'Grønn', bakgrunn: '#d9f2e3', kant: '#7cc79a' },
  { nokkel: 'bla', navn: 'Blå', bakgrunn: '#dbeafe', kant: '#86aeea' },
  { nokkel: 'lilla', navn: 'Lilla', bakgrunn: '#ece0fb', kant: '#b399e6' },
  { nokkel: 'gra', navn: 'Grå', bakgrunn: '#eceff3', kant: '#aab3c0' },
] as const

export function notatfarge(nokkel: string) {
  return NOTATFARGER.find((f) => f.nokkel === nokkel) ?? NOTATFARGER[0]
}
