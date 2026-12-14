import type { SVGProps } from "react";

// Persona con auriculares y micrófono (atención al cliente). Mismo trazo que
// los iconos de lucide-react, así que acepta `size` y `className` igual que
// ellos y hereda el color con currentColor.
interface Props extends Omit<SVGProps<SVGSVGElement>, "width" | "height"> {
  size?: number | string;
}

export default function SupportIcon({
  size = 24,
  strokeWidth = 1.9,
  ...rest
}: Props) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...rest}
    >
      {/* cabeza */}
      <circle cx="12" cy="9.2" r="3" />
      {/* hombros */}
      <path d="M6.2 21.4v-.7a3.7 3.7 0 0 1 3.7-3.7h4.2a3.7 3.7 0 0 1 3.7 3.7v.7" />
      {/* diadema */}
      <path d="M5.4 9.4a6.6 6.6 0 0 1 13.2 0" />
      {/* almohadillas */}
      <rect x="3.9" y="8.4" width="2.8" height="4.4" rx="1.3" />
      <rect x="17.3" y="8.4" width="2.8" height="4.4" rx="1.3" />
      {/* brazo del micrófono */}
      <path d="M18.7 12.8c0 1.1-.8 1.8-2 1.8h-.6" />
    </svg>
  );
}
