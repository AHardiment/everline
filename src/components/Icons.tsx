const PATHS = {
  search: (
    <>
      <circle cx="11" cy="11" r="6.5" />
      <path d="m16 16 4.2 4.2" />
    </>
  ),
  close: <path d="M5 5l14 14M19 5 5 19" />,
  arrowRight: <path d="M4 12h15m-6-6 6 6-6 6" />,
  arrowUpRight: <path d="M7 17 17 7M8 7h9v9" />,
  arrowLeft: <path d="M20 12H5m6-6-6 6 6 6" />,
  chevronDown: <path d="m6 9 6 6 6-6" />,
  chevronRight: <path d="m9 6 6 6-6 6" />,
  closeSmall: <path d="M6 6l12 12M18 6 6 18" />,
  play: <path d="M8 5.5v13l11-6.5z" fill="currentColor" stroke="none" />,
  pause: <path d="M8 5h3v14H8zM14 5h3v14h-3z" fill="currentColor" stroke="none" />,
  plus: <path d="M12 5v14M5 12h14" />,
  minus: <path d="M5 12h14" />,
  reset: (
    <>
      <path d="M4 12a8 8 0 1 0 2.5-5.8" />
      <path d="M4 4v5h5" />
    </>
  ),
  locate: (
    <>
      <circle cx="12" cy="12" r="6" />
      <circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none" />
      <path d="M12 2v4m0 12v4M2 12h4m12 0h4" />
    </>
  ),
  external: (
    <>
      <path d="M13 5h6v6" />
      <path d="M19 5 10 14" />
      <path d="M9 6H5v13h13v-4" />
    </>
  ),
  home: <path d="M4 11.5 12 4l8 7.5M6.5 10v10h11V10" />,
  constellation: (
    <>
      <circle cx="5" cy="16.5" r="1.5" fill="currentColor" stroke="none" />
      <circle cx="10.5" cy="7" r="1.8" fill="currentColor" stroke="none" />
      <circle cx="18.5" cy="12" r="1.5" fill="currentColor" stroke="none" />
      <circle cx="15" cy="19" r="1" fill="currentColor" stroke="none" />
      <path d="m6.2 15.3 3-6.9m2.8-1.1 5 4.1m-.6 1.8-3 4.8M9 8.2 17 12" opacity=".55" />
    </>
  ),
  atlas: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M3.5 12h17M12 3.5c3 2.4 3 14.6 0 17M12 3.5c-3 2.4-3 14.6 0 17" />
    </>
  ),
  timeline: (
    <>
      <path d="M3 18h18M5 18v-4m4 4V8m4 10V5m4 13v-7m4 7v-3" />
    </>
  ),
  people: (
    <>
      <circle cx="9" cy="8" r="3" />
      <path d="M3 20c0-3.4 2.7-5.7 6-5.7s6 2.3 6 5.7" />
      <path d="M16 5.2a3 3 0 0 1 0 5.7M17 14.6c2.4.5 4 2.5 4 5.4" />
    </>
  ),
  book: (
    <>
      <path d="M4 5.5c2.8-.8 5.4-.5 8 1 2.6-1.5 5.2-1.8 8-1V19c-2.8-.8-5.4-.5-8 1-2.6-1.5-5.2-1.8-8-1z" />
      <path d="M12 6.5V20" />
    </>
  ),
  sparkle: <path d="M12 2.5c.6 5.4 3.6 8.4 9 9-5.4.6-8.4 3.6-9 9-.6-5.4-3.6-8.4-9-9 5.4-.6 8.4-3.6 9-9Z" />,
  compass: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="m15.5 8.5-2 5-5 2 2-5z" />
    </>
  ),
  filter: <path d="M4 7h16M7 12h10m-7 5h4" />,
  info: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v5m0-8.2v.2" />
    </>
  ),
  source: (
    <>
      <path d="M10 14a4.5 4.5 0 0 0 6.4.2l2.5-2.5a4.5 4.5 0 0 0-6.4-6.4L11 6.8" />
      <path d="M14 10a4.5 4.5 0 0 0-6.4-.2l-2.5 2.5a4.5 4.5 0 0 0 6.4 6.4L13 17.2" />
    </>
  ),
  pin: (
    <>
      <path d="M12 21s6.5-5.5 6.5-11a6.5 6.5 0 1 0-13 0C5.5 15.5 12 21 12 21Z" />
      <circle cx="12" cy="10" r="2.2" />
    </>
  ),
  route: (
    <>
      <circle cx="6" cy="18" r="2.2" />
      <circle cx="18" cy="6" r="2.2" />
      <path d="M8 17c5 0 3.5-5 5.5-7.5C14.8 7.5 15.5 7 17 6.4" strokeDasharray="2.5 3" />
    </>
  ),
  quote: <path d="M5 12.5c0-3 1.7-5.2 4.6-6.5l.8 1.6C8.9 8.4 8 9.5 8 11h2.2v5H5zm8.4 0c0-3 1.7-5.2 4.6-6.5l.8 1.6c-1.5.8-2.4 1.9-2.4 3.4H19v5h-5.6z" fill="currentColor" stroke="none" />,
  settings: (
    <>
      <path d="M4 7h8m4 0h4M4 12h3m4 0h9M4 17h10m4 0h2" />
      <circle cx="14" cy="7" r="2" />
      <circle cx="9" cy="12" r="2" />
      <circle cx="16" cy="17" r="2" />
    </>
  ),
  check: <path d="m5 12.5 4.5 4.5L19 7" />,
  edit: (
    <>
      <path d="M4 20h4L19 9l-4-4L4 16z" />
      <path d="m13.5 6.5 4 4" />
    </>
  ),
  tree: (
    <>
      <circle cx="12" cy="5" r="2.2" />
      <circle cx="5.5" cy="19" r="2.2" />
      <circle cx="18.5" cy="19" r="2.2" />
      <path d="M12 7.2v4.3m0 0-5 5.2m5-5.2 5 5.2" />
    </>
  ),
  upload: (
    <>
      <path d="M12 16V4m-4.5 4.5L12 4l4.5 4.5" />
      <path d="M4 16.5v2.2c0 .7.6 1.3 1.3 1.3h13.4c.7 0 1.3-.6 1.3-1.3v-2.2" />
    </>
  ),
  download: (
    <>
      <path d="M12 4v12m-4.5-4.5L12 16l4.5-4.5" />
      <path d="M4 16.5v2.2c0 .7.6 1.3 1.3 1.3h13.4c.7 0 1.3-.6 1.3-1.3v-2.2" />
    </>
  ),
};

export type IconName = keyof typeof PATHS;

export interface IconProps {
  name: IconName;
  size?: number;
  stroke?: number;
  className?: string;
  title?: string;
}

export default function Icon({ name, size = 18, stroke = 1.6, className = '', title }: IconProps) {
  return (
    <svg
      className={`icon ${className}`}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={stroke}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden={title ? undefined : 'true'}
      role={title ? 'img' : undefined}
    >
      {title ? <title>{title}</title> : null}
      {PATHS[name] || PATHS.sparkle}
    </svg>
  );
}
