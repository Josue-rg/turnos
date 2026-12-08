import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api } from './api.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(undefined); // undefined = comprobando sesión

  const refresh = useCallback(async () => {
    try {
      setUser(await api('/auth/me'));
    } catch {
      setUser(null);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  // Si la sesión expira a media navegación, cualquier 401 devuelve al login.
  useEffect(() => {
    const onExpired = () => setUser(null);
    window.addEventListener('turnos:auth-expired', onExpired);
    return () => window.removeEventListener('turnos:auth-expired', onExpired);
  }, []);

  const login = useCallback(async (email, password) => {
    const logged = await api('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    setUser(logged);
    return logged;
  }, []);

  const signup = useCallback(async (payload) => {
    const created = await api('/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    setUser(created);
    return created;
  }, []);

  const setup = useCallback(async (payload) => {
    const created = await api('/auth/setup', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    setUser(created);
    return created;
  }, []);

  const logout = useCallback(async () => {
    try {
      await api('/auth/logout', { method: 'POST' });
    } finally {
      setUser(null);
    }
  }, []);

  const value = useMemo(
    () => ({
      user,
      loading: user === undefined,
      login,
      signup,
      setup,
      logout,
      isStaff: user?.role === 'SUPERADMIN' || user?.role === 'RECEPCIONISTA',
      isAdmin: user?.role === 'SUPERADMIN',
      isSpecialist: user?.role === 'ESPECIALISTA',
      canManageAgenda:
        user?.role === 'SUPERADMIN' ||
        user?.role === 'RECEPCIONISTA' ||
        user?.role === 'ESPECIALISTA',
    }),
    [user, login, signup, setup, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth debe usarse dentro de AuthProvider');
  return ctx;
}
