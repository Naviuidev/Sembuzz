import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AdminSetPasswordShell,
  AdminSetPasswordShellLoading,
} from '../components/AdminSetPasswordShell';
import { useMasterAdminAuth } from '../contexts/MasterAdminAuthContext';
import { defaultPortalPathForUser } from '../utils/masterAdminPortalAccess';
import { getApiErrorMessage } from '../utils/apiError';

export const MasterAdminSetPassword = () => {
  const { user, isAuthenticated, loading, setPassword } = useMasterAdminAuth();
  const navigate = useNavigate();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [showPasswords, setShowPasswords] = useState({
    current: false,
    new: false,
    confirm: false,
  });

  useEffect(() => {
    if (!loading && !isAuthenticated) {
      navigate('/master-admin/login', { replace: true });
      return;
    }
    if (!loading && user && user.role === 'school_master_admin' && !user.isFirstLogin) {
      navigate(defaultPortalPathForUser(user), { replace: true });
    }
  }, [loading, isAuthenticated, user, navigate]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (newPassword !== confirmPassword) {
      setError('New password and confirm password do not match.');
      return;
    }
    if (newPassword.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    setSubmitting(true);
    try {
      const updated = await setPassword(currentPassword, newPassword, confirmPassword);
      navigate(defaultPortalPathForUser(updated), { replace: true });
    } catch (err: unknown) {
      setError(getApiErrorMessage(err, 'Could not set password.'));
      setSubmitting(false);
    }
  };

  if (loading) {
    return <AdminSetPasswordShellLoading variant="master" />;
  }

  if (!isAuthenticated) {
    return null;
  }

  const subtitle = user?.schoolName
    ? `First sign-in for ${user.schoolName}. Use the temporary password from your welcome email.`
    : 'Use the temporary password from your welcome email, then choose a new password.';

  return (
    <AdminSetPasswordShell
      variant="master"
      subtitle={subtitle}
      error={error}
      loading={submitting}
      currentPassword={currentPassword}
      newPassword={newPassword}
      confirmPassword={confirmPassword}
      onCurrentPasswordChange={setCurrentPassword}
      onNewPasswordChange={setNewPassword}
      onConfirmPasswordChange={setConfirmPassword}
      showCurrentPassword={showPasswords.current}
      showNewPassword={showPasswords.new}
      showConfirmPassword={showPasswords.confirm}
      onToggleCurrentPassword={() => setShowPasswords((s) => ({ ...s, current: !s.current }))}
      onToggleNewPassword={() => setShowPasswords((s) => ({ ...s, new: !s.new }))}
      onToggleConfirmPassword={() => setShowPasswords((s) => ({ ...s, confirm: !s.confirm }))}
      onSubmit={handleSubmit}
      panelTitle="Create your password"
      submitLabel="Save and continue"
      loadingLabel="Saving…"
      footer={<a href="/master-admin/login">← Back to login</a>}
    />
  );
};