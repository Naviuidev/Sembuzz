import type { FormEvent, ReactNode } from 'react';
import type { AdminPortalKey } from '../constants/adminPortalTheme';
import { ADMIN_LOGIN_HERO_CONFIG } from '../constants/adminLoginHero';
import { AdminPortalAuthLayout } from './AdminPortalAuthLayout';

export type AdminLoginVariant = AdminPortalKey;

/** @deprecated Import from `../constants/adminLoginHero` */
export { ADMIN_LOGIN_HERO_CONFIG };

export type AdminLoginShellProps = {
  variant: AdminLoginVariant;
  subtitle: string;
  error: string;
  loading: boolean;
  identifierLabel: string;
  identifierType?: 'email' | 'text';
  identifierId: string;
  identifierValue: string;
  onIdentifierChange: (value: string) => void;
  identifierPlaceholder?: string;
  password: string;
  onPasswordChange: (value: string) => void;
  showPassword: boolean;
  onTogglePassword: () => void;
  onSubmit: (e: FormEvent) => void;
  forgotPasswordHref?: string;
  footer?: ReactNode;
};

export function AdminLoginShell({
  variant,
  subtitle,
  error,
  loading,
  identifierLabel,
  identifierType = 'text',
  identifierId,
  identifierValue,
  onIdentifierChange,
  identifierPlaceholder,
  password,
  onPasswordChange,
  showPassword,
  onTogglePassword,
  onSubmit,
  forgotPasswordHref,
  footer,
}: AdminLoginShellProps) {
  return (
    <AdminPortalAuthLayout
      variant={variant}
      panelTitle="Welcome Back!"
      panelSubtitle={subtitle}
      error={error}
      footer={footer}
    >
      <form onSubmit={onSubmit}>
        <div className="admin-login-field">
              <label htmlFor={identifierId}>{identifierLabel}</label>
              <div className="admin-login-input-wrap">
                <input
                  id={identifierId}
                  type={identifierType}
                  className="admin-login-input"
                  required
                  value={identifierValue}
                  onChange={(e) => onIdentifierChange(e.target.value)}
                  placeholder={identifierPlaceholder ?? identifierLabel}
                  autoComplete="username"
                />
              </div>
        </div>

        <div className="admin-login-field">
              <label htmlFor={`${identifierId}-password`}>Password</label>
              <div className="admin-login-input-wrap">
                <input
                  id={`${identifierId}-password`}
                  type={showPassword ? 'text' : 'password'}
                  className="admin-login-input admin-login-input--password"
                  required
                  value={password}
                  onChange={(e) => onPasswordChange(e.target.value)}
                  placeholder="Password"
                  autoComplete="current-password"
                />
                <button
                  type="button"
                  className="admin-login-toggle-pw"
                  onClick={onTogglePassword}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  <i className={`bi ${showPassword ? 'bi-eye-slash' : 'bi-eye'}`} />
                </button>
              </div>
        </div>

        <button type="submit" className="admin-login-submit" disabled={loading}>
          {loading ? 'Signing in…' : 'Login Now'}
        </button>

        {forgotPasswordHref ? (
          <div className="admin-login-forgot">
            Forget password? <a href={forgotPasswordHref}>Click here</a>
          </div>
        ) : null}
      </form>
    </AdminPortalAuthLayout>
  );
}
