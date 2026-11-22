export default function SinagSolarBackdrop({ subtle = false }) {
  return (
    <div
      className={`solar-backdrop${subtle ? ' solar-backdrop-subtle' : ''}`}
      aria-hidden="true"
    >
      {/* 48s slowly rotating volumetric conic light beam */}
      <div className="solar-conic-beam" />
    </div>
  );
}
