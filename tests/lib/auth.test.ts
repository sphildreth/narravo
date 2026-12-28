/** @vitest-environment jsdom */
// SPDX-License-Identifier: Apache-2.0
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AdapterUser } from '@auth/core/adapters';

const { mockDb, capturedConfig } = vi.hoisted(() => ({
  mockDb: {
    insert: vi.fn().mockReturnThis(),
    values: vi.fn().mockReturnThis(),
    onConflictDoUpdate: vi.fn().mockReturnThis(),
    returning: vi.fn(),
    select: vi.fn().mockReturnThis(),
    from: vi.fn().mockReturnThis(),
    where: vi.fn().mockReturnThis(),
    limit: vi.fn().mockResolvedValue([]),
  },
  capturedConfig: { current: null as any },
}));

vi.mock('next-auth', () => ({
  default: vi.fn((cfg: any) => {
    capturedConfig.current = cfg;
    return {
      auth: vi.fn(),
      handlers: { GET: vi.fn(), POST: vi.fn() },
    };
  }),
}));

vi.mock('next-auth/providers/github', () => ({
  default: vi.fn(),
}));

vi.mock('next-auth/providers/google', () => ({
  default: vi.fn(),
}));

vi.mock('next/headers', () => ({
  cookies: vi.fn(async () => ({ get: () => undefined })),
}));

vi.mock('@/lib/db', () => ({
  get db() {
    return mockDb;
  },
}));

vi.mock('@/lib/admin', () => ({
  isEmailAdmin: vi.fn((email: string | null) => email === 'admin@example.com'),
}));

import { isEmailAdmin } from '@/lib/admin';
import { authOptions } from '@/lib/auth';
import {
  hasLockPinAdminRole,
  LockPinProvider,
  normalizeLockPinIssuer,
} from '@/lib/auth-providers/lockpin';

