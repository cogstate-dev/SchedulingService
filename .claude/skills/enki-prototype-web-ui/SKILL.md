---
name: enki-prototype-web-ui
description: Prototype how a web UI should look and feel as a standalone Enki Artifact. Use when a Task calls for a UI design or prototype, iterating on an existing view's look, or answering "how should this look" before implementation — building a real, minimal, feedback-annotated prototype in the project's own web stack.
argument-hint: <task.yml> the prototype serves.
---

# enki-prototype-web-ui

Build a **prototype** that answers one question: *how should this look and feel?*
A prototype is the minimal interactive presentation layer — the real product's look, stripped of everything that does not serve that question: integrations, backend, tests, error handling. It must still **feel real**: built in the project's own web stack, using its real components.

This skill owns *how to prototype*. It does not restate facts that live elsewhere — consult:
- `.enki/schemas/task.schema.yml` — Task fields and output semantics
- `.enki/schemas/initiative.schema.yml` — Initiative fields
- `.enki/docs/layout.md` — where Artifacts live and what is canonical
- `.enki/docs/terms.md` — Enki vocabulary
- [`feedback.js`](feedback.js) — the drop-in review strip, its `data-proto-id` contract, and the feedback-file schema

## Composition

This skill provides the work for a prototype Task; it runs inside other skills, so it defers rather than duplicates:
- **[enki-execute](../enki-execute/SKILL.md)** drives the Task around it. Execute already oriented from the Task, Initiative, and Artifact Inventory; it records Task completion, adds the Artifact Inventory pointer, and leaves committing to the human. Produce the design Artifact and let execute record it.
- **enki-interactively** governs every exchange with the UI/UX expert below. Follow it; do not restate its mechanics.

## Steps

1. **Scout the stack.**
   Inspect the codebase for the web UI framework, component library, existing views that this prototype extends or reshapes, and how the app is run locally.
   Prefer the project's real components; when the design needs a component the library offers but the project has not used yet, install and use it rather than reinventing one.

   Completion criterion: the agent can build a faithful screen in the project's stack without guessing the framework, the available components, or the run story.

2. **Frame the first cut** *(optional).*
   When the direction is uncertain, put the intended approach to the UI/UX expert before building, and adjust.

   Completion criterion: the expert has approved the direction or waved it through.

3. **Build the iteration.**
   Build the minimal prototype that **feels real**: the project's real framework and components, starting from existing views when iterating them, stripped to the presentation that answers the question.
   Wire in the feedback layer: reference this skill's `feedback.js` in place (a `<script src>` at the skill's file for a single HTML prototype, an import of that path otherwise) rather than copying its contents, so iterating on the feedback layer needs no prototype rebuild. Set the review round on `window.ENKI_PROTO_ROUND`.
   When the prototype spans multiple views or routes, register them with `window.EnkiProto.setRoutes(...)` so switching lives inside the review strip rather than mixed into the app's own UI.
   Give every reviewable view and component a stable `data-proto-id` per the overlay's contract, reusing the same id for the same component across iterations.
   Build directly under this Initiative's `artifacts/` as the shape the final Artifact will take — a single file when the stack allows it, otherwise a directory. Inside the repository the project's module resolution, aliases, and dependencies reach the prototype, so it references the project's existing components in place rather than copying them.

   Completion criterion: the prototype runs, presents the intended look and feel, and every reviewable surface is annotatable through the overlay.

4. **Hand off for review.**
   Tell the expert how to run or open the prototype themselves, how to leave contextual comments on components, and that "Complete review" saves their feedback to a downloaded file they should point you to.

   Completion criterion: the expert has everything needed to review and return feedback.

5. **Fold in feedback.**
   Read the feedback file the expert points to. Map each comment to its `data-proto-id` and address it.
   Loop back to step 3 for another round, or proceed once the expert approves the design.

   Completion criterion: every returned comment is addressed, or the expert has approved the design.

6. **Finalize.**
   Strip the feedback layer in place: remove the `feedback.js` reference, the `window.ENKI_PROTO_ROUND`/`EnkiProto.setRoutes` wiring, and the `data-proto-id`s, leaving the prototype where it already lives under `artifacts/`.
   Keep it the lightest faithful shape:
   - a single file when the stack allows it; otherwise
   - a directory holding the faithful multi-file prototype plus a brief `README.md` descriptor explaining the artifact's shape and how to run or compile it, so a single pointer to that descriptor references the whole Artifact.
   Embed design intent that the rendered prototype does not make obvious as inline code comments (single file) or in the descriptor (directory).

   Completion criterion: the Artifact under `artifacts/` carries no feedback-layer traces, presents the same look and feel, and records any non-obvious design notes.

## Boundaries

- A prototype is not production code. It carries no integrations, backend, tests, or error handling — only the minimal interactive presentation that answers "how should this look?".
- Reference the project's existing components in place. Do not copy or rewrite them into the prototype.
- Keep the final Artifact self-sufficient: inline design notes rather than linking to Initiative Record files that can go stale.
- Producing the Artifact is this skill's job; recording Task completion, the Artifact Inventory pointer, and committing belong to the Task flow around it.
