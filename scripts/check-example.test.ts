// Builds small Git repositories shaped like this one and runs the check on them:
// the real layout passes, and each way the example can drift from README fails.

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, test } from 'node:test';
import { checkExample, singleInsertion } from './check-example.ts';

// Fixture repositories ignore the user's Git settings and hooks.
process.env.GIT_CONFIG_GLOBAL = '/dev/null';
process.env.GIT_CONFIG_NOSYSTEM = '1';
Object.assign(process.env, {
  GIT_AUTHOR_NAME: 'Ученик',
  GIT_AUTHOR_EMAIL: 'learner@example.invalid',
  GIT_COMMITTER_NAME: 'Ученик',
  GIT_COMMITTER_EMAIL: 'learner@example.invalid',
});

const ITEM = 'Если строк больше 10 000, система предлагает сузить фильтр';
const README = `Ожидаемый итог: в разделе «Границы» появился пункт «${ITEM}».\n`;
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
const DRAFT = START.replace('неактивна\n', 'неактивна\n- Выгружается не больше 10 000 строк\n');
const DONE = START.replace('неактивна\n', `неактивна\n- ${ITEM}\n`);

const dirs: string[] = [];
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

function repo(): { dir: string; git: (...args: string[]) => string; commit: (files: Record<string, string>, message: string) => void } {
  const dir = mkdtempSync(join(tmpdir(), 'check-example-'));
  dirs.push(dir);
  const git = (...args: string[]) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' });
  const commit = (files: Record<string, string>, message: string) => {
    for (const [path, text] of Object.entries(files)) writeFileSync(join(dir, path), text);
    git('add', '--all');
    git('commit', '--quiet', '--message', message);
  };
  git('init', '--quiet', '--initial-branch=main');
  return { dir, git, commit };
}

/** main at the starting point, example/limit-rows with the two learner commits. */
function lesson(steps: Array<Record<string, string>> = [{ 'intent.md': DRAFT }, { 'intent.md': DONE }]) {
  const r = repo();
  r.commit({ 'README.md': README, 'intent.md': START }, 'start');
  r.git('switch', '--quiet', '--create', 'example/limit-rows');
  steps.forEach((files, index) => r.commit(files, `learner ${index + 1}`));
  r.git('switch', '--quiet', 'main');
  return r;
}

function problems(dir: string): string[] {
  return checkExample(dir, 'example/limit-rows').flatMap(({ name, problem }) => (problem ? [`${name}: ${problem}`] : []));
}

test('the lesson layout passes', () => {
  assert.deepEqual(problems(lesson().dir), []);
});

test('main may move on after main is merged back into the example', () => {
  const r = lesson();
  r.commit({ 'LICENSE': 'MIT\n' }, 'license');
  r.git('switch', '--quiet', 'example/limit-rows');
  r.git('merge', '--quiet', '--no-ff', '--message', 'merge main', 'main');
  r.git('switch', '--quiet', 'main');
  r.commit({ 'SECURITY.md': 'report privately\n' }, 'security');
  assert.deepEqual(problems(r.dir), []);
});

test('fails when main already has the limit', () => {
  const r = lesson();
  r.commit({ 'intent.md': DRAFT }, 'limit on main');
  assert.match(problems(r.dir).join('\n'), /исходная точка уже содержит число 10 000/);
});

test('fails when main changed intent.md after the example started', () => {
  const r = lesson();
  r.commit({ 'intent.md': START.replace('PILOT-001', 'PILOT-002') }, 'new task');
  assert.match(problems(r.dir).join('\n'), /влейте main в ветку примера/);
});

test('fails when README and the example name different items', () => {
  const r = lesson();
  r.commit({ 'README.md': README.replace('сузить фильтр', 'выгрузить частями') }, 'readme');
  assert.match(problems(r.dir).join('\n'), /ожидалась «- Если строк больше 10 000, система предлагает выгрузить частями»/);
});

test('fails when README has no expected result', () => {
  const r = lesson();
  r.commit({ 'README.md': 'Сверьте с примером.\n' }, 'readme');
  assert.match(problems(r.dir).join('\n'), /README: ожидаемый итог назван: нет строки/);
});

test('fails when the item lands outside the section', () => {
  const outside = START.replace('отчёта.\n', `отчёта.\n- ${ITEM}\n`);
  const r = lesson([{ 'intent.md': DRAFT }, { 'intent.md': outside }]);
  assert.match(problems(r.dir).join('\n'), /пункт добавлен вне раздела «Границы»/);
});

test('fails when the example also rewrites another line', () => {
  const r = lesson([{ 'intent.md': DRAFT }, { 'intent.md': DONE.replace('продукте A', 'продукте C') }]);
  assert.match(problems(r.dir).join('\n'), /не одной добавленной строкой/);
});

test('fails when the example touches another file', () => {
  const r = lesson([{ 'intent.md': DRAFT }, { 'intent.md': DONE, 'notes.md': 'draft\n' }]);
  assert.match(problems(r.dir).join('\n'), /лишние файлы: notes\.md/);
});

test('fails when the learner commits are squashed', () => {
  const r = lesson([{ 'intent.md': DONE }]);
  assert.match(problems(r.dir).join('\n'), /коммитов ученика 1, в README обещано 2/);
});

test('fails with a hint when the example branch is not fetched', () => {
  const r = repo();
  r.commit({ 'README.md': README, 'intent.md': START }, 'start');
  assert.match(problems(r.dir).join('\n'), /выполните git fetch origin/);
});

test('singleInsertion finds one added line and rejects anything else', () => {
  assert.equal(singleInsertion(['a', 'c'], ['a', 'b', 'c']), 1);
  assert.equal(singleInsertion(['a'], ['a', 'b']), 1);
  assert.equal(singleInsertion(['a', 'c'], ['a', 'b', 'd']), undefined);
  assert.equal(singleInsertion(['a', 'c'], ['a', 'c']), undefined);
});
