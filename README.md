# git-markdown-intent

[![check](https://github.com/apolenkov/git-markdown-intent/actions/workflows/check.yml/badge.svg)](https://github.com/apolenkov/git-markdown-intent/actions/workflows/check.yml)
[![License: MIT](https://img.shields.io/github/license/apolenkov/git-markdown-intent)](LICENSE)

Учебный проект к шагу «Markdown, Git, GitLab» курса «Анализ с ИИ-агентами»:
https://apolenkov.github.io/ai-pdlc-learning/guides/p2-git.html

> **In English.** A worked example for a Russian-language course on requirements work with AI agents.
> The learner adds one rule to `intent.md` on a branch, answers a review comment in the same merge
> request and gets it merged. CI keeps the example honest: a typed and tested TypeScript check confirms
> that `main` is the starting point and that `example/limit-rows` makes exactly the change this README
> describes.

![Предел выгрузки в intent.md и сравнение двух версий требования в Git](docs/media/demo.gif)

## С чего начать

- `main` — исходная точка упражнения: `intent.md` с проблемой, границами и задачей. Предела выгрузки в нём ещё нет.
- Получите свою копию. В GitLab: **New project → Import project → Repository by URL** с адресом этого репозитория.
  На GitHub: **Fork**. При Fork на GitHub снимите флажок **Copy the main branch only**, иначе ветки `example/limit-rows` в вашей копии не будет.
  В терминале: введите `git clone`, пробел и вставьте скопированный HTTPS-адрес вашей копии.
- Дальше идите по шагам урока: ветка `limit-rows`, правка, Merge Request, замечание, исправление, слияние.
- Ответьте на замечание в том же запросе, получите Approve по исправленной версии, затем нажмите **Merge**. Второй запрос не создавайте.

## С чем сверить результат

Ветка `example/limit-rows` — разобранный пример: два коммита ученика, как в уроке.

1. «Добавить предел выгрузки». Черновой пункт «Выгружается не больше 10 000 строк» в разделе «Границы».
2. Ревьюер спрашивает, что увидит пользователь, если строк больше. Коммит «Уточнить поведение сверх предела»
   заменяет черновой пункт на итоговый.

- В интерфейсе: **Compare** [`main...example/limit-rows`](https://github.com/apolenkov/git-markdown-intent/compare/main...example/limit-rows).
- В терминале: `git fetch origin`, затем `git diff origin/main...origin/example/limit-rows -- intent.md`.

Ожидаемый итог: в разделе «Границы» появился пункт «Если строк больше 10 000, система предлагает сузить фильтр».

## Шаблон запроса

GitHub подставляет шаблон в описание PR сам. Для GitLab скопируйте в описание MR текст из
[`.github/pull_request_template.md`](.github/pull_request_template.md).

## Как проверяется пример

Проверка нужна сопровождающим курса: README, `main` и ветка примера не должны разойтись.
[CI](.github/workflows/check.yml) запускает её на каждом PR в `main`, после слияния и раз в сутки:

- `main` остаётся исходной точкой: в `intent.md` есть разделы «Проблема», «Границы», «Задача», а предела выгрузки нет;
- ветка примера начата от текущего `intent.md` и меняет только его;
- первый коммит ученика добавляет черновой пункт в «Границы», второй заменяет его на пункт из ожидаемого итога;
- ссылки и якоря в Markdown открываются. Внешние адреса проверяются по расписанию, чтобы сбой чужого сайта
  не останавливал PR.

Код проверки — [`scripts/check-example.ts`](scripts/check-example.ts), рядом тесты на синтетических
Git-репозиториях. Локально нужны Git и Node.js 26:

```sh
cd scripts
npm ci
npm run typecheck && npm test && npm run check
```

В форке CI не запускается. После урока предел есть и в `main` ученика, поэтому `npm run check` там
закономерно покажет ошибку.
