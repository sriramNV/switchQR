'use client';

import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { Button } from './button';

export type DialogProps = {
  triggerLabel: string;
  title: string;
  description?: string;
  children?: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
};

const focusableSelector = 'a[href], button, input, select, textarea, summary, [tabindex]';

function isBaseTabbable(element: HTMLElement) {
  if (element.matches(':disabled') || element.closest('[inert]') || element.tabIndex < 0) {
    return false;
  }
  if (element.getClientRects().length === 0) return false;
  const visibility = getComputedStyle(element).visibility;
  return visibility !== 'hidden' && visibility !== 'collapse';
}

function isRadioGroupStop(element: HTMLElement, dialog: HTMLElement) {
  if (element.tagName !== 'INPUT') return true;
  const input = element as HTMLInputElement;
  if (input.type !== 'radio' || !input.name) return true;
  const scope: ParentNode = input.form ?? dialog.ownerDocument;
  const group = Array.from(scope.querySelectorAll<HTMLInputElement>('input[type="radio"]')).filter(
    candidate => candidate.name === input.name && candidate.form === input.form,
  );
  const checked = group.find(candidate => candidate.checked);
  if (checked) return checked === input;
  return group.find(candidate => isBaseTabbable(candidate)) === input;
}

export function trapDialogFocus(
  event: KeyboardEvent<HTMLDialogElement>,
  dialog: HTMLDialogElement,
) {
  if (event.key !== 'Tab') return;
  const focusable = [...dialog.querySelectorAll<HTMLElement>(focusableSelector)]
    .filter(element => isBaseTabbable(element) && isRadioGroupStop(element, dialog))
    .map((element, index) => ({ element, index }))
    .sort((a, b) => {
      const aOrder = a.element.tabIndex > 0 ? a.element.tabIndex : Number.MAX_SAFE_INTEGER;
      const bOrder = b.element.tabIndex > 0 ? b.element.tabIndex : Number.MAX_SAFE_INTEGER;
      return aOrder - bOrder || a.index - b.index;
    })
    .map(({ element }) => element);
  if (focusable.length === 0) {
    event.preventDefault();
    dialog.focus();
    return;
  }
  const first = focusable[0];
  const last = focusable[focusable.length - 1];
  const active = document.activeElement;
  if (!first || !last) return;
  if (event.shiftKey && (active === first || !dialog.contains(active))) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && (active === last || !dialog.contains(active))) {
    event.preventDefault();
    first.focus();
  }
}

export function Dialog({
  triggerLabel,
  title,
  description,
  children,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
}: DialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const wasOpenRef = useRef(false);
  const [open, setOpen] = useState(false);
  const generatedId = useId();
  const titleId = `${generatedId}-title`;
  const descriptionId = description ? `${generatedId}-description` : undefined;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open) {
      wasOpenRef.current = true;
      if (!dialog.open) {
        dialog.showModal();
        const initialFocus = dialog.querySelector<HTMLElement>('[data-dialog-initial-focus]');
        (initialFocus ?? dialog).focus();
      }
    } else if (wasOpenRef.current) {
      wasOpenRef.current = false;
      if (dialog.open) dialog.close();
      triggerRef.current?.focus();
    }
  }, [open]);

  function handleClose() {
    if (!dialogRef.current?.open) setOpen(false);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLDialogElement>) {
    const dialog = dialogRef.current;
    if (dialog) trapDialogFocus(event, dialog);
  }

  return (
    <>
      <Button ref={triggerRef} type="button" variant="secondary" onClick={() => setOpen(true)}>
        {triggerLabel}
      </Button>
      <dialog
        ref={dialogRef}
        className="dialog"
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
        onClose={handleClose}
        onCancel={event => {
          event.preventDefault();
          setOpen(false);
        }}
        onKeyDown={handleKeyDown}
      >
        <div className="dialog__surface">
          <h2 id={titleId} className="dialog__title">
            {title}
          </h2>
          {description && (
            <p id={descriptionId} className="dialog__description">
              {description}
            </p>
          )}
          {children && <div className="dialog__body">{children}</div>}
          <div className="dialog__actions">
            <Button
              type="button"
              variant="secondary"
              data-dialog-initial-focus
              onClick={() => setOpen(false)}
            >
              {cancelLabel}
            </Button>
            <Button type="button" variant="primary" onClick={() => setOpen(false)}>
              {confirmLabel}
            </Button>
          </div>
        </div>
      </dialog>
    </>
  );
}
