interface SketchShelfLogoProps {
  size?: number;
  className?: string;
}

export function SketchShelfLogo({
  size = 40,
  className = '',
}: SketchShelfLogoProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={className}
    >
      <rect width="64" height="64" rx="16" fill="#B8502F" />
      <rect
        x="14"
        y="12"
        width="32"
        height="40"
        rx="4"
        fill="#FAF8F5"
        stroke="#24221F"
        strokeWidth="2.5"
      />
      <path
        d="M21 12V52"
        stroke="#4F7A6A"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <path
        d="M27 23H40M27 30H37M27 37H35"
        stroke="#24221F"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
      <path
        d="M46 19H51C52.1 19 53 19.9 53 21V29C53 30.1 52.1 31 51 31H46V19Z"
        fill="#E58A66"
        stroke="#24221F"
        strokeWidth="2"
      />
    </svg>
  );
}
