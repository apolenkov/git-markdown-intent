// Unit tests run the checks on plain line arrays. Integration tests build small Git
// repositories shaped like this one and read them the way CI does.

import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { devNull, tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  checkCommits,
  checkCompare,
  checkExample,
  checkResult,
  checkStart,
  parseExample,
  quotes,
  readExample,
  readSnapshot,
  singleInsertion,
  singleReplacement,
  type Commit,
  type Snapshot,
} from './check-example.ts';

const raw = JSON.parse(readFileSync(new URL('example.json', import.meta.url), 'utf8')) as Record<
  string,
  unknown
>;
const example = parseExample(raw);
const START = [
  '# Выгрузка отфильтрованных строк в CSV',
  '',
  '## Проблема',
  'В CSV попадают все строки отчета.',
  '',
  '## Границы',
  '- Меняется только выгрузка в продукте A.',
  '- Пустой результат: кнопка выгрузки неактивна',
  '',
  '## Задача',
  'PILOT-001',
  '',
];
const README = `Черновой пункт «${example.draft}». Итог: "${example.item}".\n`;
const withItem = (
  text: string[],
  item: string,
  after = '- Пустой результат: кнопка выгрузки неактивна',
): string[] => text.flatMap((line) => (line === after ? [line, `- ${item}`] : [line]));
const DRAFT = withItem(START, example.draft);
const DONE = withItem(START, example.item);
const problems = (results: { name: string; problem?: string }[]): string =>
  results
    .flatMap(({ name, problem }) => (problem === undefined ? [] : [`${name}: ${problem}`]))
    .join('\n');
const commit = (
  sha: string,
  parent: string,
  before: string[],
  after: string[],
  files = [example.file],
): Commit => ({ sha, parent, files, before, after });
const lesson = (): Snapshot => ({
  readme: README,
  start: START,
  final: DONE,
  commits: [commit('a', 'base', START, DRAFT), commit('b', 'a', DRAFT, DONE)],
  compare: { files: [example.file], summary: '', base: START },
});

describe('checks on line arrays', () => {
  test('the lesson passes', () => {
    assert.equal(problems(checkExample(example, lesson())), '');
  });

  test('README must quote both items, in any quotes', () => {
    assert.match(
      problems(checkStart(example, { ...lesson(), readme: 'Сверьте с примером.' })),
      /нет в README/,
    );
    assert.equal(quotes(`пункт „${example.item}“`, example.item), true);
    assert.equal(quotes(`пункт "${example.draft} в месяц"`, example.draft), false);
    assert.equal(quotes(`пункт ${example.draft}`, example.draft), false);
    assert.equal(quotes(`пункт «${example.draft}”`, example.draft), false);
  });

  test('main must keep its sections and have no limit yet', () => {
    const renamed = START.map((line) => (line === '## Задача' ? '## Тикет' : line));
    assert.match(
      problems(checkStart(example, { ...lesson(), start: renamed })),
      /нет разделов: Задача/,
    );
    assert.match(
      problems(checkStart(example, { ...lesson(), start: DRAFT })),
      /исходная точка уже содержит/,
    );
  });

  test('two learner commits, touching only intent.md', () => {
    const { commits } = lesson();
    assert.match(problems(checkCommits(example, commits.slice(0, 1))), /найдено 1/);
    const stray = commits.map((c) => ({ ...c, files: [...c.files, 'notes.md'] }));
    assert.match(problems(checkCommits(example, stray)), /лишние файлы: notes\.md$/m);
  });

  test('the first commit adds the draft inside the section', () => {
    const outside = withItem(START, example.draft, 'В CSV попадают все строки отчета.');
    const early = [commit('a', 'base', START, DONE), commit('b', 'a', DONE, DONE)];
    assert.match(
      problems(checkCommits(example, early)),
      /первый коммит .*ожидалась "- Выгружается/,
    );
    const misplaced = [commit('a', 'base', START, outside), commit('b', 'a', DRAFT, DONE)];
    assert.match(problems(checkCommits(example, misplaced)), /пункт вне раздела/);
  });

  test('the second commit directly follows and replaces the draft', () => {
    const appended = [
      commit('a', 'base', START, DRAFT),
      commit('b', 'a', DRAFT, withItem(DRAFT, example.item)),
    ];
    assert.match(problems(checkCommits(example, appended)), /не сводится к замене одной строки/);
    const detached = [commit('a', 'base', START, DRAFT), commit('b', 'x', DRAFT, DONE)];
    assert.match(problems(checkCommits(example, detached)), /идет не сразу за первым/);
  });

  test('the final intent.md is main plus the item', () => {
    const moved = START.map((line) => line.replace('PILOT-001', 'PILOT-002'));
    assert.match(
      checkResult(example, { ...lesson(), start: moved }).problem ?? '',
      /влейте main в пример/,
    );
  });

  test('on a pull request an example behind main is a warning, a broken example still fails', () => {
    const behind = {
      ...lesson(),
      start: START.map((line) => line.replace('PILOT-001', 'PILOT-002')),
    };
    assert.match(checkResult(example, behind).problem ?? '', /влейте main в пример/);
    const warned = checkResult(example, behind, true);
    assert.equal(warned.problem, undefined);
    assert.match(warned.warning ?? '', /отстает от main/);
    const stray = {
      ...behind,
      compare: { files: [example.file, 'notes.md'], summary: '', base: START },
    };
    assert.match(checkResult(example, stray, true).problem ?? '', /влейте main в пример/);
    assert.deepEqual(checkResult(example, lesson(), true), {
      name: checkResult(example, lesson()).name,
    });
  });

  test('the compare view shows only the final item in intent.md', () => {
    const stray = {
      ...lesson(),
      compare: { files: [example.file, 'notes.md'], summary: '', base: START },
    };
    assert.match(checkCompare(example, stray).problem ?? '', /лишние файлы: notes\.md/);
    const mode = {
      ...lesson(),
      compare: {
        files: [example.file],
        summary: 'mode change 100644 => 100755 intent.md',
        base: START,
      },
    };
    assert.match(checkCompare(example, mode).problem ?? '', /Git покажет еще: mode change/);
    const moved = START.map((line) => line.replace('PILOT-001', 'PILOT-002'));
    const picked = { ...lesson(), compare: { files: [example.file], summary: '', base: moved } };
    assert.match(checkCompare(example, picked).problem ?? '', /не сводится к одной новой строке/);
  });

  test('line helpers find one inserted or one replaced line', () => {
    assert.equal(singleInsertion(['a', 'c'], ['a', 'b', 'c']), 1);
    assert.equal(singleInsertion(['a'], ['a', 'b']), 1);
    assert.equal(singleInsertion(['a', 'c'], ['a', 'b', 'd']), undefined);
    assert.equal(singleReplacement(['a', 'b', 'c'], ['a', 'x', 'c']), 1);
    assert.equal(singleReplacement(['a', 'b'], ['x', 'y']), undefined);
    assert.equal(singleReplacement(['a'], ['a']), undefined);
  });
});

