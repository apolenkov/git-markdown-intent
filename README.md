# git-markdown-intent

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

## Шаблон запроса

Для GitLab скопируйте этот текст в описание MR из `.github/pull_request_template.md`.

## Как сделан проект

Курс "Анализ с ИИ-агентами" учит работать с требованиями вместе с ИИ-агентами. Этот репозиторий
сделан так же.

- Упражнение относится к уроку ["Markdown, Git, GitLab"](https://apolenkov.github.io/ai-pdlc-learning/guides/p2-git.html).
  Изменения в `main` автор курса вносит своими PR и сам их сливает:
  [#1](https://github.com/apolenkov/git-markdown-intent/pull/1),
  [#2](https://github.com/apolenkov/git-markdown-intent/pull/2),
  [#3](https://github.com/apolenkov/git-markdown-intent/pull/3),
  [#4](https://github.com/apolenkov/git-markdown-intent/pull/4).
- Коммиты ученика в ветке `example/limit-rows` подписаны вымышленными именами с адресами
  `example.invalid`. История примера повторяет путь ученика по уроку.
- Часть текстов писал ИИ-агент Claude по задаче автора. Такие коммиты помечены строкой
  `Co-Authored-By`. Ревью делает не автор изменения, правила описаны в [REVIEW.md](REVIEW.md).
