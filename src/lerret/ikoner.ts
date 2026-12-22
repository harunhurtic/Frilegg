// Samler ikonene lerretet bruker. Fra Aksel (Nav/Designsystemet) der det
// finnes et passende ikon; «tilpass til skjerm» finnes ikke der og tegnes selv.
import { createElement, type SVGProps } from 'react'
export {
  ArrowUndoIcon,
  ArrowRedoIcon,
  ChatIcon,
  NotePencilIcon,
  PlusIcon,
  MinusIcon,
  ExpandIcon,
  ShrinkIcon,
  XMarkIcon,
  QuestionmarkCircleIcon,
  HexagonGridIcon,
  ClockDashedIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  SidebarLeftIcon,
  SidebarRightIcon,
  ChevronLeftDoubleIcon,
  ChevronRightDoubleIcon,
  // «Kod» bruker brikketegnet (#) fra Aksel.
  HashtagIcon as KodeIcon,
} from '@navikt/aksel-icons'

export function FitToScreenIcon(props: SVGProps<SVGSVGElement>) {
  return createElement(
    'svg',
    { viewBox: '0 0 24 24', width: '1.5em', height: '1.5em', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', focusable: false, ...props },
    createElement('path', { d: 'M4 9V5a1 1 0 0 1 1-1h4M15 4h4a1 1 0 0 1 1 1v4M20 15v4a1 1 0 0 1-1 1h-4M9 20H5a1 1 0 0 1-1-1v-4' }),
    createElement('rect', { x: 8, y: 8, width: 8, height: 8, rx: 1 }),
  )
}

/** Sitattegn («») — Aksel har ikke et sitatikon. */
export function QuoteIcon(props: SVGProps<SVGSVGElement>) {
  return createElement(
    'svg',
    { viewBox: '0 0 24 24', width: '1.5em', height: '1.5em', fill: 'currentColor', focusable: 'false', 'aria-hidden': true, ...props },
    createElement('path', {
      d: 'M4 17.2V12c0-3.6 1.9-6 5.2-6.8l.6 1.4C7.9 7.4 7 8.7 7 10.5h2.6a1.4 1.4 0 0 1 1.4 1.4v4a1.4 1.4 0 0 1-1.4 1.4H5.4A1.4 1.4 0 0 1 4 17.2Zm9 0V12c0-3.6 1.9-6 5.2-6.8l.6 1.4c-1.9.8-2.8 2.1-2.8 3.9h2.6a1.4 1.4 0 0 1 1.4 1.4v4a1.4 1.4 0 0 1-1.4 1.4h-4.2a1.4 1.4 0 0 1-1.4-1.4Z',
    }),
  )
}

/** Åpen hånd — standardikonet for å flytte (panorere) et lerret. Aksel har bare en pekende hånd. */
export function HandIcon(props: SVGProps<SVGSVGElement>) {
  return createElement(
    'svg',
    { viewBox: '0 0 24 24', width: '1.5em', height: '1.5em', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', focusable: false, 'aria-hidden': true, ...props },
    createElement('path', { d: 'M7.5 12V6.5a1.5 1.5 0 0 1 3 0V11' }),
    createElement('path', { d: 'M10.5 10.5V4.5a1.5 1.5 0 0 1 3 0v6' }),
    createElement('path', { d: 'M13.5 11V5.5a1.5 1.5 0 0 1 3 0V13' }),
    createElement('path', { d: 'M16.5 9.5a1.5 1.5 0 0 1 3 0V15c0 3.9-2.7 6.5-6.5 6.5h-.6c-2 0-3.4-.7-4.7-2L4.2 15.6a1.6 1.6 0 0 1 2.3-2.2l1 1.1V12' }),
  )
}
