# ADR-006: Input and output adapter interface

**Status:** Proposed  
**Date:** 2026-11-27

## Context

The application supports recorded and uploaded media, exports in several formats, and eventual DAW integration. Future sources and destinations should not require source-specific logic throughout the core.

## Decision

Represent normalized content as owned audio, MIDI or score Assets. Input adapters create Assets from their supported sources; output adapters consume authorized Assets and deliver files or send them to a destination. Register adapters by identifier in configuration, and keep service credentials server-side. Workers expose described, validated tools operating on Assets; see [ADR-001](001-python-backend-postgres-queue.md).

Adapters must validate inputs, enforce ownership and report failures explicitly. Review third-party terms before enabling a connector. Start with the interfaces needed by existing workflows rather than building a general plugin platform.

## Alternatives

- **Source-specific logic in API routes:** simpler initially, but spreads integration changes across the application.
- **General plugin framework:** extensible, but unnecessary complexity for the initial workflows.

## Consequences and follow-up

Adapters isolate integration-specific code but add a small interface and registration layer. Define concrete schemas, supported capabilities, error handling and adapter tests as the first workflows are implemented. New formats may still require new conversion workers or changes to shared contracts.
