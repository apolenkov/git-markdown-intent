# ai-pdlc-learning-git-markdown-intent

[![check](https://github.com/apolenkov/ai-pdlc-learning-git-markdown-intent/actions/workflows/check.yml/badge.svg)](https://github.com/apolenkov/ai-pdlc-learning-git-markdown-intent/actions/workflows/check.yml)
[![License: MIT](https://img.shields.io/github/license/apolenkov/ai-pdlc-learning-git-markdown-intent)](LICENSE)

Учебный проект к шагу "Markdown, Git, GitLab" курса "Учебный маршрут анализа":
[Страница шага в курсе](https://apolenkov.github.io/ai-pdlc-learning/guides/p2-git.html)

> **In English.** A worked example for a Russian-language course on requirements work with AI agents.
> The learner adds one rule to `intent.md` on a branch, answers a review comment in the same merge
> request and gets it merged. CI checks that `main` is still the starting point and that
> `example/limit-rows` makes exactly the change described here. The GIF shows the rule being added and
> the two versions compared in Git. The course, the GIF and the rest of this page are in Russian; the
> course lives in [ai-pdlc-learning](https://github.com/apolenkov/ai-pdlc-learning). Design notes:
> [scripts/README.md](scripts/README.md).

![Предел выгрузки в intent.md и сравнение двух версий требования в Git](https://github.com/apolenkov/ai-pdlc-learning-git-markdown-intent/releases/download/media-v1/demo.gif)

## С чего начать

- В `main` лежит исходная точка упражнения: `intent.md` с проблемой, границами и задачей. Предела выгрузки в нем еще нет.
- Получите свою копию. В GitLab: **New project**, затем **Import project** и **Repository by URL** с адресом этого репозитория.
  На GitHub: **Fork**. При Fork на GitHub снимите флажок **Copy the main branch only**, иначе ветки `example/limit-rows` в вашей копии не будет.
  В терминале: введите `git clone`, пробел и вставьте скопированный HTTPS-адрес вашей копии.
- Дальше идите по шагам урока: ветка `limit-rows`, правка, Merge Request, замечание, исправление, слияние.
- Ответьте на замечание в том же запросе, получите Approve по исправленной версии, затем нажмите **Merge**. Второй запрос не создавайте.

## С чем сверить результат

В ветке `example/limit-rows` лежит разобранный пример: два коммита ученика, как в уроке.

1. Коммит "Добавить предел выгрузки" добавляет в раздел "Границы" черновой пункт "Выгружается не больше 10 000 строк".
2. Ревьюер спрашивает, что увидит пользователь, если строк больше. Коммит "Уточнить поведение сверх предела"
   заменяет черновой пункт итоговым.

- В интерфейсе: **Compare** [`main...example/limit-rows`](https://github.com/apolenkov/ai-pdlc-learning-git-markdown-intent/compare/main...example/limit-rows).
- В терминале: `git fetch origin`, затем `git diff origin/main...origin/example/limit-rows -- intent.md`.

В списке коммитов сравнения бывают merge-коммиты сопровождающего. В изменениях файлов их не видно.

Ожидаемый итог: в разделе "Границы" появился пункт "Если строк больше 10 000, система предлагает сузить фильтр".

## Шаблон запроса

GitHub и GitLab подставляют шаблон в описание запроса сами:
[`.github/pull_request_template.md`](.github/pull_request_template.md) и
[`.gitlab/merge_request_templates/Default.md`](.gitlab/merge_request_templates/Default.md).

## Как проверяется пример

Проверка нужна сопровождающим курса: README, `main` и ветка примера не должны разойтись.
[CI](.github/workflows/check.yml) запускает ее на каждом PR в `main`, после слияния, при push в пример и раз в сутки:

- в `main` есть разделы "Проблема", "Границы", "Задача", а предела выгрузки нет;
- первый коммит ученика добавляет черновой пункт в "Границы", второй заменяет его итоговым, других файлов они не меняют;
- `intent.md` в примере совпадает с `intent.md` из `main`, к которому добавлен итоговый пункт (пока пример отстает от `main`, в PR это предупреждение, а на `main` ошибка: пример догоняет `main` после слияния правки `intent.md`);
- сравнение `main...example/limit-rows` показывает только этот пункт;
- ссылки и якоря в Markdown открываются. Внешние адреса раз в сутки проверяет отдельный workflow [links.yml](.github/workflows/links.yml): сбой чужого сайта не красит значок и не останавливает PR.

Пункты, раздел и ветка записаны в [`scripts/example.json`](scripts/example.json), код лежит в
[`scripts/check-example.ts`](scripts/check-example.ts), устройство проверки описано в
[scripts/README.md](scripts/README.md). Локально нужны Git и Node.js 26:

```sh
cd scripts
npm ci
npm run typecheck && npm run lint && npm test && npm run check
```

В форке CI не запускается. После урока предел есть и в `main` ученика, поэтому `npm run check` там
закономерно покажет ошибку.

## Как сделан проект

Это учебный пример к шагу ["Markdown, Git, GitLab"](https://apolenkov.github.io/ai-pdlc-learning/ru/guides/p2-git.html) курса. Репозиторий на GitHub создан 2026-11-23. На коммите `c2f54ab` (2026-12-06) все коммиты после PR #1 (2026-11-25) пришли в `main` через pull request. Слито 5 PR, каждый слил аккаунт `apolenkov`. Пять коммитов до PR #1, датированные с 2026-10-10 по 2026-11-23, вошли в `main` без pull request.

Часть коммитов подготовили вместе с агентом Claude: на том же коммите четыре из 10 коммитов в `main` несут трейлер `Co-Authored-By: Claude` (`b0735e6`, `d455d7d`, `0c8dc28` и слитый PR #5). По истории git нельзя сказать, как написаны остальные шесть. [REVIEW.md](REVIEW.md) (PR #3, 2026-12-04) требует, чтобы ревью делал не автор изменения: замечания пишет ревьюер, исправляет автор.

С PR #5 [CI](.github/workflows/check.yml) следит, чтобы README, `main` и ветка `example/limit-rows` не разошлись. Проверка устроена так (подробнее в [решениях по устройству проверки](scripts/README.md#design-decisions)):

- ожидаемые пункты лежат в `scripts/example.json` как данные, README обязан цитировать их целиком, поэтому правка слов вокруг цитат CI не ломает;
- коммиты ученика проверка находит по адресу `example.invalid`, а не по месту в истории, поэтому способ слияния PR в `main` ей не мешает;
- весь ввод-вывод собран в одной функции `readSnapshot`, остальные проверки это чистые функции над снимком, и у них есть тесты.

[CONTRIBUTING.md](CONTRIBUTING.md) просит не переписывать историю ветки `example/limit-rows`: ее получают копии учеников. Границы проверки описаны в [разделе Limits](scripts/README.md#limits). Push в пример запускает проверку, только когда в ветке уже есть workflow. Значок в README показывает состояние `main`. Расписание GitHub отключает после 60 дней без активности. В форках CI не запускается.

Как ведутся открытые репозитории вместе с кодирующими агентами, рассказано на странице [Как я веду open source](https://apolenkov.github.io/open-source/).
