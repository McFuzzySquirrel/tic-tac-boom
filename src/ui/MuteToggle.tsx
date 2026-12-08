/**
 * The speaker button beside Quit match.
 *
 * `aria-pressed` reflects whether sound is muted, and the accessible name
 * flips between "Mute sound" and "Unmute sound" so the control never relies on
 * the icon alone. The visible label matches the accessible name.
 */
export interface MuteToggleProps {
  /** True when sound is currently muted; the default is false. */
  muted: boolean;
  /** Called with the next mute state when the button is pressed. */
  onToggle: (muted: boolean) => void;
}

export default function MuteToggle({ muted, onToggle }: MuteToggleProps) {
  const label = muted ? "Unmute sound" : "Mute sound";

  return (
    <button
      type="button"
      className="button button--secondary mute-toggle"
      aria-pressed={muted}
      aria-label={label}
      data-muted={muted ? "true" : "false"}
      onClick={() => onToggle(!muted)}
    >
      <svg
        className="mute-toggle__icon"
        viewBox="0 0 24 24"
        aria-hidden="true"
        focusable="false"
      >
        <path
          d="M3.5 9h4L13 4.5v15L7.5 15h-4z"
          fill="currentColor"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
        {muted ? (
          <path
            d="M16.5 9.5l5 5m0-5l-5 5"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          />
        ) : (
          <path
            d="M16 8.5a5 5 0 0 1 0 7M18.5 6a9 9 0 0 1 0 12"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          />
        )}
      </svg>
      <span>{label}</span>
    </button>
  );
}
