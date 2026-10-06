/**
 * Remove legacy client-side auth projections without touching theme, drafts, or other UI settings.
 * Firebase and the backend session remain the only authentication authorities.
 */
export const clearAuthData = () => {
  ["accessToken", "refreshToken", "user", "username", "email", "avatar", "createdAt", "surveyCompleted"]
    .forEach((key) => localStorage.removeItem(key));
};
