// Flytende kontroller over lerretet, i stil med Miro/FigJam: verktøylinje til
// venstre, zoom nede til høyre, minikart nede til venstre, og et generelt
// flytende panel til koder, sitater og detaljer. Alt bygger på Designsystemet
// sine komponenter og ikoner.
import { useId, type ReactNode } from 'react'
import { Button, Tooltip, ToggleGroup, Popover, Heading, Paragraph } from '@digdir/designsystemet-react'
import { ArrowUndoIcon, ArrowRedoIcon, KodeIcon, NotePencilIcon, PlusIcon, MinusIcon, ExpandIcon, ShrinkIcon, HandIcon, XMarkIcon, QuestionmarkCircleIcon, FitToScreenIcon, HexagonGridIcon, ClockDashedIcon, QuoteIcon, SidebarLeftIcon, SidebarRightIcon } from './ikoner'
import { t } from '../i18n'
import { lerretTilSkjerm, skjermTilLerret, type Boks, type Kamera } from './kamera'
import type { NavModus } from './navigasjon'
import type { Verktoy } from './Lerret'

// Hurtigtasten står i tooltipen («Nytt notat (N)»). Knappen får navnet fra skjult tekst, så tooltipen (som ellers ville blitt navnet) bare er en beskrivelse.
function IkonKnapp({ etikett, ikon, trykket, onClick, deaktivert, variant = 'tertiary', hurtigtast }: { etikett: string; ikon: ReactNode; trykket?: boolean; onClick: () => void; deaktivert?: boolean; variant?: 'primary' | 'secondary' | 'tertiary'; hurtigtast?: string }) {
  return (
    <Tooltip content={hurtigtast ? `${etikett} (${hurtigtast})` : etikett} placement="right">
      <Button type="button" icon variant={trykket ? 'primary' : variant} aria-pressed={trykket} aria-keyshortcuts={hurtigtast} disabled={deaktivert} onClick={onClick}>
        {ikon}
        <span className="skjult-visuelt">{etikett}</span>
      </Button>
    </Tooltip>
  )
}

interface VerktoylinjeProps {
  verktoy: Verktoy
  onVerktoy: (v: Verktoy) => void
  plasserNotat: boolean
  plasserTema: boolean
  onNyttNotat: () => void
  onNyttTema: () => void
  kanAngre: boolean
  kanGjoreOm: boolean
  onAngre: () => void
  onGjorOm: () => void
  koderApen: boolean
  sitaterApen: boolean
  historikkApen: boolean
  onKoder: () => void
  onSitater: () => void
  onHistorikk: () => void
  /** Skjult verktøylinje: bare knappen som viser den igjen ligger igjen, så lerretet er friere. */
  skjult: boolean
  onSkjult: (skjult: boolean) => void
}

/**
 * Knapp som skjuler et panel eller verktøylinjen. Ikonet viser sidepanelet på den siden det ligger (Aksel: SidebarLeft/SidebarRight);
 * samme knapp begge steder, bare på hver sin side.
 */
export function SkjulKnapp({ etikett, retning, klasse = '', onClick }: { etikett: string; retning: 'venstre' | 'hoyre'; klasse?: string; onClick: () => void }) {
  const Ikon = retning === 'venstre' ? SidebarLeftIcon : SidebarRightIcon
  return (
    <Tooltip content={etikett}>
      <Button type="button" icon variant="secondary" className={`flytende__skjul ${klasse}`} aria-label={etikett} onClick={onClick}>
        <Ikon className="flytende__kollaps" aria-hidden="true" />
      </Button>
    </Tooltip>
  )
}

/** Knappen ved lerretets kant som viser et skjult panel eller en skjult verktøylinje igjen: samme avrundede firkant som skjul-knappen, med pil innover. */
export function VisKnapp({ etikett, retning, klasse, onClick }: { etikett: string; retning: 'venstre' | 'hoyre'; klasse: string; onClick: () => void }) {
  // Pilen (retningen) peker innover; sidepanelet ligger på motsatt side av den.
  const Ikon = retning === 'venstre' ? SidebarRightIcon : SidebarLeftIcon
  return (
    <Tooltip content={etikett} placement={retning === 'venstre' ? 'left' : 'right'}>
      <Button type="button" icon variant="secondary" className={`flytende__skjul flytende__vis ${klasse}`} aria-label={etikett} onClick={onClick}>
        <Ikon className="flytende__kollaps" aria-hidden="true" />
      </Button>
    </Tooltip>
  )
}

