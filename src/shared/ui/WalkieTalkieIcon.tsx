export default function WalkieTalkieIcon({ size = 16 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M8 6V2" />
      <rect x="5" y="6" width="14" height="16" rx="3" />
      <path d="M9 11h6" />
      <path d="M9 14h6" />
      <circle cx="12" cy="18" r="1" />
    </svg>
  );
}
