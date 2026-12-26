/**
 * The page to open after signing in or signing up, from the router state.
 * Only same-site paths are accepted, so this can't redirect elsewhere.
 */
export const returnPath = (state: unknown): string => {
  const from = (state as { from?: string } | null)?.from;
  return from && from.startsWith('/') && !from.startsWith('//') ? from : '/';
};
