import type { FormEvent, ReactNode } from 'react';
import type { AdminPortalKey } from '../constants/adminPortalTheme';
import { AdminPortalAuthLayout } from './AdminPortalAuthLayout';

export type AdminSetPasswordShellProps = {
  variant: AdminPortalKey;
  subtitle: string;
  error: string;
  loading: boolean;
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
  onCurrentPasswordChange: (value: string) => void;
  onNewPasswordChange: (value: string) => void;
  onConfirmPasswordChange: (value: string) => void;
  showCurrentPassword: boolean;
  showNewPassword: boolean;
  showConfirmPassword: boolean;
  onToggleCurrentPassword: () => void;
  onToggleNewPassword: () => void;
  onToggleConfirmPassword: () => void;
  onSubmit: (e: FormEvent) => void;
  submitLabel?: string;
  loadingLabel?: string;
  panelTitle?: string;
  footer?: ReactNode;
};

function PasswordField({
  id,
  label,
  value,
  onChange,
  show,
  onToggle,
  placeholder,
  autoComplete,
  minLength,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  show: boolean;
  onToggle: () => void;
  placeholder: string;
  autoComplete?: string;
  minLength?: number;
}) {
  return (
    <div className="admin-login-field">
      <label htmlFor={id}>{label}</label>
      <div className="admin-login-input-wrap">
        <input
          id={id}
          type={show ? 'text' : 'password'}
          className="admin-login-input admin-login-input--password"
          required
          minLength={minLength}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          autoComplete={autoComplete}
        />
        <button
          type="button"
          className="admin-login-toggle-pw"
          onClick={onToggle}
          aria-label={show ? 'Hide password' : 'Show password'}
        >
          <i className={`bi ${show ? 'bi-eye-slash' : 'bi-eye'}`} />
        </button>
      </div>
    </div>
  );
}

export function AdminSetPasswordShell({
  variant,
  subtitle,
  error,
  loading,
  currentPassword,
  newPassword,
  confirmPassword,
  onCurrentPasswordChange,
  onNewPasswordChange,
  onConfirmPasswordChange,
  showCurrentPassword,
  showNewPassword,
  showConfirmPassword,
  onToggleCurrentPassword,
  onToggleNewPassword,
  onToggleConfirmPassword,
  onSubmit,
  submitLabel = 'Set password & continue',
  loadingLabel = 'Setting password…',
  panelTitle = 'Set your password',
  footer,
}: AdminSetPasswordShellProps) {
  return (
    <AdminPortalAuthLayout
      variant={variant}
      panelTitle={panelTitle}
      panelSubtitle={subtitle}
      error={error}
      footer={footer}
    >
      <div className="admin-login-callout" role="note">
        <strong>First login</strong>
        <ul>
          <li>Use the temporary password from your welcome email</li>
          <li>Choose a new password with at least 8 characters</li>
        </ul>
      </div>

      <form onSubmit={onSubmit}>
        <PasswordField
          id={`${variant}-set-password-current`}
          label="Temporary password"
          value={currentPassword}
          onChange={onCurrentPasswordChange}
          show={showCurrentPassword}
          onToggle={onToggleCurrentPassword}
          placeholder="Temporary password"
          autoComplete="current-password"
        />
        <PasswordField
          id={`${variant}-set-password-new`}
          label="New password"
          value={newPassword}
          onChange={onNewPasswordChange}
          show={showNewPassword}
          onToggle={onToggleNewPassword}
          placeholder="At least 8 characters"
          autoComplete="new-password"
          minLength={8}
        />
        <PasswordField
          id={`${variant}-set-password-confirm`}
          label="Confirm new password"
          value={confirmPassword}
          onChange={onConfirmPasswordChange}
          show={showConfirmPassword}
          onToggle={onToggleConfirmPassword}
          placeholder="Re-enter new password"
          autoComplete="new-password"
          minLength={8}
        />

        <button type="submit" className="admin-login-submit" disabled={loading}>
          {loading ? loadingLabel : submitLabel}
        </button>
      </form>
    </AdminPortalAuthLayout>
  );
}

/** Full-page loading state matching admin login chrome */
export function AdminSetPasswordShellLoading({ variant }: { variant: AdminPortalKey }) {
  return (
    <AdminPortalAuthLayout variant={variant} panelTitle="Create your password" panelSubtitle="Loading…">
      <p className="admin-login-loading-text mb-0">Loading…</p>
    </AdminPortalAuthLayout>
  );
}