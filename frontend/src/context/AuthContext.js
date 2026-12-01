import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  getCurrentUser,
  login as loginRequest,
  logout as logoutRequest,
  registerUser,
} from '../services/api';

const TOKEN_KEY = 'smart-traffic-token';
const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(Boolean(localStorage.getItem(TOKEN_KEY)));

  useEffect(() => {
    if (!localStorage.getItem(TOKEN_KEY)) return undefined;
    let mounted = true;
    getCurrentUser()
      .then(({ user: currentUser }) => mounted && setUser(currentUser))
      .catch(() => {
        localStorage.removeItem(TOKEN_KEY);
        if (mounted) setUser(null);
      })
      .finally(() => mounted && setLoading(false));
    return () => { mounted = false; };
  }, []);

  const login = async (role, credentials) => {
    const result = await loginRequest(role, credentials);
    localStorage.setItem(TOKEN_KEY, result.token);
    setUser(result.user);
    return result.user;
  };

  const register = async (details) => {
    const result = await registerUser(details);
    localStorage.setItem(TOKEN_KEY, result.token);
    setUser(result.user);
    return result.user;
  };

  const logout = async () => {
    try {
      if (localStorage.getItem(TOKEN_KEY)) await logoutRequest();
    } finally {
      localStorage.removeItem(TOKEN_KEY);
      setUser(null);
    }
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, register, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside AuthProvider');
  return context;
}
