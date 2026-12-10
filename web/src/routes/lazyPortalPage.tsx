import { lazy, Suspense, type ComponentType, type LazyExoticComponent } from 'react';
import { PortalRouteFallback } from '../components/PortalRouteFallback';

/** Lazy-load a named export from a page module (per-route code splitting). */
export function lazyNamed<T extends Record<string, ComponentType<unknown>>>(
  factory: () => Promise<T>,
  exportName: keyof T & string,
): LazyExoticComponent<ComponentType<unknown>> {
  return lazy(() =>
    factory().then((module) => ({
      default: module[exportName] as ComponentType<unknown>,
    })),
  );
}

/** Lazy-load the default export from a page module. */
export function lazyDefault(factory: () => Promise<{ default: ComponentType<unknown> }>) {
  return lazy(factory);
}

type LazyPage = LazyExoticComponent<ComponentType<unknown>>;

export function PortalLazyPage({ page: Page }: { page: LazyPage }) {
  return (
    <Suspense fallback={<PortalRouteFallback />}>
      <Page />
    </Suspense>
  );
}