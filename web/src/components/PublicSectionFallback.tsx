/** Lightweight placeholder while a lazy public section chunk loads. */
export function PublicSectionFallback({ label = 'Loading…' }: { label?: string }) {
  return (
    <div className="d-flex align-items-center justify-content-center py-5 text-secondary" aria-busy="true">
      <span>{label}</span>
    </div>
  );
}