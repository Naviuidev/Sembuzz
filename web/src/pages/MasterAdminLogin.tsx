import { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AdminLoginShell } from '../components/AdminLoginShell';
import { useMasterAdminAuth } from '../contexts/MasterAdminAuthContext';
import { defaultPortalPathForUser } from '../utils/masterAdminPortalAccess';
import { getApiErrorMessage } from '../utils/apiError';

export const MasterAdminLogin = () => {
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [inviteCleared, setInviteCleared] = useState(false);
  const { login, logout, isAuthenticated, user, loading: authLoading } = useMasterAdminAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const inviteHandled = useRef(false);
  const inviteFlow = searchParams.get('invite') === '1';

  useEffect(() => {
    if (!inviteFlow || inviteHandled.current || authLoading) return;
    inviteHandled.current = true;
    logout();
    setInviteCleared(true);
    setSearchParams({}, { replace: true });
  }, [inviteFlow, authLoading, logout, setSearchParams]);

  useEffect(() => {
    if (inviteFlow && !inviteCleared) return;
    if (isAuthenticated && user) {
      navigate(
        user.isFirstLogin && user.role === 'school_master_admin'
          ? '/master-admin/set-password'
          : defaultPortalPathForUser(user),
        { replace: true },
      );
    }
  }, [isAuthenticated, user, navigate, inviteFlow, inviteCleared]);

  if (inviteFlow && !inviteCleared) {
    return <div className="d-flex align-items-center justify-content-center min-h-screen">Loading…</div>;
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const loggedIn = await login(identifier, password);
      navigate(
        loggedIn.isFirstLogin && loggedIn.role === 'school_master_admin'
          ? '/master-admin/set-password'
          : defaultPortalPathForUser(loggedIn),
        { replace: true },
      );
    } catch (err: unknown) {
      setError(getApiErrorMessage(err, 'Login failed. Please check your credentials.'));
      setLoading(false);
    }
  };

  return (
    <AdminLoginShell
      variant="master"
      subtitle="Platform master: use your Sembuzz ID. School master admin: use the email from your invite."
      error={error}
      loading={loading}
      identifierLabel="User ID"
      identifierId="master-admin-identifier"
      identifierValue={identifier}
      onIdentifierChange={setIdentifier}
      identifierPlaceholder="Sembuzz or school admin email"
      password={password}
      onPasswordChange={setPassword}
      showPassword={showPassword}
      onTogglePassword={() => setShowPassword((v) => !v)}
      onSubmit={handleSubmit}
      footer={<a href="/">← Back to public site</a>}
    />
  );
};
