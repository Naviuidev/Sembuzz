import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AdminLoginShell } from '../components/AdminLoginShell';
import { useDataFetchAdminAuth } from '../contexts/DataFetchAdminAuthContext';

export const DataFetchAdminLogin = () => {
  const [loginId, setLoginId] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const { login, isAuthenticated } = useDataFetchAdminAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (isAuthenticated) {
      navigate('/data-fetch-admin/dashboard', { replace: true });
    }
  }, [isAuthenticated, navigate]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await login(loginId.trim(), password);
      navigate('/data-fetch-admin/dashboard', { replace: true });
    } catch (err: unknown) {
      const ax = err as { response?: { data?: { message?: string } }; message?: string };
      setError(ax.response?.data?.message || ax.message || 'Login failed. Please check your credentials.');
      setLoading(false);
    }
  };

  return (
    <AdminLoginShell
      variant="dataFetch"
      subtitle="Fetch university sources and run event syncs."
      error={error}
      loading={loading}
      identifierLabel="User ID"
      identifierType="text"
      identifierId="data-fetch-admin-login"
      identifierValue={loginId}
      onIdentifierChange={setLoginId}
      identifierPlaceholder="Enter your user ID"
      password={password}
      onPasswordChange={setPassword}
      showPassword={showPassword}
      onTogglePassword={() => setShowPassword((v) => !v)}
      onSubmit={handleSubmit}
    />
  );
};
