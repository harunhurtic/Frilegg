import { nb } from './nb'

// Forberedt for flere språk (nynorsk kommer i fase 3): bytt ut `aktivt` basert
// på et valg lagret i appinnstillingene, uten å endre resten av koden.
const sprak = { nb } as const
const aktivt: keyof typeof sprak = 'nb'

export const t = sprak[aktivt]
