export function Logo({ className = "h-9 w-9" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 64 64"
      className={className}
      aria-hidden="true"
      fill="none"
    >
      <circle cx="32" cy="32" r="30" stroke="currentColor" strokeWidth="1.5" />
      <circle cx="32" cy="32" r="26" stroke="currentColor" strokeWidth="0.6" opacity="0.5" />
      <path
        d="M32 10 L34.2 16.4 L41 16.6 L35.6 20.6 L37.6 27 L32 23.4 L26.4 27 L28.4 20.6 L23 16.6 L29.8 16.4 Z"
        fill="currentColor"
      />
      <text
        x="32"
        y="44"
        textAnchor="middle"
        fill="currentColor"
        fontFamily="Georgia, serif"
        fontSize="16"
        fontWeight="700"
        letterSpacing="1"
      >
        TB
      </text>
    </svg>
  );
}
