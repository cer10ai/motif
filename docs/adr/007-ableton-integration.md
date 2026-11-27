# ADR-007: Ableton Live integration

**Status:** Proposed  
**Date:** 2026-11-27

## Context

The user currently has Ableton Live 12 Lite and wants to record on a phone, then use the results in Ableton on a desktop. A hosted application cannot directly access the desktop's local Live session.

## Decision

Start with downloadable audio and MIDI files that the user imports into Live on the desktop. Export PDF sheet music for review or printing; it is not treated as an Ableton import format. No edition upgrade or desktop companion is required for this file-based workflow.

Consider a desktop companion for file synchronization later. Consider optional live control through a Remote Script such as AbletonOSC only after validating compatibility, capabilities and security on the user's Live 12 Lite installation. A Max for Live device is a separate option that requires a compatible Live edition or add-on; verify current licensing before any purchase.

## Alternatives

- **Desktop companion immediately:** smoother local transfer, but adds a runtime before it is needed.
- **Max for Live integration immediately:** potentially richer in-DAW interaction, but requires additional licensing and implementation.

## Consequences and follow-up

Manual import is straightforward but requires user action. Lite's track and scene limits may constrain projects with many stems. Test exported WAV and MIDI files in the installed edition during the first melody milestone; assess an upgrade only if a verified limitation blocks a desired workflow.
