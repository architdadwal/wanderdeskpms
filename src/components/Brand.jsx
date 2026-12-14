export default function Brand({ light }) {
  return (
    <div className={`brand ${light ? 'brand-light' : ''}`}>
      <svg viewBox="0 0 64 64" width="30" height="30" aria-hidden="true">
        <rect width="64" height="64" rx="14" fill="#1F5C4E" />
        <path d="M10 46 L26 22 L34 34 L40 26 L54 46 Z" fill="#E8A33D" />
        <circle cx="46" cy="16" r="5" fill="#fff" />
      </svg>
      <span>Wanderdesk</span>
    </div>
  );
}
