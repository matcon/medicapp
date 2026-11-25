'use client';

import React, { createContext, useContext, useEffect, useState } from 'react';
import { AuthUser, LoginResponse, UserRole, medicAppApi } from '@/lib/api';

interface AuthContextType {
  user: AuthUser | null;
  token: string | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  isPatient: boolean;
  isDoctor: boolean;
  isAdmin: boolean;
  login: (response: LoginResponse) => void;
  logout: () => void;
  loginAsDemoPatient: () => Promise<LoginResponse>;
  loginAsDemoDoctor: () => Promise<LoginResponse>;
  loginAsDemoAdmin: () => Promise<LoginResponse>;
}

const STORAGE_KEY = 'medicapp_auth_session_v1';

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed?.token && parsed?.user) {
          // Si el token almacenado ya expiró, purgar la sesión obsoleta
          if (parsed.expires_at && Date.now() >= parsed.expires_at) {
            localStorage.removeItem(STORAGE_KEY);
            setToken(null);
            setUser(null);
            return;
          }
          setToken(parsed.token);
          setUser(parsed.user);
        }
      }
    } catch {
      // Si falla lectura de localStorage, se inicia sin sesión
    } finally {
      setIsLoading(false);
    }
  }, []);

  // Escuchar eventos globales de sesión expirada disparados al recibir HTTP 401
  useEffect(() => {
    const handleAuthExpired = () => {
      setToken(null);
      setUser(null);
    };
    window.addEventListener('medicapp_auth_expired', handleAuthExpired);
    return () => window.removeEventListener('medicapp_auth_expired', handleAuthExpired);
  }, []);

  function login(response: LoginResponse) {
    if (response.access_token && response.user) {
      setToken(response.access_token);
      setUser(response.user);
      try {
        localStorage.setItem(
          STORAGE_KEY,
          JSON.stringify({
            token: response.access_token,
            user: response.user,
            expires_at: Date.now() + (response.expires_in || 86400) * 1000,
          })
        );
      } catch {
        // Ignorar errores de cuota en localStorage
      }
    }
  }

  function logout() {
    setToken(null);
    setUser(null);
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignorar
    }
  }

  async function loginAsDemoPatient(): Promise<LoginResponse> {
    const resp = await medicAppApi.login({
      rut: '18293847-5',
      password: 'MedicApp2026!',
      role_hint: 'PATIENT',
    });
    login(resp);
    return resp;
  }

  async function loginAsDemoDoctor(): Promise<LoginResponse> {
    const resp = await medicAppApi.login({
      rut: '15892410-2',
      password: 'MedicApp2026!',
      totp_code: '123456',
      role_hint: 'DOCTOR',
    });
    login(resp);
    return resp;
  }

  async function loginAsDemoAdmin(): Promise<LoginResponse> {
    const resp = await medicAppApi.login({
      rut: '12345678-5',
      password: 'MedicApp2026!',
      totp_code: '123456',
      role_hint: 'ADMIN',
    });
    login(resp);
    return resp;
  }

  const role = user?.role;
  const isPatient = role === 'PATIENT';
  const isDoctor = role === 'DOCTOR';
  const isAdmin = role === 'ADMIN';
  const isAuthenticated = Boolean(user && token);

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isLoading,
        isAuthenticated,
        isPatient,
        isDoctor,
        isAdmin,
        login,
        logout,
        loginAsDemoPatient,
        loginAsDemoDoctor,
        loginAsDemoAdmin,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextType {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth debe ser utilizado dentro de un AuthProvider');
  }
  return context;
}
