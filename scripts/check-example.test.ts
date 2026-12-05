// Builds small Git repositories shaped like this one and runs the check on them:
// the real layout passes, and each way the example can drift from README fails.

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { devNull, tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, test } from 'node:test';
import { checkExample, numberPatterns, singleInsertion, singleReplacement } from './check-example.ts';

// Fixture repositories ignore the caller's Git environment, settings and hooks,
// including GIT_DIR and GIT_INDEX_FILE that Git passes to hooks.
for (const key of Object.keys(process.env)) {
  if (key.startsWith('GIT_')) delete process.env[key];
}
Object.assign(process.env, {
  GIT_CONFIG_GLOBAL: devNull,
  GIT_CONFIG_NOSYSTEM: '1',
  GIT_AUTHOR_NAME: 'Ученик',
  GIT_AUTHOR_EMAIL: 'learner@example.invalid',
  GIT_COMMITTER_NAME: 'Ученик',
  GIT_COMMITTER_EMAIL: 'learner@example.invalid',
});

const DRAFT_ITEM = 'Выгружается не больше 10 000 строк';
const ITEM = 'Если строк больше 10 000, система предлагает сузить фильтр';
const README = [
  `1. Черновой пункт «${DRAFT_ITEM}» в разделе «Границы».`,
  `Ожидаемый итог: в разделе «Границы» появился пункт «${ITEM}».`,
  '',
].join('\n');
const START = [
  '# Выгрузка отфильтрованных строк в CSV',
  '',
  '## Проблема',
  'В CSV попадают все строки отчёта.',
  '',
  '## Границы',
  '- Меняется только выгрузка в продукте A.',
  '- Пустой результат: кнопка выгрузки неактивна',
  '',
  '## Задача',
  'PILOT-001',
  '',
].join('\n');
const withItem = (text: string, line: string): string => text.replace('неактивна\n', `неактивна\n- ${line}\n`);
const DRAFT = withItem(START, DRAFT_ITEM);
const DONE = withItem(START, ITEM);

type Files = Record<string, string>;

const dirs: string[] = [];
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

function repo() {
  const dir = mkdtempSync(join(tmpdir(), 'check-example-'));
  dirs.push(dir);
  const git = (...args: string[]): string => execFileSync('git', args, { cwd: dir, encoding: 'utf8' });
  const commit = (files: Files, message: string): void => {
    for (const [path, text] of Object.entries(files)) writeFileSync(join(dir, path), text);
    git('add', '--all');
    git('commit', '--quiet', '--message', message);
  };
  git('init', '--quiet', '--initial-branch=main');
  return { dir, git, commit };
}

/** main at the starting point, example/limit-rows with the learner commits. */
function lesson(steps: Files[] = [{ 'intent.md': DRAFT }, { 'intent.md': DONE }]) {
  const r = repo();
  r.commit({ 'README.md': README, 'intent.md': START }, 'start');
  r.git('switch', '--quiet', '--create', 'example/limit-rows');
  steps.forEach((files, index) => r.commit(files, `learner ${index + 1}`));
  r.git('switch', '--quiet', 'main');
  return r;
}

function problems(dir: string, example = 'example/limit-rows'): string {
  return checkExample(dir, example)
    .flatMap(({ name, problem }) => (problem === undefined ? [] : [`${name}: ${problem}`]))
    .join('\n');
}

test('the lesson layout passes', () => {
  assert.equal(problems(lesson().dir), '');
});

test('passes on a detached merge commit, as in a pull_request run', () => {
  const r = lesson();
  r.git('switch', '--quiet', '--create', 'docs');
  r.commit({ 'CONTRIBUTING.md': 'how to help\n' }, 'docs');
  r.git('switch', '--quiet', '--detach', 'main');
  r.git('merge', '--quiet', '--no-ff', '--message', 'pull request', 'docs');
  assert.equal(problems(r.dir), '');
});

test('passes when the working tree has CRLF line endings', () => {
  const r = lesson();
  r.git('config', 'core.autocrlf', 'true');
  rmSync(join(r.dir, 'intent.md'));
  r.git('checkout', '--', 'intent.md');
  assert.equal(problems(r.dir), '');
});

test('main may move on after main is merged back into the example', () => {
  const r = lesson();
  r.commit({ LICENSE: 'MIT\n' }, 'license');
  r.git('switch', '--quiet', 'example/limit-rows');
  r.git('merge', '--quiet', '--no-ff', '--message', 'merge main', 'main');
  r.git('switch', '--quiet', 'main');
  r.commit({ 'SECURITY.md': 'report privately\n' }, 'security');
  assert.equal(problems(r.dir), '');
});

