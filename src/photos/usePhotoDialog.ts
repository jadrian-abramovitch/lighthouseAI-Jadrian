import { useLayoutEffect, useRef, type RefObject } from "react";

export function usePhotoDialog(
  open: boolean,
  initialFocus: RefObject<HTMLButtonElement | null>,
) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      dialog.showModal();
      initialFocus.current?.focus();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open, initialFocus]);

  return dialogRef;
}
