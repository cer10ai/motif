# ADR-005: AI providers and budget policy

**Status:** Proposed  
**Date:** 2026-11-27

## Context

The application needs music analysis and generation, including transcription of sung melodies. Total monthly spending targets approximately $25 and should not exceed $50 without a compelling reason; a GPU is not assumed.

## Decision

Use specialized audio models for transcription and signal processing, with a hosted LLM for reasoning and tool-calling behind a provider-neutral interface. Consider a separate audio-capable model for optional audio understanding. Prefer CPU processing where practical and reserve on-demand GPU services for justified jobs. No LLM, audio API or GPU provider is selected yet.

Track estimated and actual job costs, use provider-side limits or prepaid credits where available, and alert before limits are reached. Budget paid AI and GPU use against the remaining allowance after hosting, storage, domain, backup and other costs. Require explicit confirmation for expensive jobs and before any compelling exception above $50.

## Alternatives

- **Fully self-hosted models:** greater control over data, but hardware and operations costs may exceed the budget.
- **Managed music APIs for all processing:** less infrastructure, but usage charges and provider dependence.

## Consequences and follow-up

Hosted calls send selected data outside the application. Before enabling a provider, verify its retention and no-training terms, model licenses, prices and task quality with representative, authorized samples. Provider limits, cost estimates and delayed billing may not guarantee a hard all-in cap; reserve headroom, account for concurrent jobs, and surface uncertainty rather than claiming a guarantee.
