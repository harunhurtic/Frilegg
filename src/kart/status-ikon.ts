// Ikonet til hver status på et tema (brukes på lerretet og i det visuelle kartet).
import { CircleBrokenIcon, PencilWritingIcon, CheckmarkCircleIcon, XMarkOctagonIcon } from '@navikt/aksel-icons'
import type { TemaStatus } from '../domain/types'

export const STATUSIKON: Record<TemaStatus, typeof CircleBrokenIcon> = {
  initielt: CircleBrokenIcon,
  under_revisjon: PencilWritingIcon,
  endelig: CheckmarkCircleIcon,
  forkastet: XMarkOctagonIcon,
}
