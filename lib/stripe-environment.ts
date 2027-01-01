export type StripeMode = 'test' | 'live';

// Matches the installed Stripe SDK and the hosted snapshot webhook destination.
export const STRIPE_API_VERSION = '2026-12-16.endive' as const;
export function resolveStripeEnvironment(
  env: Readonly<Record<string, string | undefined>>
) {
  const mode =
    env.STRIPE_MODE || (env.VERCEL_ENV === 'production' ? 'live' : 'test');
  if (env.NEXT_PUBLIC_PREVIEW_PUBLIC_ONLY === 'true')
    return { mode: 'test' as StripeMode, apiKey: undefined, error: undefined };
  const invalid = (error: string) => ({
    mode: 'test' as StripeMode,
    apiKey: undefined,
    error,
  });
  if (mode !== 'test' && mode !== 'live')
    return invalid('STRIPE_MODE doit valoir test ou live');
  const apiKey = env.STRIPE_SECRET_KEY?.trim();
  if (!apiKey)
    return { mode, apiKey: undefined, error: 'Clé serveur Stripe absente' };
  if (!new RegExp(`^(sk|rk)_${mode}_`).test(apiKey))
    return invalid('La clé Stripe ne correspond pas au mode configuré');
  if (env.VERCEL_ENV === 'production' && mode !== 'live')
    return invalid('Production exige Stripe live');
  if (mode === 'live') {
    try {
      const app = new URL(env.NEXT_PUBLIC_APP_URL || '');
      const local = (host: string) =>
        ['localhost', '127.0.0.1', '[::1]'].includes(host);
      if (app.protocol !== 'https:' || local(app.hostname))
        return invalid('Stripe live exige une URL publique HTTPS');
      if (local(new URL(env.NEXT_PUBLIC_SUPABASE_URL || '').hostname))
        return invalid('Stripe live est interdit avec la base locale');
    } catch {
      return invalid('URL de production Stripe invalide');
    }
  }
  return { mode: mode as StripeMode, apiKey, error: undefined };
}
