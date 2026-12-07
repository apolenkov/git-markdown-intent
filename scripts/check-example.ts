// Checks the worked example of the course. Design notes: scripts/README.md.
//
// main holds the starting point of the exercise. example/limit-rows holds two learner
// commits: the first adds a draft item to one section of intent.md, the second replaces
// it after review. example.json names the section, the draft and the final item; README
// must show both items to learners. Messages are in Russian, like the course.
//
// Usage: npm run check [-- <example-ref>]   Every check is listed; exit code 1 means a failure.
// On a pull request (GITHUB_EVENT_NAME=pull_request) an example that is only behind main is a WARN.

import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

export interface Example {
  branch: string;
  file: string;
  requiredSections: string[];
  targetSection: string;
  draft: string;
  item: string;
  learnerEmail: string;
}

/** A learner commit as the checks need it: what it touched and intent.md around it. */
export interface Commit {
  sha: string;
  parent: string;
  files: string[];
  before: string[];
  after: string[];
}

/** Everything the checks read, collected once from the working tree and Git. */
export interface Snapshot {
  readme: string;
  start: string[];
  final: string[];
  commits: Commit[];
  /** What Compare main...example shows: changed files, file events (mode, rename), intent.md at the merge base. */
  compare: { files: string[]; summary: string; base: string[] };
}

export interface Result {
  name: string;
  problem?: string;
  /** Does not fail the run: a state that is expected for a while and has a next step. */
  warning?: string;
}

export const LEARNER_COMMITS = 2;

const result = (name: string, problem?: string): Result => (problem ? { name, problem } : { name });
const listed = (label: string, items: string[]): string | undefined =>
  items.length ? `${label}: ${items.join('; ')}` : undefined;

const QUOTES = [
  ['"', '"'],
  ['«', '»'],
  ['„', '“'],
  ['“', '”'],
] as const;

/** README quotes the whole item in a matching pair of quotes: "…", «…», „…“ or “…”. */
export function quotes(text: string, item: string): boolean {
  return QUOTES.some(([open, close]) => text.includes(`${open}${item}${close}`));
}

/** main: README shows both items, intent.md is the starting point. */
export function checkStart(example: Example, { readme, start }: Snapshot): Result[] {
  const items = [example.draft, example.item];
  const missingSections = example.requiredSections.filter((title) => !sectionSpan(start, title));
  return [
    result(
      'README показывает черновой и итоговый пункты',
      listed(
        'нет в README пункта в кавычках',
        items.filter((item) => !quotes(readme, item)),
      ),
    ),
    result(
      `main: в ${example.file} есть разделы ${example.requiredSections.join(', ')}`,
      listed('нет разделов', missingSections),
    ),
    result(
      `main: в ${example.file} предела еще нет`,
      listed(
        'исходная точка уже содержит',
        items.filter((item) => start.some((line) => line.includes(item))),
      ),
    ),
  ];
}

/** example: two learner commits, a draft in the section and then its fix. */
export function checkCommits(example: Example, commits: Commit[]): Result[] {
  const [first, second] = commits;
  const count = result(
    'пример: два коммита ученика',
    commits.length === LEARNER_COMMITS ? undefined : `найдено ${commits.length}`,
  );
  if (!first || !second || commits.length !== LEARNER_COMMITS) return [count];
  const touched = [...new Set(commits.flatMap((commit) => commit.files))].filter(
    (path) => path !== example.file,
  );
  return [
    count,
    result(
      `коммиты ученика меняют только ${example.file}`,
      touched.length ? `лишние файлы: ${touched.join(', ')}` : undefined,
    ),
    result(
      `первый коммит добавляет черновой пункт в раздел "${example.targetSection}"`,
      addedProblem(example, first.before, first.after, example.draft),
    ),
    result('второй коммит заменяет черновой пункт на итоговый', fixProblem(example, first, second)),
  ];
}

/**
 * example vs main: the final intent.md is main's with only the item added to the section.
 * A pull request that fixes intent.md in main always meets a stale example. On a pull request
 * that is a warning, as long as the example is still sound against its own merge base.
 */
