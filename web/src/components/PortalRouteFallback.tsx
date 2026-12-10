/** Shown while lazy-loaded admin portal route chunks download or auth initializes. */
export const PortalRouteFallback = () => (
  <div className="d-flex align-items-center justify-content-center min-h-screen">
    <span className="text-secondary">Loading…</span>
  </div>
);

export const PortalAuthLoading = PortalRouteFallback;