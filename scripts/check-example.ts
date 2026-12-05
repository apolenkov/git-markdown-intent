// Checks the course example against README.
//
// main is the starting point of the exercise: intent.md has no export limit yet.
// example/limit-rows is the worked example: the first learner commit adds a draft
// item to one section, the second replaces it after review with the final item.
// README names the section, the draft and the final item, so README, main and the
// example branch must agree. Files are read from Git, not from the working tree, so
// line endings of a local checkout do not matter. Messages are in Russian, like the course.
//
// Usage: node check-example.ts [example-ref]   (from any directory of the repository)
// Every check is listed; exit code 1 means at least one failed.

import { execFileSync } from 'node:child_process';

export const INTENT = 'intent.md';
export const SECTIONS = ['Проблема', 'Границы', 'Задача'];
export const LEARNER_COMMITS = 2;
export const DEFAULT_EXAMPLE = 'origin/example/limit-rows';
const EXPECTED = /Ожидаемый итог: в разделе «([^»]+)» появился пункт «([^»]+)»/;
const DRAFT = /Черновой пункт «([^»]+)»/;

export interface Result {
  name: string;
  problem?: string;
}

interface Expected {
  section: string;
  draft: string;
  item: string;
}

/** Runs the checks in a Git repository whose HEAD is the starting point. */
export function checkExample(dir: string, example = DEFAULT_EXAMPLE): Result[] {
  const git = (...args: string[]): string =>
    execFileSync('git', args, { cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  const read = (ref: string, path = INTENT): string[] => lines(git('show', `${ref}:${path}`));
  const results: Result[] = [];
  const check = (name: string, run: () => string | undefined): boolean => {
    let problem: string | undefined;
    try {
      problem = run();
    } catch (error) {
      problem = error instanceof Error ? (error.message.split('\n')[0] ?? String(error)) : String(error);
    }
    results.push(problem === undefined ? { name } : { name, problem });
    return problem === undefined;
  };

  let expected: Expected | undefined;
  let start: string[] | undefined;

  check('README: черновой пункт и ожидаемый итог названы', () => {
    const readme = read('HEAD', 'README.md').join('\n');
    const match = EXPECTED.exec(readme);
    const draft = DRAFT.exec(readme);
    if (!match?.[1] || !match[2]) return 'нет строки «Ожидаемый итог: в разделе «…» появился пункт «…»»';
    if (!draft?.[1]) return 'нет строки «Черновой пункт «…»»';
    expected = { section: match[1], draft: draft[1], item: match[2] };
  });

  check(`main: в ${INTENT} есть разделы ${SECTIONS.join(', ')}`, () => {
    start = read('HEAD');
    const missing = SECTIONS.filter((title) => !sectionSpan(start ?? [], title));
    if (missing.length > 0) return `нет разделов: ${missing.join(', ')}`;
  });

  check(`main: в ${INTENT} предела выгрузки ещё нет`, () => {
    if (!start || !expected) return 'нечего сверять, см. проверки выше';
    const text = start.join('\n');
    if (text.includes(expected.item)) return 'исходная точка уже содержит ожидаемый пункт';
    const number = numberPatterns(expected.item).find((pattern) => pattern.test(text));
    if (number) return `исходная точка уже содержит число из ожидаемого пункта (${number.source})`;
  });

  const found = check(`пример: ветка ${example} доступна`, () => {
    try {
      git('rev-parse', '--verify', '--quiet', `${example}^{commit}`);
    } catch {
      return 'ветки нет: выполните git fetch origin';
    }
  });
  if (!found || !start || !expected) return results;
  const { section, draft, item } = expected;
  const startText = start.join('\n');

  let base = '';
  const related = check(`пример начат от текущего ${INTENT} в main`, () => {
    try {
      base = git('merge-base', 'HEAD', example).trim();
    } catch {
      return 'нет общей истории с main: нужна полная история (git fetch --unshallow)';
    }
    if (read(base).join('\n') !== startText) {
      return `${INTENT} в main изменился после начала примера: влейте ветку с правкой в пример (CONTRIBUTING.md)`;
    }
  });
  if (!related) return results;

  const commits = git('rev-list', '--no-merges', '--reverse', `HEAD..${example}`).split('\n').filter(Boolean);

  check(`пример меняет только ${INTENT}`, () => {
    const extra = git('diff', '--name-only', base, example)
      .split('\n')
      .filter((path) => path && path !== INTENT);
    if (extra.length > 0) return `лишние файлы: ${extra.join(', ')}`;
  });

  check(`пример: ${LEARNER_COMMITS} коммита ученика`, () => {
    if (commits.length !== LEARNER_COMMITS) return `коммитов ученика ${commits.length}, ожидалось ${LEARNER_COMMITS}`;
  });

  if (commits.length === LEARNER_COMMITS) {
    const [first = '', second = ''] = commits;

    check(`первый коммит добавляет черновой пункт в раздел «${section}»`, () => {
      const after = read(first);
      const at = singleInsertion(read(`${first}^`), after);
      if (at === undefined) return `${INTENT} изменён не одной добавленной строкой`;
      if (after[at] !== `- ${draft}`) return `добавлена строка «${after[at]}», ожидалась «- ${draft}»`;
      if (!inSection(after, section, at)) return `пункт добавлен вне раздела «${section}»`;
    });

    check('второй коммит заменяет черновой пункт на ожидаемый', () => {
      const before = read(`${second}^`);
      const after = read(second);
      const at = singleReplacement(before, after);
      if (at === undefined) return `${INTENT} изменён не заменой одной строки`;
      if (before[at] !== `- ${draft}`) return `заменена строка «${before[at]}», а не черновой пункт`;
      if (after[at] !== `- ${item}`) return `получилась строка «${after[at]}», ожидалась «- ${item}»`;
    });
  }

  check(`итог: в разделе «${section}» добавлен ровно ожидаемый пункт`, () => {
    const after = read(example);
    const at = singleInsertion(start ?? [], after);
    if (at === undefined) return `${INTENT} в примере отличается от main не одной добавленной строкой`;
    if (after[at] !== `- ${item}`) return `добавлена строка «${after[at]}», ожидалась «- ${item}»`;
    if (!inSection(after, section, at)) return `пункт добавлен вне раздела «${section}»`;
  });

  return results;
}

/** Splits text into lines, ignoring CRLF line endings. */
export function lines(text: string): string[] {
  return text.split(/\r?\n/);
}

/** Heading line of a level-2 section and the first line after the section. */
export function sectionSpan(text: readonly string[], title: string): { heading: number; end: number } | undefined {
  const heading = text.indexOf(`## ${title}`);
  if (heading === -1) return undefined;
  const next = text.findIndex((line, index) => index > heading && line.startsWith('## '));
  return { heading, end: next === -1 ? text.length : next };
}

function inSection(text: readonly string[], title: string, index: number): boolean {
  const span = sectionSpan(text, title);
  return span !== undefined && index > span.heading && index < span.end;
}

/** Index of the only line added to `before`, or undefined if the change is anything else. */
export function singleInsertion(before: readonly string[], after: readonly string[]): number | undefined {
  if (after.length !== before.length + 1) return undefined;
  let index = 0;
  while (index < before.length && before[index] === after[index]) index++;
  return after.slice(index + 1).every((line, offset) => line === before[index + offset]) ? index : undefined;
}

/** Index of the only line that differs, or undefined if the change is anything else. */
export function singleReplacement(before: readonly string[], after: readonly string[]): number | undefined {
  if (after.length !== before.length) return undefined;
  const changed = after.flatMap((line, index) => (line === before[index] ? [] : [index]));
  return changed.length === 1 ? changed[0] : undefined;
}

/** One pattern per number in the phrase; matches it with or without thousands separators. */
export function numberPatterns(phrase: string): RegExp[] {
  return (phrase.match(/\d[\d\s\u00a0]*\d|\d/g) ?? []).map((token) => {
    const groups = token.replace(/\D/g, '').replace(/\B(?=(\d{3})+$)/g, ' ').split(' ');
    return new RegExp(`(?<!\\d)${groups.join('[\\s\\u00a0]?')}(?!\\d)`);
  });
}

if (import.meta.main) {
  const results = checkExample(process.cwd(), process.argv[2]);
  for (const { name, problem } of results) {
    console.log(problem === undefined ? `ok    ${name}` : `FAIL  ${name}: ${problem}`);
  }
  process.exitCode = results.some((result) => result.problem !== undefined) ? 1 : 0;
}
