/** Saved sign-ups one network may make in an hour. Only sign-ups that pass the checks count. */
export const LANDING_LIMIT = { action: "landing-signup", limit: 10, windowSeconds: 3600 } as const;

/** Remembers which sign-up this browser made, so only this browser hears "already on the list". */
export const SIGNUP_COOKIE = "leavenly_signup";
export const SIGNUP_COOKIE_MAX_AGE = 86_400;
