// SPDX-License-Identifier: Apache-2.0
declare namespace NodeJS {
  interface ProcessEnv {
    DATABASE_URL: string;
    GITHUB_CLIENT_ID?: string;
    GITHUB_CLIENT_SECRET?: string;
    GOOGLE_CLIENT_ID?: string;
    GOOGLE_CLIENT_SECRET?: string;
    LOCKPIN_ISSUER?: string;
    LOCKPIN_CLIENT_ID?: string;
    LOCKPIN_CLIENT_SECRET?: string;
    LOCKPIN_PROVIDER_NAME?: string;
    LOCKPIN_ADMIN_ROLE?: string;
    LOCKPIN_REQUIRE_VERIFIED_EMAIL?: string;
  NEXTAUTH_URL?: string;
    NEXTAUTH_SECRET?: string;
  ADMIN_EMAILS?: string; // comma-separated
    // S3/R2 configuration
    S3_REGION?: string;
    S3_ENDPOINT?: string;
    S3_ACCESS_KEY_ID?: string;
    S3_SECRET_ACCESS_KEY?: string;
    S3_BUCKET?: string;
    R2_REGION?: string;
    R2_ENDPOINT?: string;
    R2_ACCESS_KEY_ID?: string;
    R2_SECRET_ACCESS_KEY?: string;
    R2_BUCKET?: string;
    // Analytics
    ANALYTICS_IP_SALT?: string;
    // Excerpt configuration
    EXCERPT_MAX_CHARS?: string; // number as string
    EXCERPT_ELLIPSIS?: string;  // default "…"
    EXCERPT_INCLUDE_BLOCK_CODE?: string; // "true" to keep <pre>
    // Logging
    LOG_LEVEL?: string; // 'debug' | 'info' | 'warn' | 'error'
    [key: `NEXT_PUBLIC_${string}`]: string | undefined;
  }
}
