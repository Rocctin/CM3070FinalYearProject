import React, { createContext, useState, useContext, useEffect, useCallback, useMemo } from 'react';
import api from './api';

const AuthContext = createContext();

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return context;
};

// Validate JWT token structure (basic check)
const isTokenValid = (token) => {
  if (!token || typeof token !== 'string') return false;
  
  const parts = token.split('.');
  if (parts.length !== 3) return false;
  
  try {
    // Decode payload to check expiration
    const payload = JSON.parse(atob(parts[1]));
    if (payload.exp && Date.now() >= payload.exp * 1000) {
      return false; // Token expired
    }
    return true;
  } catch {
    return false;
  }
};

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const persistUser = useCallback((userData) => {
    localStorage.setItem('user', JSON.stringify(userData));
    setUser(userData);
  }, []);

  const clearAuth = useCallback(() => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    setUser(null);
  }, []);

  useEffect(() => {
    // Check if user is logged in and token is valid
    const token = localStorage.getItem('token');
    const savedUser = localStorage.getItem('user');
    
    if (token && savedUser) {
      if (isTokenValid(token)) {
        try {
          setUser(JSON.parse(savedUser));
        } catch {
          clearAuth();
        }
      } else {
        // Token invalid or expired, clear auth
        clearAuth();
      }
    }
    setLoading(false);
  }, [clearAuth]);

  const refreshUser = useCallback(async () => {
    const token = localStorage.getItem('token');
    if (!token || !isTokenValid(token)) {
      clearAuth();
      return null;
    }

    try {
      const response = await api.get('/auth/me');
      persistUser(response.data.user);
      return response.data.user;
    } catch {
      clearAuth();
      return null;
    }
  }, [clearAuth, persistUser]);

  const login = useCallback(async (username, password) => {
    const response = await api.post('/auth/login', { username, password });
    const { token, user: userData } = response.data;
    
    localStorage.setItem('token', token);
    persistUser(userData);
    
    return userData;
  }, [persistUser]);

  const register = useCallback(async (username, email, password) => {
    const response = await api.post('/auth/register', { username, email, password });
    return response.data;
  }, []);

  const verifyEmail = useCallback(async (token) => {
    const response = await api.post('/auth/verify-email', { token });
    return response.data;
  }, []);

  const resendVerification = useCallback(async (identifier) => {
    const response = await api.post('/auth/resend-verification', { identifier });
    return response.data;
  }, []);

  const logout = useCallback(() => {
    clearAuth();
  }, [clearAuth]);

  const value = useMemo(() => ({
    user,
    login,
    register,
    verifyEmail,
    resendVerification,
    refreshUser,
    logout,
    isAuthenticated: !!user,
    isLeader: user?.role === 'leader',
    isOfficer: user?.role === 'officer' || user?.role === 'leader'
  }), [user, login, register, verifyEmail, resendVerification, refreshUser, logout]);

  return (
    <AuthContext.Provider value={value}>
      {!loading && children}
    </AuthContext.Provider>
  );
};
