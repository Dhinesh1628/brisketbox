import React, { createContext, useContext, useState, useEffect } from 'react';
import { api } from '../services/api';
import { consumeWebGoogleCallback } from '../services/googleSignIn';
import type { User } from '@brisketbox/shared';
import { track } from '../services/analytics';

// GET /auth/me answers with the account itself (not wrapped in `user`, unlike sign-in).
const accountFrom = (res: any): User | null => res?.user ?? (res?.id ? res : null);

interface AuthContextType {
  user: User | null;
  token: string | null;
  isLoading: boolean;
  login: (emailOrPhone: string, password: string) => Promise<void>;
  register: (payload: { name: string; email: string; password: string; phone?: string; emailCode?: string }) => Promise<void>;
  loginWithOtp: (phone: string, code: string) => Promise<void>;
  loginWithGoogle: (idToken: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    (async () => {
    try {
      const webGoogleToken = consumeWebGoogleCallback();
      if (webGoogleToken) {
        const res = await api.googleLogin(webGoogleToken);
        if (res.token) {
          setToken(res.token);
          setUser(res.user);
        }
        return;
      }
      const storedToken = await api.initToken();
      if (storedToken) {
        const me = accountFrom(await api.getMe());
        if (me) {
          setToken(storedToken);
          setUser(me);
        } else {
          await api.setToken(null);
          setToken(null);
          setUser(null);
        }
      }
    } catch (e) {
      setToken(null);
      setUser(null);
      if (__DEV__) {
        console.log('Session restore error or server unreachable:', e);
      }
    } finally {
      setIsLoading(false);
    }
    })();
  }, []);

  // A saved login the server no longer accepts: sign out instead of leaving a half-working session.
  useEffect(() => {
    api.onUnauthorized = async () => {
      await api.setToken(null);
      setToken(null);
      setUser(null);
    };
    return () => { api.onUnauthorized = null; };
  }, []);

  // isLoading only covers restoring a saved session at startup. The sign-in screens show their own
  // progress, so these must not flip it (that would blank the screen and lose what was typed).
  const login = async (emailOrPhone: string, password: string) => {
    const res = await api.login(emailOrPhone, password);
    if (res.token) {
      setToken(res.token);
      setUser(res.user);
    }
  };

  const register = async (payload: { name: string; email: string; password: string; phone?: string; emailCode?: string }) => {
    const res = await api.register(payload);
    if (res.token) {
      track('sign_up');
      setToken(res.token);
      setUser(res.user);
    }
  };

  const loginWithOtp = async (phone: string, code: string) => {
    const res = await api.verifyOtp(phone, code);
    if (res.token) {
      setToken(res.token);
      setUser(res.user);
    }
  };

  const loginWithGoogle = async (idToken: string) => {
    const res = await api.googleLogin(idToken);
    if (res.token) {
      setToken(res.token);
      setUser(res.user);
    }
  };

  const logout = async () => {
    await api.setToken(null);
    setToken(null);
    setUser(null);
  };

  const refreshUser = async () => {
    try {
      const me = accountFrom(await api.getMe());
      if (me) {
        setUser(me);
      }
    } catch (e) {
      if (__DEV__) {
        console.log('Error refreshing user profile:', e);
      }
    }
  };

  return (
    <AuthContext.Provider value={{ user, token, isLoading, login, register, loginWithOtp, loginWithGoogle, logout, refreshUser }}>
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
