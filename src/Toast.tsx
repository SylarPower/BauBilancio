import { useEffect, useRef, useState } from "react";
import { X, CheckCircle2 } from "lucide-react";
/** Ephemeral feedback; essential save/error state remains available separately. */
export default function Toast({
  message,
  onClose,
}: {
  message: string;
  onClose: () => void;
}) {
  const [paused, setPaused] = useState(false);
  const dismiss = useRef(onClose);
  dismiss.current = onClose;
  useEffect(() => {
    if (paused) return;
    const timer = window.setTimeout(() => dismiss.current(), 5500);
    return () => clearTimeout(timer);
  }, [message, paused]);
  return (
    <div
      className="feedback-toast"
      role="status"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setPaused(false);
      }}
    >
      <CheckCircle2 size={18} aria-hidden="true" />
      <span>{message}</span>
      <button
        className="icon-btn"
        aria-label="Chiudi messaggio"
        onClick={onClose}
      >
        <X size={16} />
      </button>
    </div>
  );
}
