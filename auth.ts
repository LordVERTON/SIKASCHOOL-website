import NextAuth from 'next-auth';
import Credentials from 'next-auth/providers/credentials';
import { createClient } from '@supabase/supabase-js';
import { z } from 'zod';
import { supabaseAdmin } from '@/lib/supabase';
import { consumeLoginProof, isSms2faEnabled } from '@/lib/sms-2fa';
import {
  PUBLIC_ROUTES,
  PROTECTED_ROUTES,
  ROLE_REDIRECTS,
  type UserRole,
} from '@/lib/constants';

const credentialsSchema = z.object({
  email: z
    .string()
    .trim()
    .email()
    .transform(value => value.toLowerCase()),
  password: z.string().min(1),
  mfaProof: z.string().min(1).max(512).optional(),
});

function isPublicPath(pathname: string): boolean {
  return PUBLIC_ROUTES.some(
    route => pathname === route || pathname.startsWith(`${route}/`)
  );
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  secret: process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET,
  trustHost: true,
  session: { strategy: 'jwt', maxAge: 60 * 60 * 24 * 7 },
  pages: { signIn: '/auth/signin' },
  providers: [
    Credentials({
      credentials: {
        email: { label: 'E-mail', type: 'email' },
        password: { label: 'Mot de passe', type: 'password' },
        mfaProof: { label: 'Preuve MFA', type: 'text' },
      },
      async authorize(input) {
        const parsed = credentialsSchema.safeParse(input);
        if (!parsed.success) return null;

        const supabaseAuth = createClient(
          process.env.NEXT_PUBLIC_SUPABASE_URL!,
          process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
          {
            auth: {
              persistSession: false,
              autoRefreshToken: false,
              detectSessionInUrl: false,
            },
          }
        );

        const { data, error } = await supabaseAuth.auth.signInWithPassword(
          parsed.data
        );
        if (error || !data.user?.email) return null;

        const { data: profile, error: profileError } = await supabaseAdmin
          .from('profiles')
          .select('id, first_name, last_name, role, is_active, session_version')
          .eq('id', data.user.id)
          .single();

        if (profileError || !profile?.is_active) return null;

        let mfaAt: number | undefined;
        if (await isSms2faEnabled(data.user.id)) {
          const proof = parsed.data.mfaProof?.trim();
          if (!proof) return null;
          if (!(await consumeLoginProof(data.user.id, proof))) return null;
          mfaAt = Date.now();
        }

        return {
          id: data.user.id,
          email: data.user.email,
          name: `${profile.first_name} ${profile.last_name}`.trim(),
          role: profile.role as UserRole,
          sessionVersion:
            typeof profile.session_version === 'number'
              ? profile.session_version
              : 0,
          mfaAt,
        };
      },
    }),
  ],
  callbacks: {
    jwt({ token, user }) {
      if (user) {
        token.id = user.id;
        token.role = user.role;
        token.sessionVersion = user.sessionVersion;
        token.mfaAt = user.mfaAt;
      }
      return token;
    },
    session({ session, token }) {
      if (session.user) {
        session.user.id = String(token.id || token.sub || '');
        session.user.role = token.role as UserRole;
        session.user.sessionVersion = token.sessionVersion as
          number | undefined;
        session.user.mfaAt = token.mfaAt as number | undefined;
      }
      return session;
    },
    authorized({ auth: session, request }) {
      const pathname = request.nextUrl.pathname;

      if (isPublicPath(pathname)) {
        if (session?.user && pathname.startsWith('/auth/signin')) {
          const role = session.user.role;
          return Response.redirect(
            new URL(ROLE_REDIRECTS[role] || '/', request.nextUrl)
          );
        }
        return true;
      }

      if (!session?.user) return false;

      for (const [route, requiredRole] of Object.entries(PROTECTED_ROUTES)) {
        if (!pathname.startsWith(route)) continue;
        const roles = (
          Array.isArray(requiredRole) ? requiredRole : [requiredRole]
        ) as readonly UserRole[];
        if (!roles.includes(session.user.role)) {
          return Response.redirect(
            new URL(
              ROLE_REDIRECTS[session.user.role] || '/auth/signin',
              request.nextUrl
            )
          );
        }
      }

      return true;
    },
  },
});
