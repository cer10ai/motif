# ADR-004: Object storage and backups

**Status:** Proposed  
**Date:** 2026-11-27

## Context

Audio, MIDI and score assets can exceed practical database sizes. A single hosted instance still needs private storage and recoverable backups within the personal-use budget.

## Decision

Keep structured metadata, user ownership and job state in PostgreSQL; store media and exported files in private S3-compatible object storage. Consider Cloudflare R2 or Backblaze B2 for production and a local filesystem or MinIO for development. The production provider remains open.

Authorize asset access before issuing short-lived signed URLs. Keep raw uploads and exports; derived assets may be pruned when they can be regenerated. Back up PostgreSQL nightly to protected storage, initially targeting 14 daily and 8 weekly copies. Protect media independently using versioning or a separate copy; versioning alone does not protect against loss of the account or bucket.

## Alternatives

- **Local disk and SQLite:** fewer services, but assets and metadata are tied to the host and require careful recovery.
- **Managed database and storage platform:** less administration, but provider limits and coupling.

## Consequences and follow-up

Object storage adds provider costs and an external dependency. Select a provider after checking current storage, request, transfer, versioning and backup costs. Document and periodically test a restore of both database and media, including matching metadata to objects; decide the backup destination and retention before production use.
