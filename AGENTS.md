# AGENTS.md

Agents in this repository are managed by Enki. Start at `.enki/docs/about.md`.
Read `.enki/docs/domain.md` for project-specific domain terminology and use it consistently in your output.

## Validation

After changing code, run `.\validate.ps1` from the repo root and get it passing before handing work back. With no argument (or `all`) it runs lint, build (warnings as errors) and test, stops at the first failure and exits non-zero.

- `.\validate.ps1 format` auto-fixes formatting and style issues.
- `.\validate.ps1 lint`, `build` or `test` runs a single step.
