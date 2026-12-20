---
name: enki-review
description: Review an Enki Task implementation for functional completeness, bugs, and regressions.
argument-hint: <task.yml> to review.
disable-model-invocation: true
---

# enki-review

Review one Task's implementation. Assess correctness, not architecture. Leave code, Task records, and Git staging untouched.

## Steps

1. **Orient.** Read the supplied Task, its parent Initiative, its references, and relevant dependency outputs. Use `.enki/schemas/task.schema.yml` for Task field meanings. Inspect the current uncommitted changes, including staged, unstaged, and untracked files. Use the Task's outputs as pointers, not as a limit on what to inspect. Ignore `.scratch/` and earlier review reports throughout the review.

   Completion criterion: identify the work attributable to this Task and understand each goal, instruction, and acceptance condition it must meet.

2. **Trace behavior.** Follow changed paths through their callers, dependencies, and tests. Check every acceptance condition against the implementation and look for functional regressions caused by the changes. Check whether tests actually exercise testable acceptance conditions and important regression paths, with assertions that would fail if the behavior broke. Run useful repository-specific checks or focused reproductions when they help establish correctness. Keep the review centered on behavior rather than running checks for their own sake.

   Completion criterion: each acceptance condition and relevant changed behavior has been assessed against the code, and material behavior has been checked against the tests that claim to prove it.

3. **Confirm findings.** Report an unmet Task requirement or regression only when a reproduction or code trace demonstrates it. Report a test gap when inspection shows that material Task behavior has no meaningful test, or that existing tests do not assert the behavior they claim to cover. For a behavior defect, state the expected behavior, what happens instead, the evidence, and the consequence. For a test gap, name the behavior, the absent or misleading assertion, and the failure it would miss. Cite file paths or reproduction steps. Group symptoms of the same defect. Treat speculation and architectural preferences as non-findings. Keep concerns that could not be verified out of the fix handoff.

   Completion criterion: every finding is actionable and supported by evidence; an empty finding set is valid.

4. **Hand off.** If there are findings, write a new Markdown file at `.scratch/enki-review-<initiative-slug>-<task-id>-<timestamp>.md`. Use a timestamp precise enough to give each run its own file. Include the Task path and the confirmed findings only. Do not read or overwrite earlier reports. In chat, summarize the findings and print the relative report path. If there are no findings, write no file and say so. In either case, mention unverified concerns or checks you could not complete in chat, separately from confirmed findings.

   Completion criterion: the chat distinguishes confirmed findings from uncertainty, and any report is a self-contained handoff for the executing agent.
