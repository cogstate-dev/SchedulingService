---
name: enki-plan
description: Plan the next wave for an Enki Initiative.
argument-hint: <initiative.yml> to plan the next wave for.
disable-model-invocation: true
---

# enki-plan

Plan the next wave for an Enki Initiative.

This skill owns *how to plan*. It does not restate facts that live elsewhere — consult:
- `.enki/schemas/initiative.schema.yml` — Initiative fields
- `.enki/schemas/task.schema.yml` — Task fields and authoring guidance
- `.enki/docs/layout.md` — canonical Enki file layout
- `.enki/docs/terms.md` — Enki vocabulary

<workflow>

Before Checkpoint 1, read:
- `initiative.yml`
- every Task file in `tasks/`
- every reference from `initiative.yml` and Task files that bears on planning
- other repository context needed to judge the next reviewable increment

## Checkpoints

Stop for the user's sign-off at each checkpoint; continue only after agreement.

1. **Refine Initiative understanding.**
   It is not uncommon and even desirable for Initiatives, especially in early stages, to go through the evolution of understanding.
   This happens via interactive design, architecture, specification, and other Tasks that produce Artifacts.
   Correlate the content of available Artifacts with the Initiative brief.
   Present gaps, ambiguities, or conflicts and suggest Initiative modifications when the brief no longer matches the accepted understanding.
   After agreement, update `initiative.yml` if needed.

   Completion criterion: the Initiative brief remains a lightweight North Star for why the Initiative exists and how completion is recognized; detailed behavior stays in Artifacts and Tasks.

2. **Establish state + direction.**
   Present where the Initiative stands:
   - **more work is needed** → continue; or
   - **acceptance is genuinely met** → propose completion, citing which criteria are met by which Tasks/outputs.
     On approval, set `initiative.yml` to completed, write no Tasks, and stop.

   If `todo` Tasks exist, warn that planning will add to an unfinished wave and get confirmation before continuing.

   Completion criterion: the user has agreed either to complete the Initiative or to plan the next wave.

3. **Slice Tasks.**
   Read `vertical-slicing.md` and follow its guidance.
   Present the next *vertical increments*: meaningful, independently reviewable bricks in the wall for the end user or Initiative Owner.
   Emit only work that is well understood now; leave future work that depends on this wave's outcome for a later planning pass.

   Before showing the slice, run the **Verticality Gate** and **Horizontal-Slice Rejector**.
   Reshape every failing Task until it passes.

   For each sliced Task, present summaries only:
   ```markdown
   ---
   **Task**: <Task ID> - <imperative title>
   **Goal**: <one-line outcome>
   **Mode**: <autonomous | interactive>
   **Dependencies**: [<task id - including already done, if dependent; excluding transient: 003 -> 002 -> 001, not 003 -> [001, 002]>, ...]
   **Reviewable increment**: <what can be demonstrated or reviewed when this Task alone is done>
   **Layers touched**: <UI/API/common/backend/docs/tests/etc. needed for that increment>
   **Parallelism**: <optional explanation of downstream safe parallelism>
   ---
   ```

   Completion criterion: every proposed implementation Task has a reviewable increment, exercises the contracts it introduces, and avoids a later Task as the first point where the behavior becomes integrated.

4. **Write Tasks.**
   For each approved Task, copy `.enki/schemas/task.template.yml` to `.enki/initiatives/<initiative slug>/tasks/<task id>-<task slug>.yml`.
   Example Task file name: `001-architecture.yml`.
   Replace template placeholders with Task-specific information and follow `.enki/schemas/task.schema.yml` planning guidance.

   Completion criterion: all approved Task files exist, conform to the schema, and the response summarizes ids, titles, and dependency shape.

</workflow>

## Boundaries

- Git is canonical; nothing is real until the human commits. Leave staging and committing to them.
- During planning, write only new Task files and agreed Initiative changes.
- Durable Artifacts are produced by executing Tasks, not by Planning; author a Task for them.
- Existing Tasks are immutable for Planning: new understanding becomes new Tasks.
