import type { ComponentType, SVGProps } from 'react'
import {
  BookIcon,
  ChatIcon,
  CompassIcon,
  EyeIcon,
  FaceSmileIcon,
  FaceFrownIcon,
  GlobeIcon,
  HeartIcon,
  HouseIcon,
  KeyHorizontalIcon,
  LightBulbIcon,
  PadlockLockedIcon,
  PersonGroupIcon,
  PuzzlePieceIcon,
  RocketIcon,
  ShieldCheckmarkIcon,
  StarIcon,
  ThumbUpIcon,
  ThumbDownIcon,
  WalletIcon,
  HourglassTopFilledIcon,
  RoadblockIcon,
  HandshakeIcon,
  SparklesIcon,
} from '@navikt/aksel-icons'

export type IkonKomponent = ComponentType<SVGProps<SVGSVGElement> & { title?: string }>

export const IKONVALG: { nokkel: string; navn: string; ikon: IkonKomponent }[] = [
  { nokkel: 'hjerte', navn: 'Hjerte', ikon: HeartIcon },
  { nokkel: 'stjerne', navn: 'Stjerne', ikon: StarIcon },
  { nokkel: 'ide', navn: 'Idé', ikon: LightBulbIcon },
  { nokkel: 'personer', navn: 'Personer', ikon: PersonGroupIcon },
  { nokkel: 'samtale', navn: 'Samtale', ikon: ChatIcon },
  { nokkel: 'trygghet', navn: 'Trygghet', ikon: ShieldCheckmarkIcon },
  { nokkel: 'tillit', navn: 'Tillit', ikon: HandshakeIcon },
  { nokkel: 'smil', navn: 'Positiv følelse', ikon: FaceSmileIcon },
  { nokkel: 'sur', navn: 'Negativ følelse', ikon: FaceFrownIcon },
  { nokkel: 'tommel-opp', navn: 'Positivt', ikon: ThumbUpIcon },
  { nokkel: 'tommel-ned', navn: 'Negativt', ikon: ThumbDownIcon },
  { nokkel: 'hindring', navn: 'Hindring', ikon: RoadblockIcon },
  { nokkel: 'puslespill', navn: 'Sammenheng', ikon: PuzzlePieceIcon },
  { nokkel: 'kompass', navn: 'Retning', ikon: CompassIcon },
  { nokkel: 'rakett', navn: 'Utvikling', ikon: RocketIcon },
  { nokkel: 'bok', navn: 'Kunnskap', ikon: BookIcon },
  { nokkel: 'hjem', navn: 'Hjem', ikon: HouseIcon },
  { nokkel: 'globus', navn: 'Omverden', ikon: GlobeIcon },
  { nokkel: 'tid', navn: 'Tid', ikon: HourglassTopFilledIcon },
  { nokkel: 'penger', navn: 'Økonomi', ikon: WalletIcon },
  { nokkel: 'laas', navn: 'Sikkerhet', ikon: PadlockLockedIcon },
  { nokkel: 'noekkel', navn: 'Tilgang', ikon: KeyHorizontalIcon },
  { nokkel: 'oye', navn: 'Oppmerksomhet', ikon: EyeIcon },
  { nokkel: 'gnist', navn: 'Nytt', ikon: SparklesIcon },
]

export const FARGEVALG = ['#2563eb', '#05875e', '#b26205', '#dc2626', '#7c3aed', '#07809d', '#be185d', '#4d7c0f', '#475569']

export const FARGENAVN: Record<string, string> = {
  '#2563eb': 'Blå',
  '#05875e': 'Grønn',
  '#b26205': 'Oransje',
  '#dc2626': 'Rød',
  '#7c3aed': 'Lilla',
  '#07809d': 'Turkis',
  '#be185d': 'Rosa',
  '#4d7c0f': 'Limegrønn',
  '#475569': 'Grå',
}

export function finnIkon(nokkel: string | null | undefined): IkonKomponent | null {
  return IKONVALG.find((i) => i.nokkel === nokkel)?.ikon ?? null
}

