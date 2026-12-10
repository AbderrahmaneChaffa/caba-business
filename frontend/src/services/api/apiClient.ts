import axios, { AxiosError, AxiosInstance, AxiosRequestConfig, InternalAxiosRequestConfig } from 'axios';
import { useWorkspaceStore } from '../../store/workspaceStore';
import { useAuthStore } from '../../store/authStore';

// API Base URL
const API_BASE_URL = import.meta.env.VITE_API_URL || '/api/v1';

// Create axios instance
export const apiClient: AxiosInstance = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
    'Accept': 'application/json',
  },
  timeout: 30000,
});

// Request interceptor - Add workspace header
apiClient.interceptors.request.use(
  (config: InternalAxiosRequestConfig) => {
    const workspaceId = useWorkspaceStore.getState().currentWorkspaceId;
    if (workspaceId && config.headers) {
      config.headers['X-Workspace-ID'] = workspaceId;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Response interceptor - Handle errors
apiClient.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const originalRequest = error.config as AxiosRequestConfig & { _retry?: boolean };

    // Handle 401 - Token expired
    if (error.response?.status === 401 && !originalRequest._retry) {
      originalRequest._retry = true;

      try {
        // Try to refresh token
        await axios.post(`${API_BASE_URL}/auth/refresh`, {}, { withCredentials: true });
        return apiClient(originalRequest);
      } catch {
        // Refresh failed - logout
        useAuthStore.getState().logout();
        window.location.href = '/login';
        return Promise.reject(error);
      }
    }

    // Handle 403 - Permission denied
    if (error.response?.status === 403) {
      // Could redirect to 403 page
      console.error('Access denied:', error.response.data);
    }

    // Handle 429 - Rate limited
    if (error.response?.status === 429) {
      const retryAfter = error.response.headers['retry-after'];
      console.warn(`Rate limited. Retry after ${retryAfter} seconds.`);
    }

    // Handle 5xx - Server errors
    if (error.response && error.response.status >= 500) {
      console.error('Server error:', error.response.data);
    }

    return Promise.reject(error);
  }
);

// Helper function to create API URL with workspace
export const createApiUrl = (endpoint: string): string => {
  const workspaceId = useWorkspaceStore.getState().currentWorkspaceId;
  if (workspaceId) {
    return `/api/v1/workspaces/${workspaceId}${endpoint}`;
  }
  return `${API_BASE_URL}${endpoint}`;
};

// Export types
export type { AxiosInstance, AxiosRequestConfig, AxiosError };