test('example.json is validated when it is read', () => {
  assert.deepEqual(parseExample(raw), raw);
  assert.throws(() => parseExample(null), /ожидался объект/);
  assert.throws(() => parseExample({ ...raw, item: '' }), /поле item/);
  assert.throws(() => parseExample({ ...raw, learnerEmail: undefined }), /поле learnerEmail/);
  assert.throws(
    () => parseExample({ ...raw, requiredSections: [] }),
    /поле requiredSections должно быть/,
  );
  assert.throws(
    () => parseExample({ ...raw, requiredSections: [1] }),
    /поле requiredSections должно быть/,
  );
  assert.throws(() => readExample('{'), /^Error: example\.json: /);
  assert.deepEqual(readExample(JSON.stringify(raw)), raw);
  assert.throws(
    () => parseExample({ ...raw, targetSection: 'Нет такого' }),
    /targetSection должен быть/,
  );
  assert.throws(() => parseExample({ ...raw, draft: raw.item }), /draft и item совпадают/);
});

test('GitHub and GitLab get the same request template', () => {
  const read = (path: string): string => readFileSync(new URL(path, import.meta.url), 'utf8');
  assert.equal(
    read('../.gitlab/merge_request_templates/Default.md'),
    read('../.github/pull_request_template.md'),
  );
});

