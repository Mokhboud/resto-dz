import axios from 'axios';

// Use environment variable or default to Render backend
const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL ||
  'https://resto-dz-backend.onrender.com/api';

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Request interceptor to add JWT token
apiClient.interceptors.request.use((config) => {
  const token = localStorage.getItem('accessToken');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

const clearSessionAndRedirect = () => {
  localStorage.removeItem('accessToken');
  localStorage.removeItem('refreshToken');
  if (window.location.pathname !== '/login') {
    window.location.href = '/login';
  }
};

// One refresh request shared by every call that hits a 401 at the same time
let refreshPromise: Promise<string> | null = null;

const refreshAccessToken = (): Promise<string> => {
  if (!refreshPromise) {
    const refreshToken = localStorage.getItem('refreshToken');
    refreshPromise = (
      refreshToken
        ? // Plain axios, not apiClient, so this call can't trigger the interceptor again
          axios.post(`${API_BASE_URL}/auth/refresh`, { refreshToken }).then((res) => {
            const { accessToken, refreshToken: newRefreshToken } = res.data.data.tokens;
            localStorage.setItem('accessToken', accessToken);
            localStorage.setItem('refreshToken', newRefreshToken);
            return accessToken as string;
          })
        : Promise.reject(new Error('No refresh token'))
    ).finally(() => {
      refreshPromise = null;
    });
  }
  return refreshPromise;
};

// Response interceptor: on 401, refresh the access token once and retry
apiClient.interceptors.response.use(
  (response) => response,
  async (error) => {
    const original = error.config;
    const isAuthCall = original?.url?.startsWith('/auth/login') || original?.url?.startsWith('/auth/register');

    if (error.response?.status === 401 && original && !original._retried && !isAuthCall) {
      original._retried = true;
      try {
        const accessToken = await refreshAccessToken();
        original.headers.Authorization = `Bearer ${accessToken}`;
        return apiClient(original);
      } catch {
        clearSessionAndRedirect();
      }
    } else if (error.response?.status === 401 && !isAuthCall) {
      clearSessionAndRedirect();
    }
    return Promise.reject(error);
  }
);

export default apiClient;