test('an intent.md fix passes once its branch is merged into the example (CONTRIBUTING.md)', () => {
  const r = lesson();
  r.git('switch', '--quiet', '--create', 'fix');
  r.commit({ 'intent.md': START.replace('PILOT-001', 'PILOT-002') }, 'fix task id');
  r.git('switch', '--quiet', '--detach', 'main');
  r.git('merge', '--quiet', '--no-ff', '--message', 'pull request', 'fix');
  assert.match(problems(r.dir), /влейте ветку с правкой в пример/);
  r.git('switch', '--quiet', 'example/limit-rows');
  r.git('merge', '--quiet', '--no-ff', '--message', 'merge fix', 'fix');
  r.git('switch', '--quiet', '--detach', 'main');
  r.git('merge', '--quiet', '--no-ff', '--message', 'pull request', 'fix');
  assert.equal(problems(r.dir), '');
});

test('fails when main already has the limit', () => {
  const r = lesson();
  r.commit({ 'intent.md': DRAFT }, 'limit on main');
  assert.match(problems(r.dir), /исходная точка уже содержит число/);
});

test('fails when main has the number written without a space', () => {
  const r = lesson();
  r.commit({ 'intent.md': withItem(START, 'Не больше 10000 строк') }, 'limit on main');
  assert.match(problems(r.dir), /исходная точка уже содержит число/);
});

test('fails when main lost a section', () => {
  const r = lesson();
  r.commit({ 'intent.md': START.replace('## Задача', '## Тикет') }, 'rename');
  assert.match(problems(r.dir), /нет разделов: Задача/);
});

test('fails when README and the example name different items', () => {
  const r = lesson();
  r.commit({ 'README.md': README.replace('сузить фильтр', 'выгрузить частями') }, 'readme');
  assert.match(problems(r.dir), /ожидалась «- Если строк больше 10 000, система предлагает выгрузить частями»/);
});

test('fails when README has no expected result', () => {
  const r = lesson();
  r.commit({ 'README.md': 'Сверьте с примером.\n' }, 'readme');
  assert.match(problems(r.dir), /нет строки «Ожидаемый итог/);
});

test('fails when the first commit already has the final item', () => {
  const r = lesson([{ 'intent.md': DONE }, { 'notes.md': 'stray\n' }]);
  const found = problems(r.dir);
  assert.match(found, /первый коммит .*ожидалась «- Выгружается не больше 10 000 строк»/);
  assert.match(found, /лишние файлы: notes\.md/);
});

test('fails when the second commit adds a line instead of fixing the draft', () => {
  const r = lesson([{ 'intent.md': DRAFT }, { 'intent.md': withItem(DRAFT, ITEM) }]);
  assert.match(problems(r.dir), /второй коммит .*не заменой одной строки/);
});

test('fails when the item lands outside the section', () => {
  const outside = START.replace('отчёта.\n', `отчёта.\n- ${ITEM}\n`);
  const draftOutside = START.replace('отчёта.\n', `отчёта.\n- ${DRAFT_ITEM}\n`);
  const r = lesson([{ 'intent.md': draftOutside }, { 'intent.md': outside }]);
  assert.match(problems(r.dir), /пункт добавлен вне раздела «Границы»/);
});

test('fails when the example also rewrites another line', () => {
  const r = lesson([{ 'intent.md': DRAFT }, { 'intent.md': DONE.replace('продукте A', 'продукте C') }]);
  assert.match(problems(r.dir), /не одной добавленной строкой/);
});

test('fails when the learner commits are squashed', () => {
  const r = lesson([{ 'intent.md': DONE }]);
  assert.match(problems(r.dir), /коммитов ученика 1, ожидалось 2/);
});

test('fails with a hint when the example branch is not fetched', () => {
  const r = repo();
  r.commit({ 'README.md': README, 'intent.md': START }, 'start');
  assert.match(problems(r.dir), /выполните git fetch origin/);
});

test('fails with a hint in a shallow clone', () => {
  const source = lesson();
  const r = repo();
  rmSync(r.dir, { recursive: true, force: true });
  execFileSync('git', ['clone', '--quiet', '--depth', '1', '--no-single-branch', `file://${source.dir}`, r.dir]);
  assert.match(problems(r.dir, 'origin/example/limit-rows'), /git fetch --unshallow/);
});

test('line helpers find one inserted or one replaced line', () => {
  assert.equal(singleInsertion(['a', 'c'], ['a', 'b', 'c']), 1);
  assert.equal(singleInsertion(['a'], ['a', 'b']), 1);
  assert.equal(singleInsertion(['a', 'c'], ['a', 'b', 'd']), undefined);
  assert.equal(singleReplacement(['a', 'b', 'c'], ['a', 'x', 'c']), 1);
  assert.equal(singleReplacement(['a', 'b'], ['x', 'y']), undefined);
  assert.equal(singleReplacement(['a'], ['a']), undefined);
});

test('number patterns accept thousands separators and reject other numbers', () => {
  const [pattern] = numberPatterns('Если строк больше 10 000, система');
  assert.ok(pattern);
  for (const text of ['10 000', '10000', '10\u00a0000']) assert.ok(pattern.test(text), text);
  for (const text of ['110 000', '10 0001', '1 000']) assert.ok(!pattern.test(text), text);
});
