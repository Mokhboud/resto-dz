const KEYS: Record<string, string> = {
  AUTHENTICATION_REQUIRED: 'errors.loginRequired',
  INVALID_TOKEN: 'errors.loginRequired',
  INSUFFICIENT_PERMISSIONS: 'errors.notAllowed',
  CANNOT_REVIEW_OWN_RESTAURANT: 'errors.ownRestaurant',
  EMAIL_NOT_VERIFIED: 'errors.confirmEmail',
  REVIEW_ALREADY_EXISTS: 'errors.alreadyReviewed',
  ALREADY_OWNER: 'errors.alreadyOwner',
  DUPLICATE_CLAIM: 'errors.duplicateClaim',
  RESTAURANT_ALREADY_OWNED: 'errors.alreadyOwned',
  CLAIM_ALREADY_PROCESSED: 'errors.claimProcessed',
  RESTAURANT_NOT_FOUND: 'errors.restaurantNotFound',
  NOT_FOUND: 'errors.restaurantNotFound',
  INVALID_FILE_TYPE: 'photos.invalidType',
  DUPLICATE_REPORT: 'errors.duplicateReport',
  CANNOT_REPORT_OWN_REVIEW: 'errors.ownReviewReport',
  REVIEW_NOT_FOUND: 'errors.reviewNotFound',
  NOTHING_TO_APPLY: 'errors.nothingToApply',
  REPORT_ALREADY_HANDLED: 'errors.reportHandled',
  RESPONSE_ALREADY_EXISTS: 'errors.replyExists',
  RESPONSE_NOT_FOUND: 'errors.reviewNotFound',
};

/** Translation key for an error returned when a visitor sends something */
export const actionErrorKey = (err: any): string => {
  const data = err?.response?.data;
  if (err?.response?.status === 429) return 'auth.tooManyRequests';
  if (data?.errorCode === 'VALIDATION_ERROR') {
    const field = data.details?.[0]?.path?.[0];
    if (field === 'phone' || field === 'secondary_phone') return 'errors.claimPhone';
    if (field === 'email') return 'auth.invalidEmail';
    return 'form.checkFields';
  }
  return KEYS[data?.errorCode] ?? 'auth.genericError';
};
