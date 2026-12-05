# Security Policy

## Supported Versions

Security fixes are applied to the `main` branch and latest deployed release (`v2.x`).

## Security Controls Built Into RailGrid India

- **Read-Only Public API v1:** `/api/v1/*` accepts only `GET`, `HEAD`, and `OPTIONS`, enforces per-IP sliding-window rate limiting (`120 req/min`), validates all path/query inputs, and restricts dataset downloads strictly to the `datasets/manifest.json` allowlist (preventing path traversal).
- **Security Headers:** `x-powered-by` disabled; `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, and `Permissions-Policy` enabled globally.
- **No Hardcoded Secrets:** All optional third-party live rail API credentials are read exclusively from server-side environment variables (`.env.example`).
- **Parameterized Queries:** Local SQLite queries use parameterized prepared statements only.
- **Read-Only Serverless Safety:** Automatic disk writes are disabled when running in serverless environments (`VERCEL` / `AWS_LAMBDA_FUNCTION_NAME`).

## Reporting a Vulnerability

Please **do not** disclose security vulnerabilities in public GitHub issues.

Email **shubhamyadavcodes@gmail.com** with:
1. Affected endpoint, file, or component.
2. Clear reproduction steps or proof-of-concept.
3. Suggested impact and mitigation (if known).

You will receive an acknowledgement within 72 hours.
