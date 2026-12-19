import i18n from 'i18next';
import apiClient from './client';

export interface LoginData {
  email: string;
  password: string;
}

export interface RegisterData {
  firstName: string;
  lastName: string;
  email: string;
  phone?: string;
  password: string;
}

export const authApi = {
  async login(data: LoginData) {
    const response = await apiClient.post('/auth/login', data);
    return response.data;
  },

  async register(data: RegisterData) {
    const response = await apiClient.post('/auth/register', { ...data, language: i18n.language });
    return response.data;
  },

  async me() {
    const response = await apiClient.get('/auth/me');
    return response.data;
  },

  async forgotPassword(email: string) {
    const response = await apiClient.post('/auth/forgot-password', { email, language: i18n.language });
    return response.data;
  },

  async resetPassword(token: string, newPassword: string) {
    const response = await apiClient.post('/auth/reset-password', { token, newPassword });
    return response.data;
  },

  async verifyEmail(token: string) {
    const response = await apiClient.post('/auth/verify-email', { token });
    return response.data;
  },

  async resendVerification() {
    const response = await apiClient.post('/auth/resend-verification', { language: i18n.language });
    return response.data;
  },

  async logout(refreshToken: string) {
    const response = await apiClient.post('/auth/logout', { refreshToken });
    return response.data;
  },
};
