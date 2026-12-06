/**
 * Outline icons, one set: 24 px grid, 2 px stroke, round ends, as in the
 * platform's components/icons.tsx. They are decorative (the words stay the
 * accessible name), so they are hidden from screen readers. Add a new one here
 * in the same style, never a stock icon.
 */
function Icon({ children }: { children: React.ReactNode }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {children}
    </svg>
  );
}

/** A speech bubble: report a problem or send feedback. */
export function FeedbackIcon() {
  return (
    <Icon>
      <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
    </Icon>
  );
}
