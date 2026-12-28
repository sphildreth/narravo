// SPDX-License-Identifier: Apache-2.0
import { DefaultSession } from "next-auth";

declare module "next-auth" {
  interface Session extends DefaultSession {
    user?: DefaultSession["user"] & {
      id: string;
      isAdmin?: boolean;
      mfaSessionId?: string;
      mfaEnforcedAt?: string | null;
      loginIssuedAt?: number;
    };
    mfaPending?: boolean;
    mfa?: boolean;
    mfaSessionId?: string;
    mfaEnforcedAt?: string | null;
    loginIssuedAt?: number;
  }

  interface User {
    id: string;
    isAdmin?: boolean;
    twoFactorEnabled?: boolean;
    mfaSessionId?: string;
    mfaEnforcedAt?: string | null;
    loginIssuedAt?: number;
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    userId?: string;
    isAdmin?: boolean;
    providerIsAdmin?: boolean;
    mfaPending?: boolean;
    mfa?: boolean;
    twoFactorEnabled?: boolean;
    mfaSessionId?: string;
    mfaEnforcedAt?: string | null;
    loginIssuedAt?: number;
  }
}
