'use client';

import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { AuthUser, InstitutionConfig, LoginResponse, medicAppApi } from '@/lib/api';
import { DEFAULT_INSTITUTION, DEMO_STORE_EVENT, readInstitutionDemo } from '@/lib/demoStore';

interface AuthContextType {
  user: AuthUser | null;
  token: string | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  isPatient: boolean;
  isDoctor: boolean;
  isReceptionist: boolean;
  isAdmin: boolean;
  institution: InstitutionConfig;
  toggleSchedulingOnly: (schedulingOnly: boolean) => Promise<void>;
  login: (response: LoginResponse) => void;
  logout: () => void;
  loginAsDemoPatient: () => Promise<LoginResponse>;
  loginAsDemoDoctor: () => Promise<LoginResponse>;
  loginAsDemoReceptionist: () => Promise<LoginResponse>;
  loginAsDemoAdmin: () => Promise<LoginResponse>;
}

const STORAGE_KEY = 'medicapp_auth_session_v1';

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [institution, setInstitution] = useState<InstitutionConfig>(DEFAULT_INSTITUTION);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed?.token && parsed?.user) {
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

  useEffect(() => {
    let active = true;
    setInstitution(readInstitutionDemo());
    if (token) {
      medicAppApi
        .getInstitution()
        .then((inst) => {
          if (active) setInstitution(inst);
        })
        .catch(() => {
          // mantiene configuración local para la demostración
        });
    }

    const handleStoreSync = () => {
      setInstitution(readInstitutionDemo());
    };
    window.addEventListener(DEMO_STORE_EVENT, handleStoreSync);
    return () => {
      active = false;
      window.removeEventListener(DEMO_STORE_EVENT, handleStoreSync);
    };
  }, [token]);

  useEffect(() => {
    const handleAuthExpired = () => {
      setToken(null);
      setUser(null);
    };
    window.addEventListener('medicapp_auth_expired', handleAuthExpired);
    return () => window.removeEventListener('medicapp_auth_expired', handleAuthExpired);
  }, []);

  const toggleSchedulingOnly = useCallback(async (schedulingOnly: boolean) => {
    const updated = await medicAppApi.updateInstitutionMode(schedulingOnly);
    setInstitution(updated);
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

  function makeDemoLogin(role: import('@/lib/api').UserRole, profile: { id: string; first_name: string; last_name: string; email: string }, rut: string): LoginResponse {
    return {
      access_token: 'demo.jwt.solo-front',
      token_type: 'Bearer',
      expires_in: 86400,
      requires_2fa: false,
      user: { ...profile, rut, role, is_2fa_enabled: false },
      demo_mode: true,
    };
  }

  async function loginAsDemoPatient(): Promise<LoginResponse> {
    const resp = makeDemoLogin('PATIENT', { id: 'b2222222-2222-4222-8222-222222222222', first_name: 'Juan', last_name: 'Pérez Morales', email: 'juan.perez@nuble.cl' }, '18293847-5');
    login(resp); return resp;
  }

  async function loginAsDemoDoctor(): Promise<LoginResponse> {
    const resp = makeDemoLogin('DOCTOR', { id: 'usr-doc-101', first_name: 'Marcela', last_name: 'Gonzalez Rojas', email: 'mgonzalez@iachi.cl' }, '15892410-2');
    login(resp); return resp;
  }

  async function loginAsDemoReceptionist(): Promise<LoginResponse> {
    const resp = makeDemoLogin('RECEPTIONIST', { id: 'f1111111-1111-4111-8111-111111111111', first_name: 'Sofía', last_name: 'Morales Vera', email: 'recepcion@iachi.cl' }, '16901234-5');
    login(resp); return resp;
  }

  async function loginAsDemoAdmin(): Promise<LoginResponse> {
    const resp = makeDemoLogin('ADMIN', { id: 'usr-adm-001', first_name: 'Pedro M.', last_name: 'Contreras Lagos', email: 'dpo@iachi.cl' }, '12345678-5');
    login(resp); return resp;
  }

  const role = user?.role;
  const isPatient = role === 'PATIENT';
  const isDoctor = role === 'DOCTOR';
  const isReceptionist = role === 'RECEPTIONIST';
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
        isReceptionist,
        isAdmin,
        institution,
        toggleSchedulingOnly,
        login,
        logout,
        loginAsDemoPatient,
        loginAsDemoDoctor,
        loginAsDemoReceptionist,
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
