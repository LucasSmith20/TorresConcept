export { COOKIE_NAME, ONE_YEAR_MS } from "@shared/const";

// Torres Concept uses its own username/password login (no third-party OAuth
// provider) — unauthenticated requests are simply redirected to /login.
export const getLoginUrl = () => "/login";
