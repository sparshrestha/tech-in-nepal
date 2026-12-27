const WIDTH = 180;
const HEIGHT = 44;

const COLORS = {
  light: {
    bg: "#ffffff",
    border: "#e4e4e7",
    markBg: "#191817",
    markStroke: "#f7f4ed",
    sun: "#d84b38",
    eyebrow: "#71717a",
    title: "#09090b"
  },
  dark: {
    bg: "#0f0f12",
    border: "#27272a",
    markBg: "#18181b",
    markBorder: "#27272a",
    markStroke: "#fafafa",
    sun: "#d84b38",
    eyebrow: "#a1a1aa",
    title: "#fafafa"
  }
};

/** Draws a self-contained "Listed on Tech in Nepal" SVG badge in light or dark theme. */
export function renderBadgeSvg(theme = "light") {
  const colors = COLORS[theme];
  if (!colors) throw new Error(`Unknown badge theme "${theme}".`);

  const markBorder = colors.markBorder ? ` stroke="${colors.markBorder}"` : "";

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}" role="img" aria-label="Listed on Tech in Nepal" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', 'Noto Sans', Helvetica, Arial, sans-serif">
  <title>Listed on Tech in Nepal</title>
  <rect x="0.5" y="0.5" width="${WIDTH - 1}" height="${HEIGHT - 1}" rx="9.5" fill="${colors.bg}" stroke="${colors.border}" />
  <rect x="8" y="8" width="28" height="28" rx="7" fill="${colors.markBg}"${markBorder} />
  <g transform="translate(8 8) scale(0.4375)">
    <path d="M8 45 23 21l10 14 7-11 16 21M16 45h32" fill="none" stroke="${colors.markStroke}" stroke-linecap="round" stroke-linejoin="round" stroke-width="4.5" />
    <circle cx="49" cy="15" r="6" fill="${colors.sun}" />
  </g>
  <text x="46" y="18" fill="${colors.eyebrow}" font-size="8.5" font-weight="600" letter-spacing="0.08em">LISTED ON</text>
  <text x="46" y="33" fill="${colors.title}" font-size="14" font-weight="700" letter-spacing="-0.01em">Tech in Nepal</text>
</svg>
`;
}
