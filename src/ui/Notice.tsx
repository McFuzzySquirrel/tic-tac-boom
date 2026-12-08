/**
 * A non-blocking, dismissible notice. The caller owns visibility: rendering a
 * Notice announces the message, and the Dismiss button asks the caller to
 * remove it. It never receives focus automatically so play can continue.
 */
export interface NoticeProps {
  /** A short, human-readable message. */
  message: string;
  /** Called when the player dismisses the notice. */
  onDismiss: () => void;
}

export default function Notice({ message, onDismiss }: NoticeProps) {
  return (
    <div className="notice" role="status" aria-live="polite" aria-atomic="true">
      <p className="notice__message">{message}</p>
      <button type="button" className="notice__dismiss" onClick={onDismiss}>
        Dismiss
      </button>
    </div>
  );
}
