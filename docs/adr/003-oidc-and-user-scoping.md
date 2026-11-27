# ADR-003: OIDC authentication and user scoping

**Status:** Proposed  
**Date:** 2026-11-27

## Context

The hosted application needs login, logout, expiring sessions and an identity-provider integration. It starts with one allowlisted user, with the option to add users later. A free identity provider is preferred.

## Decision

Use an OpenID Connect (OIDC)-compatible identity provider and restrict production access to an allowlisted account. Google is an initial candidate; the provider is not yet selected. GitHub account login is an alternative through an identity provider that supports it; GitHub's ordinary OAuth login is not itself an OIDC provider.

Use HTTPS, validate the OIDC response, and maintain secure, expiring sessions with logout. Scope user-owned data and object keys to an internal `user_id`, and enforce ownership for API requests, jobs and asset access. The local development profile may bypass login only when explicitly configured and not exposed publicly.

## Alternatives

- **Application-managed passwords:** no external identity dependency, but adds password storage, recovery and account-security work.
- **Provider-specific OAuth integration:** potentially simple, but limits portability and needs provider-specific identity handling.
- **Self-hosted identity provider:** more control, but another service to maintain.

## Consequences and follow-up

The application depends on an external identity provider and must handle provider outages and account recovery. Choose and test the provider's free tier, OIDC support, account restrictions and security features before implementation. User scoping prepares for additional users but does not by itself implement invitations, permissions or multi-user administration.
