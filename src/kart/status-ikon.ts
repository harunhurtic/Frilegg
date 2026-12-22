// Ikonet til hver status på et tema (brukes på lerretet, i statusvalget og i det visuelle kartet).
import { PencilWritingIcon, CheckmarkCircleIcon, XMarkOctagonIcon } from '@navikt/aksel-icons'
import type { TemaStatus } from '../domain/types'

/** Initielt har ikke ikon: merket er stiplet, som rammen rundt temaet. */
export const STATUSIKON: Record<TemaStatus, typeof PencilWritingIcon | null> = {
  initielt: null,
  under_revisjon: PencilWritingIcon,
  endelig: CheckmarkCircleIcon,
  forkastet: XMarkOctagonIcon,
}