export function checkResult(example: Example, snapshot: Snapshot, pullRequest = false): Result {
  const { start, final } = snapshot;
  const name = `итог: ${example.file} из main плюс итоговый пункт в разделе "${example.targetSection}"`;
  if (singleInsertion(start, final) === undefined) {
    if (pullRequest && checkCompare(example, snapshot).problem === undefined) {
      return {
        name,
        warning: `${example.file} в примере отстает от main: влейте main в пример после слияния правки (CONTRIBUTING.md, шаг 3)`,
      };
    }
    return result(
      name,
      `${example.file} в примере расходится с main: влейте main в пример (CONTRIBUTING.md)`,
    );
  }
  return result(name, addedProblem(example, start, final, example.item));
}

/** Compare main...example, the link in README: only intent.md, only the final item. */
export function checkCompare(example: Example, { compare, final }: Snapshot): Result {
  const name = `сравнение main...${example.branch}: только итоговый пункт в ${example.file}`;
  const extra = compare.files.filter((path) => path !== example.file);
  if (extra.length) return result(name, `лишние файлы: ${extra.join(', ')}`);
  if (compare.summary) return result(name, `Git покажет еще: ${compare.summary}`);
  return result(name, addedProblem(example, compare.base, final, example.item));
}

function addedProblem(
  example: Example,
  before: string[],
  after: string[],
  item: string,
): string | undefined {
  const at = singleInsertion(before, after);
  if (at === undefined) return 'изменение не сводится к одной новой строке';
  if (after[at] !== `- ${item}`) return `добавлена строка "${after[at]}", ожидалась "- ${item}"`;
  if (!inSection(after, example.targetSection, at))
    return `пункт вне раздела "${example.targetSection}"`;
}

function fixProblem(example: Example, first: Commit, second: Commit): string | undefined {
  if (second.parent !== first.sha) return 'второй коммит идет не сразу за первым';
  const at = singleReplacement(second.before, second.after);
  if (at === undefined) return 'изменение не сводится к замене одной строки';
  if (second.before[at] !== `- ${example.draft}`) return `заменена строка "${second.before[at]}"`;
  if (second.after[at] !== `- ${example.item}`)
    return `получилась строка "${second.after[at]}", ожидалась "- ${example.item}"`;
}

/** Parses the text of example.json and checks it, so a syntax error also names the file. */
export function readExample(text: string): Example {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch (error) {
    throw new Error(`example.json: ${error instanceof Error ? error.message : String(error)}`);
  }
  return parseExample(value);
}

/** Checks the parsed example.json: every field is there and of the right kind, and the pieces agree. */
export function parseExample(value: unknown): Example {
  if (typeof value !== 'object' || value === null || Array.isArray(value))
    throw new Error('example.json: ожидался объект');
  const data = value as Record<string, unknown>;
  const text = (key: string): string => {
    const field = data[key];
    if (typeof field !== 'string' || field.trim() === '')
      throw new Error(`example.json: поле ${key} должно быть непустой строкой`);
    return field;
  };
  const sections: unknown = data.requiredSections;
  if (
    !Array.isArray(sections) ||
    sections.length === 0 ||
    !sections.every((title) => typeof title === 'string' && title.trim() !== '')
  ) {
    throw new Error('example.json: поле requiredSections должно быть непустым списком строк');
  }
  const example: Example = {
    branch: text('branch'),
    file: text('file'),
    requiredSections: sections as string[],
    targetSection: text('targetSection'),
    draft: text('draft'),
    item: text('item'),
    learnerEmail: text('learnerEmail'),
  };
  if (!example.requiredSections.includes(example.targetSection))
    throw new Error('example.json: targetSection должен быть в requiredSections');
  if (example.draft === example.item) throw new Error('example.json: draft и item совпадают');
  return example;
}

