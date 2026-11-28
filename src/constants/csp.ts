/**
 * Content-Security-Policy — single source of truth for the Queue Admin SPA.
 *
 * The production build injects PRODUCTION_CSP as a <meta> tag; deploy/nginx.conf
 * sends HEADER_CSP as an HTTP header. Browsers enforce both as an intersection.
 * `frame-ancestors` only works in the header, so anti-clickjacking (#96) depends
 * on the nginx config being installed on the host.
 *
 * The sha256 entry in script-src is the inline JSON-LD block in index.html.
 * Regenerate it if that block changes:
 *
 *   node -e "const fs=require('fs'),c=require('crypto');const s=fs.readFileSync('index.html','utf8').match(/<script type=\"application\/ld\\+json\">([\\s\\S]*?)<\\/script>/)[1];console.log('sha256-'+c.createHash('sha256').update(s).digest('base64'))"
 */

export const CSP_DIRECTIVES: readonly string[] = [
  "default-src 'self'",
  "script-src 'self' 'sha256-O0jqw9imfuyHjnZAEpuoUh35JOeUeq/5P2hHwY9E2/k='",
  // 'unsafe-inline' is required by React's inline style attributes.
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com data:",
  "img-src 'self' data: blob: https://*.dynamicsroute.tech https://tile.openstreetmap.org https://ui-avatars.com",
  "connect-src 'self' https://*.dynamicsroute.tech wss://*.dynamicsroute.tech https://photon.komoot.io https://router.project-osrm.org",
  "frame-src 'none'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "upgrade-insecure-requests",
];

export const PRODUCTION_CSP: string = CSP_DIRECTIVES.join("; ");

/** Header-only directive: browsers ignore it in a <meta> tag. */
export const HEADER_ONLY_CSP_SUFFIX = "frame-ancestors 'none'";

export const HEADER_CSP: string = `${PRODUCTION_CSP}; ${HEADER_ONLY_CSP_SUFFIX}`;
