import 'server-only';
import { getUserSession, type User } from '@/lib/auth';

export class AccessError extends Error {
  constructor(
    public readonly status: number,
    message: string
  ) {
    super(message);
  }
}

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function requireUuid(value: unknown): asserts value is string {
  if (typeof value !== 'string' || !uuid.test(value)) {
    throw new AccessError(400, 'Identifiant invalide');
  }
}

/** Custom cookie-based handlers do not inherit Server Action CSRF checks. */
export function requireSameOrigin(request: Request): void {
  const origin = request.headers.get('origin');
  const site = request.headers.get('sec-fetch-site');
  if (site === 'cross-site' || site === 'same-site') {
    throw new AccessError(403, 'Origine non autorisée');
  }
  if (!origin || origin !== new URL(request.url).origin) {
    throw new AccessError(403, 'Origine non autorisée');
  }
}

export async function requireApiUser(
  request: Request,
  roles: readonly User['role'][]
): Promise<User> {
  const user = await getUserSession();
  if (!user) throw new AccessError(401, 'Authentification requise');
  if (!roles.includes(user.role)) throw new AccessError(403, 'Accès refusé');
  if (!['GET', 'HEAD', 'OPTIONS'].includes(request.method))
    requireSameOrigin(request);
  return user;
}

/**
 * Guard for cookie-authenticated mutations. Returns a 403 response when the
 * request does not prove it comes from the same origin; otherwise null.
 */
export function originGuard(request: Request): Response | null {
  try {
    requireSameOrigin(request);
    return null;
  } catch (error) {
    return accessErrorResponse(error);
  }
}

export function accessErrorResponse(error: unknown): Response {
  return Response.json(
    {
      error:
        error instanceof AccessError
          ? error.message
          : 'Service temporairement indisponible',
    },
    {
      status: error instanceof AccessError ? error.status : 503,
      headers: { 'Cache-Control': 'no-store' },
    }
  );
}