export function Verktoylinje(p: VerktoylinjeProps) {
  if (p.skjult) return <VisKnapp etikett={t.lerret.verktoy.vis} retning="hoyre" klasse="flytende__vis--verktoy" onClick={() => p.onSkjult(false)} />
  return (
    <div className="flytende flytende--verktoy" role="toolbar" aria-label={t.lerret.sideTittel} aria-orientation="vertical">
      <div className="flytende__verktoyinnhold">
      <SkjulKnapp etikett={t.lerret.verktoy.skjul} retning="venstre" klasse="flytende__skjul--verktoy" onClick={() => p.onSkjult(true)} />
      <hr className="flytende__skille" />
      <IkonKnapp etikett={t.lerret.verktoy.velg} ikon={<PekerIkon />} trykket={p.verktoy === 'velg' && !p.plasserNotat && !p.plasserTema} hurtigtast="V" onClick={() => p.onVerktoy('velg')} />
      <IkonKnapp etikett={t.lerret.verktoy.hand} ikon={<HandIcon aria-hidden="true" />} trykket={p.verktoy === 'hand'} hurtigtast="H" onClick={() => p.onVerktoy('hand')} />
      <hr className="flytende__skille" />
      <IkonKnapp etikett={t.lerret.verktoy.nyttTema} ikon={<HexagonGridIcon aria-hidden="true" />} trykket={p.plasserTema} hurtigtast="T" onClick={p.onNyttTema} />
      <IkonKnapp etikett={t.lerret.verktoy.nyttNotat} ikon={<NotePencilIcon aria-hidden="true" />} trykket={p.plasserNotat} hurtigtast="N" onClick={p.onNyttNotat} />
      <hr className="flytende__skille" />
      <IkonKnapp etikett={t.lerret.verktoy.koder} ikon={<KodeIcon aria-hidden="true" />} trykket={p.koderApen} onClick={p.onKoder} />
      <IkonKnapp etikett={t.lerret.verktoy.sitater} ikon={<QuoteIcon />} trykket={p.sitaterApen} onClick={p.onSitater} />
      <IkonKnapp etikett={t.lerret.verktoy.historikk} ikon={<ClockDashedIcon aria-hidden="true" />} trykket={p.historikkApen} onClick={p.onHistorikk} />
      <hr className="flytende__skille" />
      <IkonKnapp etikett={t.lerret.verktoy.angre} ikon={<ArrowUndoIcon aria-hidden="true" />} deaktivert={!p.kanAngre} onClick={p.onAngre} />
      <IkonKnapp etikett={t.lerret.verktoy.gjorOm} ikon={<ArrowRedoIcon aria-hidden="true" />} deaktivert={!p.kanGjoreOm} onClick={p.onGjorOm} />
      </div>
    </div>
  )
}

function PekerIkon() {
  return (
    <svg viewBox="0 0 24 24" width="1.5em" height="1.5em" aria-hidden="true" focusable="false">
      <path d="M6 3l12 8-5.2 1.3L15.5 19l-2.6 1.2-2.7-6.6L6 17z" fill="currentColor" />
    </svg>
  )
}

interface ZoomProps {
  zoom: number
  onInn: () => void
  onUt: () => void
  onNullstill: () => void
  onTilpass: () => void
  fullskjerm: boolean
  onFullskjerm: () => void
  navModus: NavModus
  onNavModus: (m: NavModus) => void
}

export function ZoomKontroller({ zoom, onInn, onUt, onNullstill, onTilpass, fullskjerm, onFullskjerm, navModus, onNavModus }: ZoomProps) {
  const popoverId = useId()
  return (
    <div className="flytende flytende--zoom" role="group" aria-label={t.lerret.zoom.prosent(Math.round(zoom * 100))}>
      <Tooltip content={t.lerret.navigasjon.knapp}>
        <Button type="button" icon variant="tertiary" aria-label={t.lerret.navigasjon.knapp} popovertarget={popoverId}>
          <QuestionmarkCircleIcon aria-hidden="true" />
        </Button>
      </Tooltip>
      <Popover id={popoverId} placement="top" className="navhjelp">
        <Heading level={3} data-size="2xs">
          {t.lerret.navigasjon.tittel}
        </Heading>
        <ToggleGroup value={navModus} onChange={(v) => onNavModus(v as NavModus)} aria-label={t.lerret.navigasjon.modus} data-size="sm">
          <ToggleGroup.Item value="styreflate">{t.lerret.navigasjon.styreflate}</ToggleGroup.Item>
          <ToggleGroup.Item value="mus">{t.lerret.navigasjon.mus}</ToggleGroup.Item>
        </ToggleGroup>
        <Paragraph data-size="sm">{navModus === 'styreflate' ? t.lerret.navigasjon.styreflateTekst : t.lerret.navigasjon.musTekst}</Paragraph>
        <Paragraph data-size="sm">{t.lerret.navigasjon.felles}</Paragraph>
      </Popover>
      <hr className="flytende__skille flytende__skille--loddrett" />
      <Tooltip content={t.lerret.zoom.ut}>
        <Button type="button" icon variant="tertiary" aria-label={t.lerret.zoom.ut} onClick={onUt}>
          <MinusIcon aria-hidden="true" />
        </Button>
      </Tooltip>
      <Tooltip content={t.lerret.zoom.nullstill}>
        <Button type="button" variant="tertiary" onClick={onNullstill} className="flytende__prosent">
          {Math.round(zoom * 100)} %<span className="skjult-visuelt"> – {t.lerret.zoom.nullstill}</span>
        </Button>
      </Tooltip>
      <Tooltip content={t.lerret.zoom.inn}>
        <Button type="button" icon variant="tertiary" aria-label={t.lerret.zoom.inn} onClick={onInn}>
          <PlusIcon aria-hidden="true" />
        </Button>
      </Tooltip>
      <hr className="flytende__skille flytende__skille--loddrett" />
      <Tooltip content={t.lerret.zoom.tilpass}>
        <Button type="button" icon variant="tertiary" aria-label={t.lerret.zoom.tilpass} onClick={onTilpass}>
          <FitToScreenIcon aria-hidden="true" />
        </Button>
      </Tooltip>
      <Tooltip content={fullskjerm ? t.lerret.zoom.lukkFullskjerm : t.lerret.zoom.fullskjerm}>
        <Button type="button" icon variant="tertiary" aria-label={fullskjerm ? t.lerret.zoom.lukkFullskjerm : t.lerret.zoom.fullskjerm} aria-pressed={fullskjerm} onClick={onFullskjerm}>
          {fullskjerm ? <ShrinkIcon aria-hidden="true" /> : <ExpandIcon aria-hidden="true" />}
        </Button>
      </Tooltip>
    </div>
  )
}

