import React, { createContext, useContext, useState, useEffect } from 'react';
import { authApi } from '../services/api';

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(() => {
    try {
      const saved = localStorage.getItem('zencity_user');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const [token, setToken] = useState(() => localStorage.getItem('zencity_token'));
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const initAuth = async () => {
      if (token) {
        try {
          const res = await authApi.getMe();
          if (res.data.success) {
            setUser(res.data.user);
            localStorage.setItem('zencity_user', JSON.stringify(res.data.user));
          }
        } catch (err) {
          const status = err.response?.status;
          console.warn('Session verification failed:', err.message);
          // Only end the session when the server says the credentials are invalid.
          // A 429, 5xx or network error is transient: keep the cached session.
          if (status === 401 || status === 403) {
            logout();
          }
        }
      }
      setLoading(false);
    };
    initAuth();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  const login = async (email, password) => {
    const res = await authApi.login({ email, password });
    if (res.data.success) {
      setToken(res.data.token);
      setUser(res.data.user);
      localStorage.setItem('zencity_token', res.data.token);
      localStorage.setItem('zencity_user', JSON.stringify(res.data.user));
      return res.data.user;
    }
    throw new Error(res.data.message || 'Login failed');
  };

  const register = async (userData) => {
    const res = await authApi.register(userData);
    if (res.data.success) {
      setToken(res.data.token);
      setUser(res.data.user);
      localStorage.setItem('zencity_token', res.data.token);
      localStorage.setItem('zencity_user', JSON.stringify(res.data.user));
      return res.data.user;
    }
    throw new Error(res.data.message || 'Registration failed');
  };

  // Keeps the cached profile in sync after the user edits it
  const updateUser = (nextUser) => {
    setUser(nextUser);
    localStorage.setItem('zencity_user', JSON.stringify(nextUser));
  };

  // Swaps in the token issued after a password change (other sessions were revoked)
  const replaceToken = (nextToken) => {
    setToken(nextToken);
    localStorage.setItem('zencity_token', nextToken);
  };

  const logout = async () => {
    try {
      if (token) {
        await authApi.logout();
      }
    } catch (err) {
      console.warn('Backend logout notification failed:', err.message);
    } finally {
      setToken(null);
      setUser(null);
      localStorage.removeItem('zencity_token');
      localStorage.removeItem('zencity_user');
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        loading,
        isAuthenticated: !!user,
        role: user ? user.role : null,
        login,
        register,
        logout,
        updateUser,
        replaceToken,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
