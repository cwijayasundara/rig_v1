---
sprint: <N>
prd: [FR-1]
depends: []
estimate_days: 1
kind: internal
owner:
status: draft
scope: []
touches: []
---
# <Intent title>

<!-- owner: left empty at chart; a person fills it in. One intent is 1 to 2 engineer-days; bigger, split it. Every behaviour cites the PRD requirement it serves. -->

## Intent

<!-- Why, who has the problem, what done looks like. At most 15 lines. -->

## Non-goals

<!-- Phrase each as a prohibition, for example: "Do not add operations not listed under Interfaces." -->

## Design

<!-- Only the parts this intent adds or changes, named as in architecture.md, one row each:
| Part | Responsibility | Must not |
|---|---|---|
-->

## Interfaces

<!-- kind: boundary (adds or changes an HTTP, message or downstream interface): one line each, `Contract: <file>` and `Example: <file>`, with exact statuses, headers and numbers in the contract. An example file is `<dir>/examples/<name>-<status>.json` beside its contract `<dir>/<name>.yaml`: JSON with a `request` and a `response` whose `status` is that number, a status the contract lists (`chart check` blocks a mismatch). kind: internal: write none. -->

## Behaviours

<!-- - B1 (FR-3): one observable behaviour, stated from outside the system. The parentheses cite an FR-n or NFR-n id, then the requirements.md ids the behaviour serves, e.g. (FR-4, AC-4.1) or (FR-4, DR-2), keeping every number, limit and "never" of those rows; an acceptance-criterion id may follow it (FR-3, AC-3.1) but never stands alone. A behaviour that only says a check the sensors already run stays clean ends with [sensor: <ids>], such as [sensor: lint, types], instead of a test. -->

### Failure behaviour

<!-- What happens on a timeout, a dependency that is down or returns garbage, or a caller that sends too much: each a B-number with exact statuses, headers and numbers. With no such case write `none: <reason>` (a bare `none` is reported for a boundary intent). -->

## Tests required

<!-- Per behaviour: the level (unit, contract, end-to-end) and the file that will hold it. -->

## Open questions

<!-- `- Q1: <question>. Recommended answer: <answer>` per question, or none. An answered question moves to `## Resolved` at the end of the file as `- Q1: <answer> (confirmed at chart by <who>)` or `(proposed at chart)`: `sdlc.ts chart answer <N> <slug> Q1 "<answer>"` does both. -->

none
