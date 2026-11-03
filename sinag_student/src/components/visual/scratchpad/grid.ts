/** Independent open line segments: never close/fill cells. Keep 24px spacing on any canvas. */
export function paperGrid(width: number, height: number): string {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) return '';
  const spacing = Math.max(24, Math.max(width, height) / 120);
  const lines: string[] = [];
  for (let x = spacing; x < width; x += spacing) lines.push(`M${x / width * 1000} 0 V1000`);
  for (let y = spacing; y < height; y += spacing) lines.push(`M0 ${y / height * 1000} H1000`);
  return lines.join(' ');
}
