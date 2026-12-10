/** Load Bootstrap JS only for admin portals (dropdowns/modals). Public routes use CSS utilities only. */
let bootstrapJsPromise: Promise<unknown> | null = null;

export function ensureBootstrapJs(): void {
  if (typeof window === 'undefined') return;
  if (!bootstrapJsPromise) {
    bootstrapJsPromise = import('bootstrap/dist/js/bootstrap.bundle.min.js');
  }
}