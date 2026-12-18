import { CheckmarkCircleIcon, EyeIcon, PencilIcon, PencilWritingIcon } from '@navikt/aksel-icons'
import type { SesjonStatus } from '../domain/types'

export const STATUSVALG: { verdi: SesjonStatus; ikon: typeof PencilIcon; farge: 'neutral' | 'info' | 'success' }[] = [
  { verdi: 'ra', ikon: PencilWritingIcon, farge: 'neutral' },
  { verdi: 'korrekturlest', ikon: EyeIcon, farge: 'info' },
  { verdi: 'klar_for_analyse', ikon: CheckmarkCircleIcon, farge: 'success' },
]

