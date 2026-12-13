/** Translation key for an error returned by the auth endpoints */
export const authErrorKey = (err: any): string => {
  const code = err?.response?.data?.errorCode;
  if (code === 'INVALID_TOKEN') return 'auth.invalidLink';
  if (code === 'INVALID_CREDENTIALS') return 'auth.invalidCredentials';
  if (code === 'ACCOUNT_INACTIVE') return 'auth.accountInactive';
  if (code === 'EMAIL_ALREADY_EXISTS') return 'auth.emailExists';
  if (code === 'VALIDATION_ERROR') {
    const field = err.response.data.details?.[0]?.path?.[0];
    if (field === 'phone') return 'auth.invalidPhone';
    if (field === 'firstName' || field === 'lastName') return 'auth.invalidName';
    if (field === 'email') return 'auth.invalidEmail';
  }
  if (code === 'WEAK_PASSWORD' || code === 'VALIDATION_ERROR') return 'auth.passwordRules';
  if (err?.response?.status === 429) return 'auth.tooManyRequests';
  return 'auth.genericError';
};
