import React, { createContext, useContext, useState, useEffect } from 'react';
import type { User } from '../types';
import { api } from '../api';
import { track } from '../utils/analytics';

interface AuthContextType {
  user: User | null;
  token: string | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<User>;
  googleLogin: (credential: string) => Promise<void>;
  register: (data: { name: string; email: string; password: string; phone?: string; address?: string; emailCode?: string }) => Promise<void>;
  setAuthSession: (user: User, token: string) => void;
  logout: () => void;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const getSavedToken = () => localStorage.getItem('brisketbox_token') || localStorage.getItem('frost_token');
  const [token, setToken] = useState<string | null>(getSavedToken());
  const [loading, setLoading] = useState<boolean>(true);

  const refreshUser = async () => {
    const savedToken = getSavedToken();
    try {
      if (!savedToken) {
        setUser(null);
        return;
      }
      // A network drop or server error says nothing about the sign-in, so try again before giving up.
      for (const wait of [1000, 3000, null]) {
        try {
          setUser(await api.getCurrentUser());
          return;
        } catch (err) {
          const status = (err as { status?: number }).status;
          if (status === 401 || status === 403) {
            console.warn('Session expired or not authenticated:', err);
            localStorage.removeItem('brisketbox_token');
            localStorage.removeItem('frost_token');
            setToken(null);
            setUser(null);
            return;
          }
          if (wait === null) {
            console.warn('Could not check the session, keeping the saved sign-in:', err);
            return;
          }
          await new Promise(resolve => setTimeout(resolve, wait));
          if (getSavedToken() !== savedToken) return; // signed out or in again meanwhile
        }
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    refreshUser();
  }, []);

  const login = async (email: string, password: string): Promise<User> => {
    const data = await api.login(email, password);
    localStorage.setItem('brisketbox_token', data.token);
    setToken(data.token);
    setUser(data.user);
    return data.user;
  };

  const googleLogin = async (credential: string) => {
    const data = await api.googleLogin(credential);
    localStorage.setItem('brisketbox_token', data.token);
    setToken(data.token);
    setUser(data.user);
  };

  const register = async (data: { name: string; email: string; password: string; phone?: string; address?: string; emailCode?: string }) => {
    const res = await api.register(data);
    track('sign_up', { method: 'email' });
    localStorage.setItem('brisketbox_token', res.token);
    setToken(res.token);
    setUser(res.user);
  };

  const setAuthSession = (newUser: User, newToken: string) => {
    localStorage.setItem('brisketbox_token', newToken);
    setToken(newToken);
    setUser(newUser);
  };

  const logout = () => {
    localStorage.removeItem('brisketbox_token');
    localStorage.removeItem('frost_token');
    setToken(null);
    setUser(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        loading,
        login,
        googleLogin,
        register,
        setAuthSession,
        logout,
        refreshUser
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
