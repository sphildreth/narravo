// SPDX-License-Identifier: Apache-2.0
import type { OIDCConfig } from "next-auth/providers";

export interface LockPinProfile {
  sub: string;
  name?: string | null;
  preferred_username?: string | null;
  email?: string | null;
  email_verified?: boolean;
  picture?: string | null;
  roles?: string[];
  groups?: string[];
}

export interface LockPinProviderOptions {
  issuer: string;
  clientId: string;
  clientSecret: string;
  name?: string;
  adminRole?: string;
}

export function normalizeLockPinIssuer(raw: string | undefined): string | null {
  const trimmed = raw?.trim();
  if (!trimmed) return null;
  const withoutTrailingSlash = trimmed.replace(/\/+$/, "");
  try {
    const parsed = new URL(withoutTrailingSlash);
    if ((parsed.protocol !== "https:" && parsed.protocol !== "http:") || !parsed.host) {
      return null;
    }
    return withoutTrailingSlash;
  } catch {
    return null;
  }
}

export function hasLockPinAdminRole(roles: unknown, adminRole = "admin"): boolean {
  const target = adminRole.trim().toLowerCase();
  if (!target || !Array.isArray(roles)) return false;
  return roles.some((role) => typeof role === "string" && role.trim().toLowerCase() === target);
}

export function LockPinProvider(options: LockPinProviderOptions): OIDCConfig<LockPinProfile> {
  const issuer = normalizeLockPinIssuer(options.issuer);
  if (!issuer) {
    throw new Error("Invalid LockPin issuer URL");
  }
  const label = options.name?.trim() || "LockPin";
  const adminRole = options.adminRole?.trim() || "admin";

  return {
    id: "lockpin",
    name: label,
    type: "oidc",
    issuer,
    clientId: options.clientId,
    clientSecret: options.clientSecret,
    idToken: true,
    checks: ["pkce", "state"],
    authorization: {
      params: {
        scope: "openid profile email",
      },
    },
    profile(profile) {
      return {
        id: profile.sub,
        name: profile.name || profile.preferred_username || profile.email || null,
        email: profile.email ?? null,
        image: profile.picture ?? null,
        isAdmin: hasLockPinAdminRole(profile.roles, adminRole),
      };
    },
  };
}