describe('auth logic', () => {
  beforeEach(() => {
    delete process.env.LOCKPIN_REQUIRE_VERIFIED_EMAIL;
    mockDb.returning.mockReset();
    mockDb.insert.mockReturnThis();
    mockDb.values.mockReturnThis();
    mockDb.onConflictDoUpdate.mockReturnThis();
  });

  describe('isEmailAdmin', () => {
    it('should return true for admin emails', () => {
      expect(isEmailAdmin('admin@example.com')).toBe(true);
    });

    it('should return false for non-admin emails', () => {
      expect(isEmailAdmin('user@example.com')).toBe(false);
    });

    it('should return false for null email', () => {
      expect(isEmailAdmin(null)).toBe(false);
    });
  });

  describe('signIn callback logic', () => {
    const signIn = authOptions.callbacks!.signIn! as any;

    it('should allow sign-in for users with email', async () => {
      const user: AdapterUser = { id: '1', email: 'test@example.com', emailVerified: null };
      await expect(signIn({ user, account: { provider: 'github' } })).resolves.toBe(true);
    });

    it('should deny sign-in for users without email', async () => {
      const user: AdapterUser = { id: '2', email: '', emailVerified: null };
      await expect(signIn({ user, account: { provider: 'github' } })).resolves.toBe(false);
    });

    it('enforces email_verified for LockPin when LOCKPIN_REQUIRE_VERIFIED_EMAIL=true', async () => {
      process.env.LOCKPIN_REQUIRE_VERIFIED_EMAIL = 'true';
      const user = { id: 'lp-1', email: 'user@example.com' };

      await expect(
        signIn({ user, account: { provider: 'lockpin' }, profile: { email_verified: false } })
      ).resolves.toBe(false);
      await expect(
        signIn({ user, account: { provider: 'lockpin' }, profile: {} })
      ).resolves.toBe(false);
      await expect(
        signIn({ user, account: { provider: 'lockpin' }, profile: { email_verified: true } })
      ).resolves.toBe(true);
    });

    it('allows unverified LockPin email when LOCKPIN_REQUIRE_VERIFIED_EMAIL is unset', async () => {
      const user = { id: 'lp-1', email: 'user@example.com' };
      await expect(
        signIn({ user, account: { provider: 'lockpin' }, profile: { email_verified: false } })
      ).resolves.toBe(true);
    });
  });

  describe('LockPin OIDC provider', () => {
    it('normalizes issuer URLs and rejects invalid inputs', () => {
      expect(normalizeLockPinIssuer('https://auth.example.com///')).toBe('https://auth.example.com');
      expect(normalizeLockPinIssuer(' http://localhost:8080/ ')).toBe('http://localhost:8080');
      expect(normalizeLockPinIssuer('')).toBeNull();
      expect(normalizeLockPinIssuer('ftp://auth.example.com')).toBeNull();
      expect(normalizeLockPinIssuer('not-a-url')).toBeNull();
    });

    it('matches admin role case-insensitively and handles missing roles', () => {
      expect(hasLockPinAdminRole(['viewer', 'Admin'])).toBe(true);
      expect(hasLockPinAdminRole(['editor'], 'Editor')).toBe(true);
      expect(hasLockPinAdminRole(['viewer'], 'admin')).toBe(false);
      expect(hasLockPinAdminRole(undefined)).toBe(false);
      expect(hasLockPinAdminRole('admin')).toBe(false);
      expect(hasLockPinAdminRole(['admin'], '   ')).toBe(false);
    });

    it('builds an OIDC config and maps profile claims', () => {
      const provider = LockPinProvider({
        issuer: 'https://auth.example.com/',
        clientId: 'narravo',
        clientSecret: 'secret',
        name: 'Home Auth',
        adminRole: 'narravo-admin',
      });

      expect(provider.id).toBe('lockpin');
      expect(provider.name).toBe('Home Auth');
      expect(provider.type).toBe('oidc');
      expect(provider.issuer).toBe('https://auth.example.com');
      expect(provider.idToken).toBe(true);
      expect(provider.checks).toEqual(['pkce', 'state']);
      expect(provider.authorization).toEqual({ params: { scope: 'openid profile email' } });

      expect(
        provider.profile!(
          {
            sub: 'uuid-1',
            preferred_username: 'alice',
            email: 'alice@example.com',
            roles: ['Narravo-Admin'],
          },
          {} as any
        )
      ).toEqual({
        id: 'uuid-1',
        name: 'alice',
        email: 'alice@example.com',
        image: null,
        isAdmin: true,
      });

      expect(
        provider.profile!(
          {
            sub: 'uuid-2',
            name: 'Bob',
            email: 'bob@example.com',
            roles: ['reader'],
          },
          {} as any
        )
      ).toEqual({
        id: 'uuid-2',
        name: 'Bob',
        email: 'bob@example.com',
        image: null,
        isAdmin: false,
      });
    });

    it('grants and preserves admin status from LockPin role in jwt callback', async () => {
      const jwt = authOptions.callbacks!.jwt! as any;
      mockDb.returning.mockResolvedValue([
        {
          id: 'db-user-1',
          email: 'role-admin@example.com',
          name: 'Role Admin',
          image: 'https://avatars.githubusercontent.com/u/1',
          twoFactorEnabled: false,
          twoFactorEnforcedAt: null,
          mfaVerifiedAt: null,
        },
      ]);

      const signedInToken = await jwt({
        token: {},
        user: { id: 'lp-1', email: 'role-admin@example.com', name: 'Role Admin', image: null, isAdmin: true },
        account: { provider: 'lockpin' },
      });

      expect(signedInToken.providerIsAdmin).toBe(true);
      expect(signedInToken.isAdmin).toBe(true);

      const refreshedToken = await jwt({
        token: signedInToken,
      });

      expect(refreshedToken.isAdmin).toBe(true);
    });

    it('keeps non-admin LockPin users non-admin on sign-in and refresh', async () => {
      const jwt = authOptions.callbacks!.jwt! as any;
      mockDb.returning.mockResolvedValue([
        {
          id: 'db-user-2',
          email: 'member@example.com',
          name: 'Member',
          image: null,
          twoFactorEnabled: false,
          twoFactorEnforcedAt: null,
          mfaVerifiedAt: null,
        },
      ]);

      const signedInToken = await jwt({
        token: {},
        user: { id: 'lp-2', email: 'member@example.com', name: 'Member', image: null, isAdmin: false },
        account: { provider: 'lockpin' },
      });

      expect(signedInToken.providerIsAdmin).toBe(false);
      expect(signedInToken.isAdmin).toBe(false);

      const refreshedToken = await jwt({
        token: signedInToken,
      });

      expect(refreshedToken.isAdmin).toBe(false);
    });
  });
});
