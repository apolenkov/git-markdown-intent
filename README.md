# git-markdown-intent

[![check](https://github.com/apolenkov/git-markdown-intent/actions/workflows/check.yml/badge.svg)](https://github.com/apolenkov/git-markdown-intent/actions/workflows/check.yml)
[![License: MIT](https://img.shields.io/github/license/apolenkov/git-markdown-intent)](LICENSE)

Учебный проект к шагу «Markdown, Git, GitLab» курса «Анализ с ИИ-агентами»:
https://apolenkov.github.io/ai-pdlc-learning/guides/p2-git.html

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

- В интерфейсе: **Compare** `main...example/limit-rows`.
- В терминале: `git fetch origin`, затем `git diff origin/main...origin/example/limit-rows -- intent.md`.

Ожидаемый итог: в разделе «Границы» появился пункт «Если строк больше 10 000, система предлагает сузить фильтр».

## Как проверяется пример

[CI](.github/workflows/check.yml) сверяет README, `main` и ветку примера на каждом PR, на `main` и раз в неделю:

- `main` остаётся исходной точкой: в `intent.md` есть разделы «Проблема», «Границы», «Задача», а предела выгрузки нет;
- ветка примера начата от текущего `intent.md` и содержит два коммита ученика;
- пример добавляет в `intent.md` одну строку: пункт из ожидаемого итога в разделе «Границы». Остальной текст не меняется;
- ссылки в Markdown открываются, якоря тоже.

Локально нужны Git и Node.js 26:

```sh
git fetch origin
node --test scripts/check-example.test.ts  # тесты самой проверки на синтетических репозиториях
node scripts/check-example.ts              # сверка этого репозитория
```

В вашей копии проверка не запускается: после урока предел уже есть в вашем `main`.

## Шаблон запроса

GitHub подставляет шаблон в описание PR сам. Для GitLab скопируйте в описание MR текст из
[`.github/pull_request_template.md`](.github/pull_request_template.md).
