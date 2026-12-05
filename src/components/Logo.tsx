/** The gift-chart mark: one lead gift on top, then 2, then 3, the newest gift in brick. */
export function LogoMark({ size = 28, light = false }: { size?: number; light?: boolean }) {
  const ink = light ? "#efebe6" : "currentColor";
  const s = 6, g = 1.6; // square size and gap in a 24-unit box
  const rows = [1, 2, 3];
  const cells: { x: number; y: number; hot: boolean }[] = [];
  rows.forEach((n, r) => {
    const w = n * s + (n - 1) * g;
    const x0 = (24 - w) / 2;
    for (let i = 0; i < n; i++) cells.push({ x: x0 + i * (s + g), y: 2.4 + r * (s + g), hot: r === 2 && i === 2 });
  });
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      {cells.map((c, i) => (
        <rect key={i} x={c.x} y={c.y} width={s} height={s} fill={c.hot ? "#e0492b" : ink} />
      ))}
    </svg>
  );
}

export function Logo({ light = false, size = 28, sub }: { light?: boolean; size?: number; sub?: string }) {
  return (
    <span className="logo">
      <LogoMark size={size} light={light} />
      <span className="logotext">
        <span className="logoname">The Comprehensive Campaign</span>
        {sub && <span className="logosub">{sub}</span>}
      </span>
    </span>
  );
}
