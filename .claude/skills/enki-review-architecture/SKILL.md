---
name: enki-review-architecture
description: Review the current structural architecture produced by an Enki Initiative. Use when assessing accumulated Initiative implementation for decomposition problems, architectural debt, or readiness for completion.
argument-hint: <initiative.yml> to review.
disable-model-invocation: true
---

# enki-review-architecture

Review the current project structure represented by an Enki Initiative. Produce a report. Do not change project code.

Consult:
- `.enki/schemas/initiative.schema.yml` — Initiative fields
- `.enki/schemas/task.schema.yml` — Task fields and output semantics
- `.enki/schemas/architectural-review.schema.yml` — report contract
- `.enki/docs/domain.md` — project domain language
- [`rubric.md`](rubric.md) — required structural rules and controlled vocabulary

**DO NOT** read pre-existing `architectural-review-*.yml` reports.

## Steps

1. **Orient.**
   Read the supplied `initiative.yml` and every Task file in its `tasks/` directory.
   Identify all Tasks with `status: done`. Stop without writing a report when no Task is done.

   Read every completed Task output.
   Read relevant Initiative Artifacts, repository instructions, local architecture documents, and project code.
   Use unfinished Tasks as context only.
   When an output is absent or cannot be found, inspect the project code that implements the completed Task goal.

   Review project code only.
   Do not inspect external code, dependencies, vendored code, build products, or caches.
   Treat generated project code as evidence about its generator or source contract.

   Completion criterion: every completed Task has an understood implementation scope.

2. **Inspect the current structure.**
   Start with code named by completed Task outputs.
   Expand to other project code when it is relevant to the Initiative implementation.
   Inspect callers, dependencies, construction sites, contracts, tests, and competing implementations as needed.

   Assess the current repository state. Do not use Git history or prior architectural-review reports.
   Do not run tests or specialized architecture analyzers.

   Completion criterion: each relevant structural relationship has enough evidence for rubric evaluation.

3. **Apply the complete rubric.**
   Read `rubric.md` and every file that it requires. Apply each rule exactly once.
   Use `pass`, `finding`, `needs-verification`, or `not-applicable` for each rule.
   Require a note for `not-applicable`. Add a note to `pass` only when the result is not obvious.

   Group symptoms that have one structural cause into one finding.
   A confirmed finding must satisfy the shared finding test in `rubric.md`. Keep uncertain concerns separate.
   Consider the pattern intents, but name a pattern only when it makes the resolution more precise.

   Assign confirmed finding IDs in report order as `AR-001`, `AR-002`, and so on.
   Assign uncertain item IDs in report order as `AV-001`, `AV-002`, and so on.
   Make each concern's `rules` consistent with its coverage references.

   Completion criterion: every rule ID has one disposition and every report reference resolves to a finding or verification item.

4. **Write a compact report.**
   Follow `.enki/schemas/architectural-review.schema.yml`. Use controlled language as defined in `rubric.md`.
   Do not repeat Task titles, Task outputs, Initiative content, or source code.

   Use stable paths and symbol names. Line numbers are optional. Cite no more than five evidence items per concern.
   State the target responsibility split and dependency direction in each resolution.
   Do not provide implementation steps.

   Derive `outcome`:
   - use `findings` when `findings` is not empty;
   - otherwise use `needs-verification` when `needs_verification` is not empty;
   - otherwise use `clear`.

   Completion criterion: the report is concise, self-contained, and conforms to the report schema.

5. **Persist the Artifact.**
   In this Initiative Record, find the highest existing `artifacts/architectural-review-NN.yml` sequence. Add one.
   Start at `01`. Use at least two digits in the filename and store the sequence as an integer in the report.

   Create the new report. Append this reference to the Initiative Artifact Inventory:

   ```yaml
   - path: "./artifacts/architectural-review-NN.yml"
     summary: <One-sentence summary of the report>
   ```

   Never replace a prior report.

   Completion criterion: one new report exists and `initiative.yml` contains one new reference to it.

## Controlled language

Use these rules in the review and in the report:

- Use one requirement in each sentence.
- Use short sentences.
- Use active voice.
- Use the defined terms.
- Use one term for one meaning.
- State a condition before its result.

## Boundaries

- During a review, write only the new report and its reference in `initiative.yml`.
- Do not modify code, tests, Task files, prior reports, other Artifacts, schemas, or skills.
- Leave staging and committing to the human.
