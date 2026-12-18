// Felles dialog bygget på Designsystemet sin Dialog (native <dialog>):
// fokusfelle, Escape og klikk utenfor lukker, og tittel kobles til dialogen.
import { useId, type ReactNode } from 'react'
import { Dialog, Heading } from '@digdir/designsystemet-react'
import { useOnboardingTilstand } from '../onboarding/styring'

interface Props {
  tittel: string
  onLukk: () => void
  children: ReactNode
  handlinger?: ReactNode
  stor?: boolean
  /** Smal dialog (for korte spørsmål og bekreftelser). */
  liten?: boolean
  /** Litt bredere (for valg som skal stå på én linje). */
  middels?: boolean
}

export function Dialogvindu({ tittel, onLukk, children, handlinger, stor, liten, middels }: Props) {
  const id = useId()
  // Under introduksjonen er vinduene ikke modale, slik at kortet med «Neste» fortsatt kan brukes.
  const iGjennomgang = useOnboardingTilstand().modus !== null
  return (
    <Dialog open modal={!iGjennomgang} closedby={iGjennomgang ? 'closerequest' : 'any'} onClose={onLukk} aria-labelledby={id} className={stor ? 'dialogvindu dialogvindu--stor' : liten ? 'dialogvindu dialogvindu--liten' : middels ? 'dialogvindu dialogvindu--middels' : 'dialogvindu'} closeButton="Lukk">
      <Dialog.Block>
        <Heading level={2} data-size="xs" id={id}>
          {tittel}
        </Heading>
      </Dialog.Block>
      <Dialog.Block>{children}</Dialog.Block>
      {handlinger && <Dialog.Block className="dialogvindu__handlinger">{handlinger}</Dialog.Block>}
    </Dialog>
  )
}