/** Reads the snapshot. Learner commits are those on the example, not on HEAD, by a learner identity. */
export function readSnapshot(
  dir: string,
  example: Example,
  ref: string,
  env = process.env,
): Snapshot {
  const git = (...args: string[]): string =>
    execFileSync('git', args, {
      cwd: dir,
      env,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
  const root = git('rev-parse', '--show-toplevel').trim();
  if (git('rev-parse', '--is-shallow-repository').trim() === 'true') {
    throw new Error('неполная история: выполните git fetch --unshallow');
  }
  try {
    git('rev-parse', '--verify', '--quiet', `${ref}^{commit}`);
  } catch {
    throw new Error(`ветки ${ref} нет: выполните git fetch origin`);
  }
  // Committed files are compared byte for byte, so a line-ending change shows up as a change.
  const show = (rev: string): string[] => git('show', `${rev}:${example.file}`).split('\n');
  const changed = (from: string, to: string): string[] =>
    git('diff', '--no-relative', '--name-only', from, to).split('\n').filter(Boolean);
  const log = [
    'log',
    '--no-merges',
    '--reverse',
    '--fixed-strings',
    `--author=${example.learnerEmail}`,
    '--format=%H %P',
  ];
  const shas = git(...log, `HEAD..${ref}`)
    .split('\n')
    .filter(Boolean);
  const base = git('merge-base', 'HEAD', ref).trim();
  return {
    readme: readFileSync(join(root, 'README.md'), 'utf8'),
    start: lines(readFileSync(join(root, example.file), 'utf8')),
    final: show(ref),
    commits: shas.map((line) => {
      const [sha = '', parent = ''] = line.split(' ');
      if (!parent) throw new Error(`коммит ученика ${sha} без родителя`);
      return { sha, parent, files: changed(parent, sha), before: show(parent), after: show(sha) };
    }),
    compare: {
      files: changed(base, ref),
      summary: git('diff', '--no-relative', '--summary', base, ref).trim(),
      base: show(base),
    },
  };
}

export function checkExample(example: Example, snapshot: Snapshot, pullRequest = false): Result[] {
  return [
    ...checkStart(example, snapshot),
    ...checkCommits(example, snapshot.commits),
    checkResult(example, snapshot, pullRequest),
    checkCompare(example, snapshot),
  ];
}

/** Splits a working-tree file into lines; a CRLF checkout (core.autocrlf) reads the same as LF. */
export function lines(text: string): string[] {
  return text.split(/\r?\n/);
}

/** Heading line of a level-2 section and the first line after the section. */
export function sectionSpan(
  text: readonly string[],
  title: string,
): { heading: number; end: number } | undefined {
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
export function singleInsertion(
  before: readonly string[],
  after: readonly string[],
): number | undefined {
  if (after.length !== before.length + 1) return undefined;
  let index = 0;
  while (index < before.length && before[index] === after[index]) index++;
  return after.slice(index + 1).every((line, offset) => line === before[index + offset])
    ? index
    : undefined;
}

/** Index of the only line that differs, or undefined if the change is anything else. */
export function singleReplacement(
  before: readonly string[],
  after: readonly string[],
): number | undefined {
  if (after.length !== before.length) return undefined;
  const changed = after.flatMap((line, index) => (line === before[index] ? [] : [index]));
  return changed.length === 1 ? changed[0] : undefined;
}

if (import.meta.main) {
  let results: Result[];
  try {
    const example = readExample(readFileSync(new URL('example.json', import.meta.url), 'utf8'));
    const ref = process.argv[2] ?? `origin/${example.branch}`;
    const pullRequest = process.env.GITHUB_EVENT_NAME === 'pull_request';
    results = checkExample(example, readSnapshot(process.cwd(), example, ref), pullRequest);
  } catch (error) {
    results = [
      result('чтение репозитория', error instanceof Error ? error.message : String(error)),
    ];
  }
  for (const { name, problem, warning } of results) {
    if (problem !== undefined) console.log(`FAIL  ${name}: ${problem}`);
    else if (warning !== undefined) console.log(`WARN  ${name}: ${warning}`);
    else console.log(`ok    ${name}`);
  }
  process.exitCode = results.some((check) => check.problem !== undefined) ? 1 : 0;
}
