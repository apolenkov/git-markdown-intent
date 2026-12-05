<!-- review-core:start -->

# Review guidelines

Use the review rules from the default branch. Mark a finding `Pre-existing` if the issue was already present in the base revision before the change.

Assign a reviewer in a fresh context, separate from the author. Have Claude review work by other agents. For work by Claude, use Codex if it is permitted to access the data; otherwise use a fresh Claude context.
The reviewer reports findings and the author makes corrections. On a follow-up review, examine the diff since the last reviewed revision.
Allow at most three review rounds. After the third unsuccessful attempt to fix a finding, stop and ask the owner.

Reserve `blocker` and `major` for problems that occur during normal use or an ordinary edit. Deliberately bypassing the project's own tests, such as wrapping a line in `if (false)` or intentionally breaking the code, does not count as a finding. Mention it in at most one line for information.

For each finding, give its severity (`blocker`, `major`, `minor`, or `nit`), `file:line`, the defect, and its impact. Label the evidence as a run or reasoning. End with a verdict.

<!-- project-checks -->

## Project checks

- Сверьте изменение `intent.md` с задачей во вкладке **Changes** (GitLab)
  или **Files changed** (GitHub). Строки, которых задача не касается,
  должны остаться прежними.
- Проверьте пример в ветке `example/limit-rows` по команде из
  раздела [С чем сверить результат](README.md#с-чем-сверить-результат).
  Трехточечное сравнение должно показать правило об ограничении выгрузки.
  То же сверяет `node scripts/check-example.ts`: его запускает CI, порядок
  описан в разделе [Как проверяется пример](README.md#как-проверяется-пример).
- Для правок документации откройте измененные ссылки и проверьте команды
  на свежей копии репозитория.
