# git-markdown-intent

[![check](https://github.com/apolenkov/git-markdown-intent/actions/workflows/check.yml/badge.svg)](https://github.com/apolenkov/git-markdown-intent/actions/workflows/check.yml)
[![License: MIT](https://img.shields.io/github/license/apolenkov/git-markdown-intent)](LICENSE)

Учебный проект к шагу "Markdown, Git, GitLab" курса "Анализ с ИИ-агентами":
[Страница шага в курсе](https://apolenkov.github.io/ai-pdlc-learning/guides/p2-git.html)

> **In English.** A worked example for a Russian-language course on requirements work with AI agents.
> The learner adds one rule to `intent.md` on a branch, answers a review comment in the same merge
> request and gets it merged. CI checks that `main` is still the starting point and that
> `example/limit-rows` makes exactly the change described here. The GIF shows the rule being added and
> the two versions compared in Git. The course, the GIF and the rest of this page are in Russian; the
> course lives in [ai-pdlc-learning](https://github.com/apolenkov/ai-pdlc-learning). Design notes:
> [scripts/README.md](scripts/README.md).

![Предел выгрузки в intent.md и сравнение двух версий требования в Git](docs/media/demo.gif)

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

- В интерфейсе: **Compare** [`main...example/limit-rows`](https://github.com/apolenkov/git-markdown-intent/compare/main...example/limit-rows).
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
