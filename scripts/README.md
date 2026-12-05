# The example check

`check-example.ts` keeps three things in agreement: README, `main` and `example/limit-rows`.
The expected values (branch, section, draft item, final item) live in [`example.json`](example.json).

```text
main      o-------------------o---------------o-------->  intent.md: starting point, no limit
           \                   \ maintainer merges main back (after an intent.md fix)
example     o------o-----------o----------------------->  intent.md: main + final item
            |      |
            |      learner 2: replaces the draft with the final item (after review)
            learner 1: adds the draft item to "Границы"
```

## What it checks

| Check | Why |
|---|---|
| README quotes the draft and the final item | learners compare their work with these lines |
| `main`: sections present, neither item yet | the exercise must start from scratch |
| two learner commits, only `intent.md` touched | the lesson teaches edit, review, fix in one request |
| learner 1 inserts the draft into the section | same |
| learner 2 directly follows and replaces that line | same |
| final `intent.md` = `main` + the final item in the section | the compare view shows exactly one rule |

## Design decisions

- **Data, not prose.** README must contain the item texts from `example.json`, in any quotes, so
  rewording README around them does not break CI, while changing an item in one place does.
- **Merge-strategy independent.** The final file is compared with `main` directly, not with a merge
  base, and learner commits are found by their author address `@example.invalid`. Squash-merged fixes
  on `main` and maintainer merge commits on the example do not change the result.
- **Pure checks over a snapshot.** `readSnapshot` does all Git and file I/O; `checkStart`,
  `checkCommits` and `checkResult` are pure and unit-tested on line arrays. Integration tests build
  real repositories: a detached merge HEAD as in `pull_request`, a CRLF checkout, a squash-merged
  fix, a missing branch and a shallow clone.
- **Working tree on `main`.** A local run sees uncommitted edits; lines split on `\r?\n`, so CRLF
  checkouts read the same.
- **Not a golden patch.** A stored `git diff` would pin the final state but not the two-step story,
  and it would need regenerating after every edit of `intent.md`.
- **Tooling.** TypeScript 7 in strict mode, run by Node.js 26 type stripping. No runtime dependencies;
  `typescript` and `@types/node` are dev-only and kept current by Dependabot with the action pins.

## Limits

- The workflow runs for `main` only: pushes, pull requests to it, the daily schedule. A push to
  `example/limit-rows` is checked by the next daily run or a manual one.
- GitHub disables scheduled runs in a public repository after 60 days without activity. Re-enable
  the workflow in Actions if that happens.
- Forks skip CI: after the lesson a learner's `main` already has the limit.

```sh
npm ci
npm run typecheck && npm test && npm run check
```
