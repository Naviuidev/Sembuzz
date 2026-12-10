import { useEffect, type CSSProperties, type ReactNode } from 'react';
import { ensureBootstrapJs } from '../bootstrapClient';
import '../styles/admin-login.css';
import {
  ADMIN_PORTAL_ACCENTS,
  ADMIN_PORTAL_LABELS,
  type AdminPortalKey,
} from '../constants/adminPortalTheme';
import { ADMIN_LOGIN_HERO_CONFIG } from '../constants/adminLoginHero';

export type AdminPortalAuthLayoutProps = {
  variant: AdminPortalKey;
  panelTitle: string;
  panelSubtitle: ReactNode;
  error?: string;
  children: ReactNode;
  footer?: ReactNode;
};

export function AdminPortalAuthLayout({
  variant,
  panelTitle,
  panelSubtitle,
  error,
  children,
  footer,
}: AdminPortalAuthLayoutProps) {
  useEffect(() => {
    ensureBootstrapJs();
  }, []);

  const meta = ADMIN_LOGIN_HERO_CONFIG[variant];
  const accent = ADMIN_PORTAL_ACCENTS[variant as AdminPortalKey];
  const badge = ADMIN_PORTAL_LABELS[variant as AdminPortalKey];
  const year = new Date().getFullYear();
  const style = { '--admin-accent': accent } as CSSProperties;

  return (
    <div className="admin-login-page" style={style}>
      <aside className="admin-login-hero">
        <div className="admin-login-hero-noise" aria-hidden />
        <div className="admin-login-hero-curves" aria-hidden>
          <span />
          <span />
          <span />
        </div>
        <div className="admin-login-hero-body">
          <div className="admin-login-hero-icon" aria-hidden>
            ✦
          </div>
          <h1>{meta.heroGreeting}</h1>
          <p>{meta.heroSubtitle}</p>
        </div>
        <p className="admin-login-hero-footer">© {year} SemBuzz. All rights reserved.</p>
      </aside>

      <main className="admin-login-panel">
        <div className="admin-login-form-wrap">
          <div className="admin-login-logo">SemBuzz</div>
          <h2>{panelTitle}</h2>
          <p className="admin-login-subtitle">
            <strong>{badge}</strong>
            {' · '}
            {panelSubtitle}
          </p>

          {error ? (
            <div className="admin-login-error" role="alert">
              {error}
            </div>
          ) : null}

          {children}

          {footer ? <div className="admin-login-footer">{footer}</div> : null}
        </div>
      </main>
    </div>
  );
}