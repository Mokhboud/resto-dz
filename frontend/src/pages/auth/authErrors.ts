/** Translation key for an error returned by the auth endpoints */
export const authErrorKey = (err: any): string => {
  const code = err?.response?.data?.errorCode;
  if (code === 'INVALID_TOKEN') return 'auth.invalidLink';
  if (code === 'WEAK_PASSWORD' || code === 'VALIDATION_ERROR') return 'auth.passwordRules';
  if (err?.response?.status === 429) return 'auth.tooManyRequests';
  return 'auth.genericError';
};
