import { escapeHtml } from "./render-card.mjs";

const COLUMN = 180;
const HEIGHT = 84;
// GitHub's own text colours, since README.md shows these images on its page.
const COLORS = {
  light: { value: "#1f2328", label: "#59636e", line: "#d1d9e0" },
  dark: { value: "#f0f6fc", label: "#9198a1", line: "#3d444d" }
};

/** Draws a row of numbers for README.md: stats is a list of [value, label]. */
export function renderStatsSvg(stats, theme) {
  const colors = COLORS[theme];
  const width = stats.length * COLUMN;
  const columns = stats.map(([value, label], index) => {
    const center = index * COLUMN + COLUMN / 2;
    const divider =
      index > 0
        ? `<line x1="${index * COLUMN}" y1="16" x2="${index * COLUMN}" y2="${HEIGHT - 16}" stroke="${colors.line}" />`
        : "";
    return `  ${divider}<text x="${center}" y="42" fill="${colors.value}" font-size="34" font-weight="700">${escapeHtml(value)}</text><text x="${center}" y="67" fill="${colors.label}" font-size="15">${escapeHtml(label)}</text>`;
  });
  const summary = stats.map(([value, label]) => `${value} ${label}`).join(", ");

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${HEIGHT}" viewBox="0 0 ${width} ${HEIGHT}" role="img" aria-label="${escapeHtml(summary)}" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', 'Noto Sans', Helvetica, Arial, sans-serif" text-anchor="middle">
${columns.join("\n")}
</svg>
`;
}
