import type { DefaultSession } from 'next-auth';
import type { UserRole } from '@/lib/constants';

declare module 'next-auth' {
  interface User {
    role: UserRole;
    sessionVersion?: number;
    mfaAt?: number;
  }

  interface Session {
    user: DefaultSession['user'] & {
      id: string;
      role: UserRole;
      sessionVersion?: number;
      mfaAt?: number;
    };
  }
}

declare module 'next-auth/jwt' {
  interface JWT {
    id?: string;
    role?: UserRole;
    sessionVersion?: number;
    mfaAt?: number;
  }
}
