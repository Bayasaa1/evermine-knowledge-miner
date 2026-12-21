---
name: evermind-backend-security-review
description: Use for independent diff review of typed server routes, RLS, migrations and agent tools.
---

# Evermind backend-security-review

Trace each untrusted input from schema validation through guardApi, owner filtering, rate limit and response projection. Require explicit types, narrow unknown errors and reject unsupported actions. Cover unauthenticated, different-owner, timeout and duplicate write cases. Preserve BYOK and consent.
Compare Drizzle and Supabase migrations, grants, RLS and storage ownership. Check query plans before indexing. Bound fan-out and payloads. Review connector destinations, redirects, redaction and retries. Report Critical or Warning with file, evidence and test. Pass only for reviewed scope. State untested assumptions.
