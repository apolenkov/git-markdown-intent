// Checks the course example against README.
//
// main is the starting point of the exercise: intent.md has no export limit yet.
// example/limit-rows is the worked example: the learner's commits add exactly one
// item to one section of intent.md. README names that section and item, so README,
// main and the example branch must agree. Messages are in Russian, like the course.
//
// Usage: node scripts/check-example.ts [example-ref]
// Exit code 1 means at least one check failed; every check is listed either way.

import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

export const INTENT = 'intent.md';
export const SECTIONS = ['Проблема', 'Границы', 'Задача'];
/** README: «два коммита ученика, как в уроке» (the edit, then the fix after review). */
export const LEARNER_COMMITS = 2;
export const DEFAULT_EXAMPLE = 'origin/example/limit-rows';
const EXPECTED = /Ожидаемый итог: в разделе «([^»]+)» появился пункт «([^»]+)»/;

export interface Result {
  name: string;
  problem?: string;
}

/** Runs the checks in a Git working tree whose HEAD is the starting point. */
export function checkExample(dir: string, example = DEFAULT_EXAMPLE): Result[] {
  const git = (...args: string[]): string =>
    execFileSync('git', args, { cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  const results: Result[] = [];
  const check = (name: string, run: () => string | undefined): boolean => {
    let problem: string | undefined;
    try {
      problem = run();
    } catch (error) {
      problem = error instanceof Error ? error.message.split('\n')[0] : String(error);
    }
    results.push({ name, problem });
    return problem === undefined;
  };

  let section = '';
  let item = '';
  let start = '';

  check('README: ожидаемый итог назван', () => {
    const match = EXPECTED.exec(readFileSync(join(dir, 'README.md'), 'utf8'));
    if (!match) return 'нет строки «Ожидаемый итог: в разделе «…» появился пункт «…»»';
    [, section, item] = match;
  });

  check(`main: в ${INTENT} есть разделы ${SECTIONS.join(', ')}`, () => {
    start = readFileSync(join(dir, INTENT), 'utf8');
    const missing = SECTIONS.filter((title) => !sectionSpan(lines(start), title));
    if (missing.length > 0) return `нет разделов: ${missing.join(', ')}`;
  });

  check(`main: в ${INTENT} предела выгрузки ещё нет`, () => {
    if (/10[\s\u00a0]?000/.test(start)) return 'исходная точка уже содержит число 10 000';
    if (item && start.includes(item)) return 'исходная точка уже содержит ожидаемый пункт';
  });

  const found = check(`пример: ветка ${example} доступна`, () => {
    try {
      git('rev-parse', '--verify', '--quiet', `${example}^{commit}`);
    } catch {
      return `ветки нет: выполните git fetch origin`;
    }
  });
  if (!found) return results;

  const base = git('merge-base', 'HEAD', example).trim();
  const show = (ref: string): string => git('show', `${ref}:${INTENT}`);

  check(`пример начат от текущего ${INTENT} в main`, () => {
    if (show(base) !== start) return `${INTENT} в main изменился после начала примера: влейте main в ветку примера`;
  });

  check(`пример: ${LEARNER_COMMITS} коммита ученика`, () => {
    const count = Number(git('rev-list', '--no-merges', '--count', `HEAD..${example}`));
    if (count !== LEARNER_COMMITS) return `коммитов ученика ${count}, в README обещано ${LEARNER_COMMITS}`;
  });

  check(`пример меняет только ${INTENT}`, () => {
    const extra = git('diff', '--name-only', base, example)
      .split('\n')
      .filter((path) => path && path !== INTENT);
    if (extra.length > 0) return `лишние файлы: ${extra.join(', ')}`;
  });

  check('пример добавляет ровно ожидаемый пункт в нужный раздел', () => {
    if (!item) return 'ожидаемый пункт не назван в README';
    const after = lines(show(example));
    const inserted = singleInsertion(lines(show(base)), after);
    if (inserted === undefined) return `${INTENT} в примере отличается от main не одной добавленной строкой`;
    if (after[inserted] !== `- ${item}`) return `добавлена строка «${after[inserted]}», ожидалась «- ${item}»`;
    const span = sectionSpan(after, section);
    if (!span || inserted <= span.heading || inserted >= span.end) return `пункт добавлен вне раздела «${section}»`;
  });

  return results;
}

function lines(text: string): string[] {
  return text.split('\n');
}

/** Heading line of a level-2 section and the first line after the section. */
export function sectionSpan(text: string[], title: string): { heading: number; end: number } | undefined {
  const heading = text.indexOf(`## ${title}`);
  if (heading === -1) return undefined;
  const next = text.findIndex((line, index) => index > heading && line.startsWith('## '));
  return { heading, end: next === -1 ? text.length : next };
}

/** Index of the only line added to `before`, or undefined if the change is anything else. */
export function singleInsertion(before: string[], after: string[]): number | undefined {
  if (after.length !== before.length + 1) return undefined;
  let index = 0;
  while (index < before.length && before[index] === after[index]) index++;
  return after.slice(index + 1).every((line, offset) => line === before[index + offset]) ? index : undefined;
}

if (import.meta.main) {
  const results = checkExample(process.cwd(), process.argv[2]);
  for (const { name, problem } of results) {
    console.log(problem === undefined ? `ok    ${name}` : `FAIL  ${name}: ${problem}`);
  }
  process.exitCode = results.some((result) => result.problem !== undefined) ? 1 : 0;
}
