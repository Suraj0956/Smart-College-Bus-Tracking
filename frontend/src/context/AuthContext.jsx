import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import api from '../services/api';
import { connectSocket, disconnectSocket } from '../services/socket';

const AuthContext = createContext(null);

export const ROLE_HOME = {
  STUDENT: '/student',
  DRIVER: '/driver',
  ADMIN: '/admin',
  MANAGER: '/manager',
};

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(() => !!localStorage.getItem('token'));

  const clear = useCallback(() => {
    localStorage.removeItem('token');
    disconnectSocket();
    setUser(null);
  }, []);

  // Restore the session on page load.
  useEffect(() => {
    const token = localStorage.getItem('token');
    if (!token) return;
    let cancelled = false;
    api
      .get('/auth/me')
      .then((res) => {
        if (cancelled) return;
        setUser(res.data.user);
        connectSocket(token);
      })
      .catch(() => {
        if (!cancelled) clear();
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [clear]);

  // The API layer fires this when the server rejects the token.
  useEffect(() => {
    window.addEventListener('auth:logout', clear);
    return () => window.removeEventListener('auth:logout', clear);
  }, [clear]);

  const finishLogin = useCallback(async (token) => {
    localStorage.setItem('token', token);
    const res = await api.get('/auth/me');
    setUser(res.data.user);
    connectSocket(token);
    return res.data.user;
  }, []);

  const login = useCallback(
    async (email, password) => {
      const { data } = await api.post('/auth/login', { email, password });
      return finishLogin(data.token);
    },
    [finishLogin]
  );

  const register = useCallback(
    async (form) => {
      const { data } = await api.post('/auth/register', form);
      return finishLogin(data.token);
    },
    [finishLogin]
  );

  const refreshUser = useCallback(async () => {
    const res = await api.get('/auth/me');
    setUser(res.data.user);
    return res.data.user;
  }, []);

  const value = useMemo(
    () => ({ user, loading, login, register, logout: clear, refreshUser }),
    [user, loading, login, register, clear, refreshUser]
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);