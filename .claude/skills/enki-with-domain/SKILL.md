---
name: enki-with-domain
description: Build and sharpen a project's domain model. Use when the user wants to pin down domain terminology or a ubiquitous language, record an architectural decision, or when another skill needs to maintain the domain model.
---

# Domain Modeling

Actively build and sharpen the project's domain model as you interact with the user.
This is the *active* discipline — challenging terms, inventing edge-case scenarios, and writing the glossary and decisions down the moment they crystallise.

At the start of the session, read `.enki/docs/domain.md` to understand the established domain model.


## During the session

### Challenge against the domain model

When the user uses a term that conflicts with the existing language, call it out immediately.
"Your domain model defines 'cancellation' as X, but you seem to mean Y — which is it?"

### Sharpen fuzzy language

When the user uses vague or overloaded terms, propose a precise canonical term.
"You're saying 'account' — do you mean the Customer or the User? Those are different things."

### Discuss concrete scenarios

When domain relationships are being discussed, stress-test them with specific scenarios.
Invent scenarios that probe edge cases and force the user to be precise about the boundaries between concepts.

### Cross-reference with code

When the user states how something works, check whether the code agrees.
If you find a contradiction, surface it: "Your code cancels entire Orders, but you just said partial cancellation is possible — which is right?"

### Update domain.md inline

When a term is resolved, update `domain.md` right there. Don't batch these up — capture them as they happen.

`domain.md` must be totally devoid of implementation details.
Do not treat `domain.md` as a spec, a scratch pad, or a repository for implementation decisions.
It is a glossary and nothing else.


## Structure

```md
# {Domain Name}

{One or two sentence description of what this domain is and why it exists.}

## Language

**Order**:
{A one or two sentence description of the term}

**Invoice**:
A request for payment sent to a customer after delivery.

**Customer**:
A person or organization that places orders.
```

## Rules

- **Be opinionated.** When multiple words exist for the same concept, pick the best one.
- **Keep definitions tight.** One or two sentences max. Define what it IS, not what it does.
- **Only include terms specific to this project's context.** General programming concepts (timeouts, error types, utility patterns) don't belong even if the project uses them extensively. Before adding a term, ask: is this a concept unique to this context, or a general programming concept? Only the former belongs.
- **Group terms under subheadings** when natural clusters emerge. If all terms belong to a single cohesive area, a flat list is fine.
