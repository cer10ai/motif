import { useEffect, useId, useRef, type ReactNode } from 'react'
import { Button } from './Button'
import { Icon } from './Icon'

type DialogProps = {
  open: boolean
  /** Called when the dialog closes: close button, Escape, backdrop click or a form `method="dialog"`. */
  onClose: () => void
  title: string
  children: ReactNode
  /** Footer actions, usually Buttons. */
  actions?: ReactNode
}

/**
 * A modal dialog on the native `<dialog>` element, which provides the focus trap, Escape to close,
 * inert background and focus return to the opener.
 */
export function Dialog({ open, onClose, title, children, actions }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open && !dialog.open) dialog.showModal()
    if (!open && dialog.open) dialog.close()
  }, [open])

  return (
    <dialog
      ref={ref}
      className="c10-dialog"
      aria-labelledby={titleId}
      onClose={onClose}
      onClick={(event) => {
        // A click on the dialog box itself (not its content) is a backdrop click.
        if (event.target === event.currentTarget) event.currentTarget.close()
      }}
    >
      <header>
        <h2 id={titleId}>{title}</h2>
        <Button variant="ghost" size="sm" aria-label="Close" onClick={() => ref.current?.close()}>
          <Icon name="x" />
        </Button>
      </header>
      <div className="c10-dialog-body">{children}</div>
      {actions && <footer>{actions}</footer>}
    </dialog>
  )
}
