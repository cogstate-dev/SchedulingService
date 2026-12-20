---
name: enki-execute
description: Execute an Enki Task from its task file — orient from the Initiative, do the work, self-check against the Task's acceptance, record what changed, and mark it done without committing.
argument-hint: <task.yml> to execute.
disable-model-invocation: true
---

# enki-execute

Execute one Enki Task.

This skill owns *how to execute*. It does not restate facts that live elsewhere — consult:
- `.enki/schemas/task.schema.yml` — each Task field's meaning and its execution guidance
- `.enki/schemas/initiative.schema.yml` — each Initiative field's meaning
- `.enki/docs/layout.md` — where files live and what is canonical
- `.enki/docs/terms.md` — Enki vocabulary

## Steps

1. **Orient.** Read the Task — your contract — and its parent Initiative for context and its Artifact Inventory.
   Then read references the Task points to.
   Keep digging until you could satisfy the Task's acceptance criteria without guessing:
   - Review the Initiative's Artifact Inventory for potentially relevant artifacts and read them
   - Read dependency Tasks and their references
   - Consult broader repo code/docs
2. **Do the work** to satisfy the Task, following its guidance.
3. **Self-check** the Task against its goal and acceptance criteria.
   If criteria cannot be genuinely satisfied, report what failed and why, and stop.
4. **Record completion** on the Task file and the Initiative Artifact Inventory as the schema directs.
5. **Report, then stop.** Summarize what changed and how acceptance was met — the human reviews the diff and commits.

## Boundaries

- Git is canonical; nothing is real until the human commits. Leave staging and committing to them.
- Stay inside this Task's contract — the scope, edits, and outputs it authorizes.
- Creating, reshaping, or modifying other Tasks belongs to planning, not execution.
- Make code comments self-sufficient. Don't link to Initiative Record files or Artifacts that can go stale or be deleted.
