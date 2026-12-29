'use client';

import { useLayoutEffect, useRef, type CSSProperties, type ReactNode } from 'react';

/** Open while it is mounted. The browser keeps focus inside and gives it back to the opener afterwards. */
export function Modal({
  label,
  onClose,
  className,
  style,
  children,
}: {
  label: string;
  onClose: () => void;
  className: string;
  style?: CSSProperties;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const pressedBackdrop = useRef(false);
  useLayoutEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={label}
      style={style}
      className={className}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      // Only a click on the backdrop reaches the dialog itself; its padding belongs to the inner wrapper.
      // The press must start there too: selecting text and letting go outside is not a click on the backdrop.
      onPointerDown={(event) => (pressedBackdrop.current = event.target === event.currentTarget)}
      onClick={(event) => event.target === event.currentTarget && pressedBackdrop.current && onClose()}
    >
      {children}
    </dialog>
  );
}

/** A bottom sheet on phones, a centred card on larger screens. */
export const sheet =
  'm-0 mt-auto w-full max-w-none rounded-t-[24px] border-t border-outline bg-surface-card text-on-surface-card shadow-[0_24px_60px_-12px_rgba(11,11,11,0.28)] backdrop:bg-surface-dark/55';
export const Handle = () => <div className="mx-auto h-1 w-10 rounded-full bg-outline-strong sm:hidden" aria-hidden="true" />;
