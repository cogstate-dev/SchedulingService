# Vertical Slicing

A vertical Task is a **tracer bullet**: the smallest useful path through every layer needed to prove one real behavior.
It leaves the product, artifact set, or execution surface in a more reviewable state immediately after the Task finishes.

A good implementation Task:
- delivers user-observable or Initiative-owner-reviewable behavior;
- cuts through all necessary layers for that behavior: contract, backend/service, UI/CLI/API surface, validation, tests, docs as applicable;
- demonstrates acceptance from the product surface or a realistic harness, not merely by inspecting internal modules;
- exercises any shared contract/schema/API it introduces inside the same Task;
- can be reviewed without waiting for a later integration Task.

## Verticality Gate

For each proposed implementation Task, answer all five questions:

1. What can the user or Initiative Owner demonstrate when this Task alone is done?
2. Which Initiative acceptance criterion or accepted Artifact behavior does that demonstration advance?
3. Which layers must change for that demonstration to work end-to-end?
4. Are the new or changed contracts exercised by this Task's behavior?
5. Would a later Task be the first time this behavior becomes integrated?

A Task passes when answers 1-4 are concrete and answer 5 is **no**.
If it fails, merge it into the smallest vertical Task that exercises the seam, or recast it as an artifact/research/prototype Task under **Deviation from Vertical Slicing**.

## Horizontal-Slice Rejector

Implementation Tasks shaped by package, layer, or role are rejected by default:

- shared/common contracts only
- backend/service only
- frontend/renderer/UI only
- tests for previous work only
- wiring/integration after separate layers
- broad backend/frontend/QA handoffs

They become valid only when the Task summary proves a complete reviewable increment through that layer boundary.
For example, “add a WebSocket contract” is horizontal; “open an existing Workspace and show its state through the WebSocket contract” is vertical.

## Enabling Work

Extract enabling work as a tracer bullet, not as a standalone layer.
A contract-locking Task must prove one real behavior through the contract it locks.

Use enabling Tasks to unlock safe parallelism only when they create a durable seam for later independent vertical slices.
Good enabling Tasks often look like:
- first route/page/state that establishes layout and component conventions;
- first backend operation exercised through the real app boundary;
- first schema/contract exercised by a visible behavior;
- first fixture-backed acceptance path that later slices can copy.

Artifact-producing enabling Tasks are appropriate when uncertainty blocks implementation: architecture, design, specification, research, or prototype Artifacts.
They should reduce ambiguity, not implement hidden layers.

## Right-size Tasks

Choose the smallest Task that still delivers an independently meaningful increment, roughly one focused agent session.

Split when:
- each side remains independently reviewable;
- the split unlocks parallel vertical work;
- acceptance for one Task would sprawl.

Keep together when:
- one side would be only a layer, contract, helper, or mock;
- the first reviewable behavior appears only after recombining the pieces;
- a single agent would naturally complete the increment in one pass.

## Integration Task Smell

A final integration or verification Task is a smell when earlier implementation Tasks are not independently runnable and reviewable.

## Slicing example

Initiative: build a web calculator that performs operations on the backend.

Good slices:
- **001**: Skeleton web UI with input and numeric buttons.
  Reviewable increment: user can interact with the calculator shell; future Tasks inherit layout and component conventions.
- **002**: Addition end-to-end.
  Reviewable increment: user enters two numbers, clicks add, backend computes, UI displays result; API contract is proven.
- **003+**: Other operations end-to-end, in parallel.

Rejected slices:
- **001**: Implement backend calculator logic for all operations.
- **002**: Implement web UI for all operations.
- **003**: Integrate backend and UI.

The rejected plan delays the first reviewable behavior until integration and maximizes rework risk.
These Tasks are layers, not increments.

## Deviation from Vertical Slicing

Deviate from vertical slicing when implementation is blocked by high uncertainty that can be reduced through:
- specification clarification
- architecture design
- UI/UX design
- prototyping
- research

Present the rationale and plan artifact-producing Tasks.
Do not perform the enabling work during planning.
The next planning wave will slice implementation against the new Artifacts.
