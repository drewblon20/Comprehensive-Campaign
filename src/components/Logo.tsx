/** The CC monogram: navy tile, gold frame, "CC" and a campaign progress bar. */
export function LogoMark({ size = 28 }: { size?: number; light?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true" focusable="false" className="logomark">
      <rect x="1.5" y="1.5" width="45" height="45" rx="9" fill="#0c1a33" stroke="#e6b43c" strokeWidth="3" />
      <text x="24" y="28.5" textAnchor="middle" fontFamily="Inter, system-ui, sans-serif" fontWeight="900" fontSize="19" letterSpacing="-0.5" fill="#f5f7fb">CC</text>
      <rect x="11" y="34" width="26" height="3.4" rx="1.7" fill="#2a3f66" />
      <rect x="11" y="34" width="19" height="3.4" rx="1.7" fill="#e6b43c" />
    </svg>
  );
}

export function Logo({ light = false, size = 28, sub }: { light?: boolean; size?: number; sub?: string }) {
  return (
    <span className={"logo" + (light ? " light" : "")}>
      <LogoMark size={size} />
      <span className="logotext">
        <span className="logoname">The Comprehensive <b>Campaign</b></span>
        {sub && <span className="logosub">{sub}</span>}
      </span>
    </span>
  );
}
