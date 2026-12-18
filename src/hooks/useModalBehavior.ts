import React, { useEffect, useRef } from 'react';

/**
 * Acessibilidade de modal: torna o app de fundo inerte, prende o foco no
 * diálogo (Tab/Shift+Tab), fecha com Esc e devolve o foco ao gatilho.
 * O modal deve ser renderizado em portal no document.body (fora do #root).
 */
export function useModalBehavior(
  dialogRef: React.RefObject<HTMLDivElement>,
  initialFocusRef: React.RefObject<HTMLElement>,
  onClose: () => void,
) {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    const root = document.getElementById('root');
    const previousActive = document.activeElement as HTMLElement | null;
    if (root) {
      root.setAttribute('inert', '');
      root.setAttribute('aria-hidden', 'true');
    }
    const focusTimer = window.setTimeout(() => initialFocusRef.current?.focus(), 0);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onCloseRef.current();
        return;
      }
      if (e.key !== 'Tab') return;
      const dialog = dialogRef.current;
      if (!dialog) return;
      const focusables = Array.from(
        dialog.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
      ).filter(el => el.offsetParent !== null || el === document.activeElement);

      if (focusables.length === 0) {
        e.preventDefault();
        dialog.focus();
        return;
      }
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (!dialog.contains(document.activeElement)) {
        e.preventDefault();
        first.focus();
      } else if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener('keydown', onKeyDown);
      if (root) {
        root.removeAttribute('inert');
        root.removeAttribute('aria-hidden');
      }
      if (previousActive && previousActive !== document.body && document.contains(previousActive)) {
        try { previousActive.focus({ preventScroll: true }); } catch { /* noop */ }
      }
    };
  }, [dialogRef, initialFocusRef]);
}