interface MinikartProps {
  kamera: Kamera
  visning: { bredde: number; hoyde: number }
  noder: (Boks & { nokkel: string; type: string })[]
  onSentrer: (lerretPunkt: { x: number; y: number }) => void
}

const MINI_B = 168
const MINI_H = 112

export function Minikart({ kamera, visning, noder, onSentrer }: MinikartProps) {
  const synlig = {
    ...skjermTilLerret(kamera, { x: 0, y: 0 }),
    ...{ bredde: visning.bredde / kamera.zoom, hoyde: visning.hoyde / kamera.zoom },
  }
  const alle = [...noder, { x: synlig.x, y: synlig.y, bredde: synlig.bredde, hoyde: synlig.hoyde, nokkel: 'visning', type: 'visning' }]
  const minX = Math.min(...alle.map((b) => b.x)) - 40
  const minY = Math.min(...alle.map((b) => b.y)) - 40
  const maksX = Math.max(...alle.map((b) => b.x + b.bredde)) + 40
  const maksY = Math.max(...alle.map((b) => b.y + b.hoyde)) + 40
  const skala = Math.min(MINI_B / (maksX - minX), MINI_H / (maksY - minY))
  const tilMini = (x: number, y: number) => ({ x: (x - minX) * skala, y: (y - minY) * skala })
  void lerretTilSkjerm

  return (
    <div
      className="flytende flytende--minikart"
      role="img"
      aria-label={t.lerret.minikart}
      style={{ width: MINI_B, height: MINI_H }}
      onPointerDown={(e) => {
        const r = e.currentTarget.getBoundingClientRect()
        onSentrer({ x: (e.clientX - r.left) / skala + minX, y: (e.clientY - r.top) / skala + minY })
      }}
    >
      {noder.map((n) => {
        const p = tilMini(n.x, n.y)
        return <span key={n.nokkel} className={`minikart__node minikart__node--${n.type}`} style={{ left: p.x, top: p.y, width: Math.max(n.bredde * skala, 3), height: Math.max(n.hoyde * skala, 3) }} />
      })}
      <span className="minikart__visning" style={{ left: tilMini(synlig.x, synlig.y).x, top: tilMini(synlig.x, synlig.y).y, width: synlig.bredde * skala, height: synlig.hoyde * skala }} />
    </div>
  )
}

interface PanelProps {
  tittel: string
  side: 'venstre' | 'hoyre'
  onLukk: () => void
  /** Viser en pil på kanten som skjuler panelet (uten å lukke det for godt). */
  onKollaps?: () => void
  children: ReactNode
  bredde?: number
}

/** Et flytende panel som ligger over lerretet uten å skjule det, med eget skrollområde. */
export function FlytendePanel({ tittel, side, onLukk, onKollaps, children, bredde = 380 }: PanelProps) {
  const id = useId()
  return (
    <section className={`flytende flytende--panel flytende--${side}`} style={{ width: bredde }} aria-labelledby={id}>
      <header className="flytende__panelhode">
        <Heading level={2} data-size="xs" id={id}>
          {tittel}
        </Heading>
        {onKollaps ? (
          <SkjulKnapp etikett={t.lerret.detaljfane.skjul} retning="hoyre" klasse="flytende__skjul--panel" onClick={onKollaps} />
        ) : (
          <Button type="button" icon variant="tertiary" data-size="sm" aria-label={t.lerret.inspektor.lukk} onClick={onLukk}>
            <XMarkIcon aria-hidden="true" />
          </Button>
        )}
      </header>
      <div className="flytende__panelinnhold">{children}</div>
    </section>
  )
}
