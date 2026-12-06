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
  isPharmacist: boolean;
  isAdmin: boolean;
  institution: InstitutionConfig;
  toggleSchedulingOnly: (schedulingOnly: boolean) => Promise<void>;
  login: (response: LoginResponse) => void;
  logout: () => void;
  loginAsDemoPatient: () => Promise<LoginResponse>;
  loginAsDemoDoctor: () => Promise<LoginResponse>;
  loginAsDemoReceptionist: () => Promise<LoginResponse>;
  loginAsDemoPharmacist: () => Promise<LoginResponse>;
  loginAsDemoAdmin: () => Promise<LoginResponse>;
  loginWithClaveUnicaDemo: () => Promise<LoginResponse>;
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
    medicAppApi
      .getInstitution()
      .then((inst) => {
        if (active) {
          if (
            inst.name === 'Centro Médico IACHI Chillán' ||
            inst.name === 'Centro Medico IACHI Chillan'
          ) {
            inst.name = 'Servicios Tecnológicos Integrales Medicapp';
          }
          setInstitution(inst);
        }
      })
      .catch(() => {
        // mantiene configuración local
      });

    const handleStoreSync = () => {
      setInstitution(readInstitutionDemo());
    };
    window.addEventListener(DEMO_STORE_EVENT, handleStoreSync);
    return () => {
      active = false;
      window.removeEventListener(DEMO_STORE_EVENT, handleStoreSync);
    };
  }, []);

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

  async function loginAsDemoReceptionist(): Promise<LoginResponse> {
    const resp = await medicAppApi.login({
      rut: '16901234-2',
      password: 'MedicApp2026!',
      role_hint: 'RECEPTIONIST',
    });
    login(resp);
    return resp;
  }

  async function loginAsDemoPharmacist(): Promise<LoginResponse> {
    const resp = await medicAppApi.login({
      rut: '17456891-K',
      password: 'MedicApp2026!',
      role_hint: 'PHARMACIST',
    });
    login(resp);
    return resp;
  }

  async function loginWithClaveUnicaDemo(): Promise<LoginResponse> {
    const resp = await medicAppApi.loginWithClaveUnica();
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
  const isReceptionist = role === 'RECEPTIONIST';
  const isPharmacist = role === 'PHARMACIST';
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
        isPharmacist,
        isAdmin,
        institution,
        toggleSchedulingOnly,
        login,
        logout,
        loginAsDemoPatient,
        loginAsDemoDoctor,
        loginAsDemoReceptionist,
        loginAsDemoPharmacist,
        loginAsDemoAdmin,
        loginWithClaveUnicaDemo,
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
