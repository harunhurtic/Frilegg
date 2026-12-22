// Forhåndsvisning av PowerPoint: lysbildene tegnes fra samme modell som .pptx-filen, så det man ser er det man får.
import type { MouseEvent } from 'react'
import { t } from '../i18n'
import { LYSBILDE_BREDDE, LYSBILDE_HOYDE, logoBredde, type Lysbilde, type LysbildeElement } from '../eksport/pptx-eksport'
import { logoSvg } from '../eksport/logo'

const LOGO_URL = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(logoSvg(288))}`

/** Ett punkt er 1/72 tomme; lysbildet er 10 tommer bredt = 100cqw. */
const CQW_PER_PUNKT = 100 / LYSBILDE_BREDDE / 72

function stil(e: LysbildeElement) {
  if (e.type === 'logo') return { left: `${(e.x / LYSBILDE_BREDDE) * 100}%`, top: `${(e.y / LYSBILDE_HOYDE) * 100}%`, width: `${(logoBredde(e.h) / LYSBILDE_BREDDE) * 100}%`, height: `${(e.h / LYSBILDE_HOYDE) * 100}%` }
  return {
    left: `${(e.x / LYSBILDE_BREDDE) * 100}%`,
    top: `${(e.y / LYSBILDE_HOYDE) * 100}%`,
    width: `${(e.w / LYSBILDE_BREDDE) * 100}%`,
    height: `${(e.h / LYSBILDE_HOYDE) * 100}%`,
  }
}

function hoppTil(e: MouseEvent<HTMLAnchorElement>, side: number) {
  e.preventDefault()
  document.getElementById(`lysbilde-${side}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

function Element({ e }: { e: LysbildeElement }) {
  if (e.type === 'logo') return <img className="lysbilde__figur" src={LOGO_URL} alt="" style={stil(e)} />
  if (e.type === 'figur') {
    return <span className="lysbilde__figur" aria-hidden="true" style={{ ...stil(e), background: `#${e.farge}` }} />
  }
  return (
    <div className={`lysbilde__tekst${e.loddrett === 'midten' ? ' lysbilde__tekst--midten' : e.loddrett === 'bunn' ? ' lysbilde__tekst--bunn' : ''}`} style={{ ...stil(e), color: `#${e.farge}`, fontSize: `${e.storrelse * CQW_PER_PUNKT}cqw` }}>
      <div>
        {e.avsnitt.map((a, i) => {
          const innhold = a.lenkeTilSide ? (
            <a href={`#lysbilde-${a.lenkeTilSide}`} onClick={(ev) => hoppTil(ev, a.lenkeTilSide!)}>
              {a.tekst}
            </a>
          ) : (
            a.tekst
          )
          return (
            <p
              key={i}
              className={a.punkt ? 'lysbilde__punkt' : undefined}
              style={{
                fontSize: a.storrelse ? `${a.storrelse * CQW_PER_PUNKT}cqw` : undefined,
                fontWeight: a.fet ? 700 : undefined,
                fontStyle: a.kursiv ? 'italic' : undefined,
                color: a.farge ? `#${a.farge}` : undefined,
                marginBottom: `${(a.etter ?? 6) * CQW_PER_PUNKT}cqw`,
              }}
            >
              {innhold}
            </p>
          )
        })}
      </div>
    </div>
  )
}

export function LysbildeForhandsvisning({ lysbilder }: { lysbilder: Lysbilde[] }) {
  return (
    <ol className="forhandsvis__lysbilder" aria-label={t.rapport.lysbilder}>
      {lysbilder.map((b, i) => (
        <li key={i} id={`lysbilde-${i + 1}`} className={`lysbilde lysbilde--${b.type}`} aria-label={t.rapport.lysbildeNr(i + 1, b.tittel)}>
          {b.elementer.map((e, j) => (
            <Element key={j} e={e} />
          ))}
        </li>
      ))}
    </ol>
  )
}
