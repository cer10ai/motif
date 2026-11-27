# ADR-002: PWA-first frontend and later desktop companion

**Status:** Proposed  
**Date:** 2026-11-27

## Context

The primary workflow starts with singing a melody on a phone and ends with MIDI, audio and sheet-music exports usable on a desktop. The application is hosted for personal use; an app-store release is not a goal.

## Decision

Start with a responsive React and TypeScript web application that can be installed as a PWA. Support phone microphone recording, review and export, and desktop file and audio-interface workflows. Record locally before uploading and explain recording interruptions and unavailable capabilities.

Defer a Tauri desktop companion until local system-audio capture or DAW integration requires it. Ordinary Ableton file import does not require the companion; see [ADR-007](007-ableton-integration.md).

## Alternatives

- **Flutter across platforms:** consistent UI, but a different web/audio integration ecosystem.
- **Electron and React Native:** native platform capabilities, but multiple application runtimes and more maintenance.

## Consequences and follow-up

A web-first UI shares code across phone and desktop but depends on browser permissions, recording formats and platform capabilities. Verify microphone recording, interruption recovery, uploads and downloads on the user's actual phone and browser; do not assume background recording or system-audio capture works there. Validate desktop Focusrite and MIDI support on the target hardware and browsers.
