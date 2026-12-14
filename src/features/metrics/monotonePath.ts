// Curva suave (cúbica monótona: no "rebasa" ni baja de 0).
export type Pt = [number, number];

export function monotoneSegments(pts: Pt[]): string {
  const n = pts.length;
  if (n < 2) return "";

  const slopes: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    const dx = pts[i + 1][0] - pts[i][0];
    slopes.push(dx === 0 ? 0 : (pts[i + 1][1] - pts[i][1]) / dx);
  }

  const t: number[] = new Array(n).fill(0);
  t[0] = slopes[0];
  t[n - 1] = slopes[n - 2];
  for (let i = 1; i < n - 1; i++) {
    const a = slopes[i - 1];
    const b = slopes[i];
    t[i] = a * b <= 0 ? 0 : (2 * a * b) / (a + b);
  }

  let d = "";
  for (let i = 0; i < n - 1; i++) {
    const [x0, y0] = pts[i];
    const [x1, y1] = pts[i + 1];
    const dx = (x1 - x0) / 3;
    d += ` C${x0 + dx},${y0 + t[i] * dx} ${x1 - dx},${y1 - t[i + 1] * dx} ${x1},${y1}`;
  }
  return d;
}
