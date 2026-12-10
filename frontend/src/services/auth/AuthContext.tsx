import { createContext, useContext, useEffect, useState, ReactNode } from 'react';
import { useAuthStore } from '../../store/authStore';
import { apiClient } from '../api/apiClient';
import type { User } from '../../shared/types/user';

interface AuthContextType {
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (email: string, password: string, rememberMe?: boolean) => Promise<void>;
  register: (data: RegisterData) => Promise<void>;
  logout: () => Promise<void>;
  forgotPassword: (email: string) => Promise<void>;
  resetPassword: (token: string, password: string, passwordConfirmation: string) => Promise<void>;
  verifyEmail: (token: string) => Promise<void>;
  resendVerification: () => Promise<void>;
  enable2FA: () => Promise<{ secret: string; qrCode: string; recoveryCodes: string[] }>;
  disable2FA: (code: string) => Promise<void>;
  updateProfile: (data: Partial<User>) => Promise<void>;
  updatePassword: (currentPassword: string, newPassword: string) => Promise<void>;
  refreshUser: () => Promise<void>;
}

interface RegisterData {
  first_name: string;
  last_name: string;
  email: string;
  password: string;
  password_confirmation: string;
  locale?: string;
  timezone?: string;
}

const AuthContext = createContext<AuthContextType | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const {
    user,
    isAuthenticated,
    isLoading,
    setUser,
    setTokens,
    setLoading,
    login: storeLogin,
    logout: storeLogout,
    updateUser: storeUpdateUser,
  } = useAuthStore();

  const [initializing, setInitializing] = useState(true);

  // Initialize auth on mount
  useEffect(() => {
    const initAuth = async () => {
      if (isAuthenticated && user) {
        setInitializing(false);
        return;
      }

      setLoading(true);
      try {
        const response = await apiClient.get('/auth/user');
        if (response.data?.data) {
          setUser(response.data.data);
        }
      } catch {
        // Not authenticated
        setUser(null);
      } finally {
        setLoading(false);
        setInitializing(false);
      }
    };

    initAuth();
  }, []);

  const login = async (email: string, password: string, rememberMe = false) => {
    setLoading(true);
    try {
      const response = await apiClient.post('/auth/login', {
        email,
        password,
        remember_me: rememberMe,
      });

      const { user, access_token, refresh_token } = response.data.data;
      storeLogin(user, access_token, refresh_token);
    } finally {
      setLoading(false);
    }
  };

  const register = async (data: RegisterData) => {
    setLoading(true);
    try {
      const response = await apiClient.post('/auth/register', data);
      if (response.data.data?.access_token) {
        const { user, access_token, refresh_token } = response.data.data;
        storeLogin(user, access_token, refresh_token);
      }
    } finally {
      setLoading(false);
    }
  };

  const logout = async () => {
    setLoading(true);
    try {
      await apiClient.post('/auth/logout');
    } finally {
      storeLogout();
      setLoading(false);
    }
  };

  const forgotPassword = async (email: string) => {
    await apiClient.post('/auth/forgot-password', { email });
  };

  const resetPassword = async (token: string, password: string, passwordConfirmation: string) => {
    await apiClient.post('/auth/reset-password', { token, password, password_confirmation: passwordConfirmation });
  };

  const verifyEmail = async (token: string) => {
    await apiClient.post('/auth/verify-email', { token });
  };

  const resendVerification = async () => {
    await apiClient.post('/auth/resend-verification');
  };

  const enable2FA = async () => {
    const response = await apiClient.post('/auth/two-factor');
    return response.data.data;
  };

  const disable2FA = async (code: string) => {
    await apiClient.delete('/auth/two-factor', { data: { code } });
  };

  const updateProfile = async (data: Partial<User>) => {
    const response = await apiClient.put('/auth/user', data);
    storeUpdateUser(response.data.data);
  };

  const updatePassword = async (currentPassword: string, newPassword: string) => {
    await apiClient.put('/auth/password', { current_password: currentPassword, password: newPassword, password_confirmation: newPassword });
  };

  const refreshUser = async () => {
    try {
      const response = await apiClient.get('/auth/user');
      setUser(response.data.data);
    } catch {
      // Ignore
    }
  };

  const value: AuthContextType = {
    user,
    isAuthenticated,
    isLoading: isLoading || initializing,
    login,
    register,
    logout,
    forgotPassword,
    resetPassword,
    verifyEmail,
    resendVerification,
    enable2FA,
    disable2FA,
    updateProfile,
    updatePassword,
    refreshUser,
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}