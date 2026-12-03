import React, { createContext, useContext, useEffect, useState } from 'react';
import { UserProfile } from '../types/index.ts';
import { auth, googleAuthProvider } from '../lib/firebase.ts';
import {
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  sendPasswordResetEmail,
} from 'firebase/auth';

interface AuthContextType {
  user: UserProfile | null;
  token: string | null;
  loading: boolean;
  isAdmin: boolean;
  loginWithGoogle: () => Promise<void>;
  loginWithEmail: (email: string, pass: string, isSignUp?: boolean) => Promise<void>;
  loginDemo: (role?: 'admin' | 'user') => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<UserProfile | null>(() => {
    const saved = localStorage.getItem('fin_user');
    return saved ? JSON.parse(saved) : null;
  });
  const [token, setToken] = useState<string | null>(() => {
    return localStorage.getItem('fin_token') || null;
  });
  const [loading, setLoading] = useState(true);

  // Sync token and user with backend
  const fetchBackendProfile = async (idToken: string) => {
    try {
      const res = await fetch('/api/auth/me', {
        headers: { Authorization: `Bearer ${idToken}` },
      });
      if (res.ok) {
        const data = await res.json();
        setUser(data.user);
        setToken(idToken);
        localStorage.setItem('fin_user', JSON.stringify(data.user));
        localStorage.setItem('fin_token', idToken);
      }
    } catch (err) {
      console.error('Failed to sync backend user:', err);
    }
  };

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      if (fbUser) {
        const idToken = await fbUser.getIdToken();
        await fetchBackendProfile(idToken);
      } else {
        // Only clear if not in demo token mode
        const savedToken = localStorage.getItem('fin_token');
        if (savedToken !== 'guest_demo_token' && !savedToken?.startsWith('demo_')) {
          setUser(null);
          setToken(null);
          localStorage.removeItem('fin_user');
          localStorage.removeItem('fin_token');
        }
      }
      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

  const loginWithGoogle = async () => {
    setLoading(true);
    try {
      const result = await signInWithPopup(auth, googleAuthProvider);
      const idToken = await result.user.getIdToken();
      await fetchBackendProfile(idToken);
    } catch (error: any) {
      console.error('Google Sign-in failed:', error);
      throw error;
    } finally {
      setLoading(false);
    }
  };

  const loginWithEmail = async (email: string, pass: string, isSignUp = false) => {
    setLoading(true);
    try {
      let fbUser;
      if (isSignUp) {
        const cred = await createUserWithEmailAndPassword(auth, email, pass);
        fbUser = cred.user;
      } else {
        const cred = await signInWithEmailAndPassword(auth, email, pass);
        fbUser = cred.user;
      }
      const idToken = await fbUser.getIdToken();
      await fetchBackendProfile(idToken);
    } catch (error: any) {
      console.error('Email sign in failed:', error);
      // If Firebase Auth project doesn't have email provider active, fallback to demo login for that email
      if (error.code === 'auth/operation-not-allowed' || error.code === 'auth/configuration-not-found') {
        await loginDemo('user');
        return;
      }
      throw error;
    } finally {
      setLoading(false);
    }
  };

  const loginDemo = async (role: 'admin' | 'user' = 'admin') => {
    setLoading(true);
    try {
      const email = role === 'admin' ? 'admin@financeiro.pro' : 'usuario@financeiro.pro';
      const name = role === 'admin' ? 'Administrador do Sistema' : 'Analista Financeiro';
      const res = await fetch('/api/auth/demo-login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role, email, name }),
      });
      if (res.ok) {
        const data = await res.json();
        setUser(data.user);
        setToken(data.token);
        localStorage.setItem('fin_user', JSON.stringify(data.user));
        localStorage.setItem('fin_token', data.token);
      }
    } catch (err) {
      console.error('Demo login failed:', err);
    } finally {
      setLoading(false);
    }
  };

  const resetPassword = async (email: string) => {
    await sendPasswordResetEmail(auth, email);
  };

  const logout = async () => {
    try {
      await signOut(auth);
    } catch {}
    setUser(null);
    setToken(null);
    localStorage.removeItem('fin_user');
    localStorage.removeItem('fin_token');
  };

  const isAdmin = user?.role === 'admin';

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        loading,
        isAdmin,
        loginWithGoogle,
        loginWithEmail,
        loginDemo,
        resetPassword,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within an AuthProvider');
  return context;
};
