# TodoAplikaceTest

Jednoduchá To-Do aplikace v čistém HTML, CSS a JavaScriptu.

## Spuštění

Otevřete `index.html` přímo v prohlížeči. Není potřeba instalace, server ani build.

## Data

Tasky se ukládají do `localStorage` prohlížeče pod klíčem `todo-app.tasks` jako
`{ "version": 1, "tasks": [...] }`. Task má pole `id`, `title`, `status`
(`todo`, `in-progress`, `done`), `description`, `artifacts` (seznam textů)
a `relatedIds` (id souvisejících tasků).

Poškozená data aplikace sama nepřepíše. Zobrazí je k záloze a smaže je jen po potvrzení.

Data jsou vázaná na konkrétní prohlížeč a jeho profil. Smazáním dat prohlížeče o ně přijdete.

## Testy

Testy nemají závislosti a vyžadují Node.js 18 nebo novější:

```
node --test
```