describe('checks on Git repositories', () => {
  // Fixtures ignore the caller's Git environment, settings and hooks.
  const env: NodeJS.ProcessEnv = {
    ...Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith('GIT_'))),
    GIT_CONFIG_GLOBAL: devNull,
    GIT_CONFIG_NOSYSTEM: '1',
    GIT_AUTHOR_NAME: 'Сопровождающий',
    GIT_AUTHOR_EMAIL: 'maintainer@course.test',
    GIT_COMMITTER_NAME: 'Сопровождающий',
    GIT_COMMITTER_EMAIL: 'maintainer@course.test',
  };
  const learner = { GIT_AUTHOR_NAME: 'Ученик', GIT_AUTHOR_EMAIL: 'learner@example.invalid' };
  const dirs: string[] = [];
  afterEach(() => {
    for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
  });

  function repo() {
    const dir = mkdtempSync(join(tmpdir(), 'check-example-'));
    dirs.push(dir);
    const git = (...args: string[]): string =>
      execFileSync('git', args, { cwd: dir, env, encoding: 'utf8' });
    const save = (files: Record<string, string[] | string>, message: string, author = {}): void => {
      for (const [path, text] of Object.entries(files))
        writeFileSync(join(dir, path), Array.isArray(text) ? text.join('\n') : text);
      git('add', '--all');
      execFileSync('git', ['commit', '--quiet', '--message', message], {
        cwd: dir,
        env: { ...env, ...author },
      });
    };
    git('init', '--quiet', '--initial-branch=main');
    return { dir, git, save };
  }

  /** main at the starting point, example/limit-rows with the two learner commits. */
  function course() {
    const r = repo();
    r.save({ 'README.md': README, 'intent.md': START }, 'start');
    r.git('switch', '--quiet', '--create', 'example/limit-rows');
    r.save({ 'intent.md': DRAFT }, 'Добавить предел выгрузки', learner);
    r.save({ 'intent.md': DONE }, 'Уточнить поведение сверх предела', learner);
    r.git('switch', '--quiet', 'main');
    return r;
  }

  const run = (dir: string, ref = 'example/limit-rows'): string =>
    problems(checkExample(example, readSnapshot(dir, example, ref, env)));

  test('the course layout passes, also on a detached merge commit as in pull_request', () => {
    const r = course();
    assert.equal(run(r.dir), '');
    r.git('switch', '--quiet', '--create', 'docs');
    r.save({ 'CONTRIBUTING.md': 'how to help\n' }, 'docs');
    r.git('switch', '--quiet', '--detach', 'main');
    r.git('merge', '--quiet', '--no-ff', '--message', 'pull request', 'docs');
    assert.equal(run(r.dir), '');
  });

  test('a CRLF working tree reads the same', () => {
    const r = course();
    r.git('config', 'core.autocrlf', 'true');
    rmSync(join(r.dir, 'intent.md'));
    r.git('checkout', '--', 'intent.md');
    assert.match(readFileSync(join(r.dir, 'intent.md'), 'utf8'), /\r\n/);
    assert.equal(run(r.dir), '');
  });

  test('CONTRIBUTING.md: an intent.md fix is squash-merged, then main is merged into the example', () => {
    const r = course();
    r.git('switch', '--quiet', '--create', 'fix');
    r.save(
      { 'intent.md': START.map((line) => line.replace('PILOT-001', 'PILOT-002')) },
      'fix task id',
    );
    r.save({ 'README.md': `${README}Задача PILOT-002.\n` }, 'mention the task');
    r.git('switch', '--quiet', 'main');
    r.git('merge', '--quiet', '--squash', 'fix');
    r.git('commit', '--quiet', '--message', 'fix task id (#7)');
    assert.match(run(r.dir), /влейте main в пример/);
    r.git('switch', '--quiet', 'example/limit-rows');
    r.git('merge', '--quiet', '--no-ff', '--message', 'merge main', 'main');
    r.git('switch', '--quiet', 'main');
    assert.equal(run(r.dir), '');
  });

  /** The course after a squash-merged intent.md fix on main: the example is behind, as in the pull request of CONTRIBUTING.md. */
  function behindMain() {
    const r = course();
    r.git('switch', '--quiet', '--create', 'fix');
    r.save(
      { 'intent.md': START.map((line) => line.replace('PILOT-001', 'PILOT-002')) },
      'fix task id',
    );
    r.git('switch', '--quiet', 'main');
    r.git('merge', '--quiet', '--squash', 'fix');
    r.git('commit', '--quiet', '--message', 'fix task id (#7)');
    return r;
  }
  const outcome = (dir: string, pullRequest: boolean) =>
    checkExample(example, readSnapshot(dir, example, 'example/limit-rows', env), pullRequest);

  test('a pull request with an intent.md fix warns, the same state after the merge or a broken example fails', () => {
    const r = behindMain();
    assert.match(problems(outcome(r.dir, false)), /влейте main в пример/);
    assert.equal(problems(outcome(r.dir, true)), '');
    assert.equal(outcome(r.dir, true).filter((item) => item.warning !== undefined).length, 1);
    const broken = behindMain();
    broken.git('switch', '--quiet', 'example/limit-rows');
    broken.save({ 'notes.md': 'note\n' }, 'maintainer notes');
    broken.git('switch', '--quiet', 'main');
    assert.match(problems(outcome(broken.dir, true)), /сравнение .*лишние файлы: notes\.md/);
    assert.match(problems(outcome(broken.dir, true)), /влейте main в пример/);
  });

  test('a pull request is checked on a detached merge commit, as in Actions', () => {
    const r = course();
    r.git('switch', '--quiet', '--create', 'fix');
    r.save(
      { 'intent.md': START.map((line) => line.replace('PILOT-001', 'PILOT-002')) },
      'fix task id',
    );
    r.git('switch', '--quiet', '--detach', 'main');
    r.git('merge', '--quiet', '--no-ff', '--message', 'pull request', 'fix');
    assert.equal(problems(outcome(r.dir, true)), '');
    assert.equal(outcome(r.dir, true).filter((item) => item.warning !== undefined).length, 1);
    assert.match(problems(outcome(r.dir, false)), /влейте main в пример/);
  });

  test('a run from a subdirectory with diff.relative still sees files in the root', () => {
    const r = repo();
    mkdirSync(join(r.dir, 'scripts'));
    r.save({ 'README.md': README, 'intent.md': START, 'scripts/keep': '' }, 'start');
    r.git('switch', '--quiet', '--create', 'example/limit-rows');
    r.save({ 'intent.md': DRAFT, 'notes.md': 'note\n' }, 'Добавить предел выгрузки', learner);
    r.save({ 'intent.md': DONE }, 'Уточнить поведение сверх предела', learner);
    r.git('switch', '--quiet', 'main');
    r.git('config', 'diff.relative', 'true');
    assert.match(run(join(r.dir, 'scripts')), /лишние файлы: notes\.md$/m);
  });

  test('a maintainer file or a cherry-picked fix on the example shows up in the compare view', () => {
    const r = course();
    r.git('switch', '--quiet', 'example/limit-rows');
    r.save({ 'notes.md': 'note\n' }, 'maintainer notes');
    r.git('switch', '--quiet', 'main');
    assert.match(run(r.dir), /сравнение .*лишние файлы: notes\.md/);
    const p = course();
    p.git('switch', '--quiet', '--create', 'fix');
    p.save(
      { 'intent.md': START.map((line) => line.replace('PILOT-001', 'PILOT-002')) },
      'fix task id',
    );
    p.git('switch', '--quiet', 'main');
    p.git('merge', '--quiet', '--squash', 'fix');
    p.git('commit', '--quiet', '--message', 'fix task id (#7)');
    p.git('switch', '--quiet', 'example/limit-rows');
    p.git('cherry-pick', 'fix');
    p.git('switch', '--quiet', 'main');
    assert.match(run(p.dir), /^сравнение .*не сводится к одной новой строке$/m);
  });

  test('committed CRLF line endings in the example show up as a change', () => {
    const r = course();
    r.git('switch', '--quiet', 'example/limit-rows');
    r.save({ 'intent.md': DONE.join('\r\n') }, 'CRLF');
    r.git('switch', '--quiet', 'main');
    assert.match(run(r.dir), /^сравнение .*не сводится к одной новой строке$/m);
  });

  test('the command line lists every check and sets the exit code', () => {
    const r = course();
    const clone = repo();
    rmSync(clone.dir, { recursive: true, force: true });
    execFileSync('git', ['clone', '--quiet', pathToFileURL(r.dir).href, clone.dir], { env });
    const cli = () =>
      spawnSync(process.execPath, [fileURLToPath(new URL('check-example.ts', import.meta.url))], {
        cwd: clone.dir,
        env,
        encoding: 'utf8',
      });
    const passed = cli();
    assert.equal(passed.status, 0, passed.stdout + passed.stderr);
    assert.equal(passed.stdout.split('\n').filter((line) => line.startsWith('ok ')).length, 9);
    writeFileSync(join(clone.dir, 'README.md'), 'Сверьте с примером.\n');
    const failed = cli();
    assert.equal(failed.status, 1);
    assert.match(failed.stdout, /^FAIL {2}README/m);

    const behind = repo();
    rmSync(behind.dir, { recursive: true, force: true });
    execFileSync('git', ['clone', '--quiet', pathToFileURL(behindMain().dir).href, behind.dir], {
      env,
    });
    const cliBehind = (extra: NodeJS.ProcessEnv) =>
      spawnSync(process.execPath, [fileURLToPath(new URL('check-example.ts', import.meta.url))], {
        cwd: behind.dir,
        env: { ...env, ...extra },
        encoding: 'utf8',
      });
    const warned = cliBehind({ GITHUB_EVENT_NAME: 'pull_request' });
    assert.equal(warned.status, 0, warned.stdout + warned.stderr);
    assert.match(warned.stdout, /^WARN {2}итог/m);
    assert.equal(cliBehind({ GITHUB_EVENT_NAME: 'push' }).status, 1);
  });

  test('a missing example branch or a shallow clone fails with a hint', () => {
    const r = course();
    assert.throws(
      () => readSnapshot(r.dir, example, 'origin/example/limit-rows', env),
      /git fetch origin/,
    );
    const shallow = repo();
    rmSync(shallow.dir, { recursive: true, force: true });
    execFileSync(
      'git',
      [
        'clone',
        '--quiet',
        '--depth',
        '1',
        '--no-single-branch',
        pathToFileURL(r.dir).href,
        shallow.dir,
      ],
      { env },
    );
    assert.throws(
      () => readSnapshot(shallow.dir, example, 'origin/example/limit-rows', env),
      /git fetch --unshallow/,
    );
  });
});
