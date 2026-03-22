export { default } from "next-auth/middleware";

/**
 * Protect all routes except auth pages and public API endpoints.
 * next-auth/middleware redirects unauthenticated requests to /signin.
 */
export const config = {
  matcher: [
    "/setup/:path*",
    "/caregiver/:path*",
    "/api/profile/:path*",
    "/api/voice/:path*",
    "/api/conversations/:path*",
    "/api/reminders/:path*",
    "/api/notifications/:path*",
    "/api/chat",
    "/api/stt",
    "/api/tts",
  ],
};
