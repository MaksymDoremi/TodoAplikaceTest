// Datový model tasků a jejich ukládání. Klasický skript (ne ES modul),
// aby aplikace fungovala i po otevření přes file://.
(function (root) {
  'use strict';

  var STORAGE_KEY = 'todo-app.tasks';
  var VERSION = 1;
  var STATUSES = [
    { value: 'todo', label: 'K udělání' },
    { value: 'in-progress', label: 'Rozpracováno' },
    { value: 'done', label: 'Hotovo' }
  ];

  function StoreError(code, message, raw) {
    this.name = 'StoreError';
    this.code = code; // 'corrupted' | 'unavailable' | 'write' | 'invalid' | 'not-found'
    this.message = message;
    this.raw = raw;
  }
  StoreError.prototype = Object.create(Error.prototype);

  function isStringList(value) {
    return Array.isArray(value) && value.every(function (item) {
      return typeof item === 'string';
    });
  }

  function isStatus(value) {
    return STATUSES.some(function (status) { return status.value === value; });
  }

  function isTask(task) {
    return task !== null && typeof task === 'object' &&
      typeof task.id === 'string' && task.id !== '' &&
      typeof task.title === 'string' && task.title.trim() !== '' &&
      isStatus(task.status) &&
      typeof task.description === 'string' &&
      isStringList(task.artifacts) &&
      isStringList(task.relatedIds);
  }

  function parse(raw) {
    var data;
    var corrupted = new StoreError('corrupted',
      'Uložené tasky jsou poškozené nebo v neznámém formátu, proto je nelze zobrazit.', raw);
    try {
      data = JSON.parse(raw);
    } catch (error) {
      throw corrupted;
    }
    if (!data || data.version !== VERSION || !Array.isArray(data.tasks) || !data.tasks.every(isTask)) {
      throw corrupted;
    }
    var ids = new Set(data.tasks.map(function (task) { return task.id; }));
    if (ids.size !== data.tasks.length) {
      throw corrupted;
    }
    return data.tasks;
  }

  function createId() {
    if (root.crypto && typeof root.crypto.randomUUID === 'function') {
      return root.crypto.randomUUID();
    }
    return Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
  }

  function unique(list) {
    return Array.from(new Set(list));
  }

  // Ze vstupu od uživatele vytvoří platný task. Vazby smí vést jen na
  // existující jiné tasky.
  function buildTask(id, input, tasks) {
    var title = String(input.title || '').trim();
    if (!title) {
      throw new StoreError('invalid', 'Název tasku nesmí být prázdný.');
    }
    var status = input.status || STATUSES[0].value;
    if (!isStatus(status)) {
      throw new StoreError('invalid', 'Neznámý status tasku.');
    }
    var existing = new Set(tasks.map(function (task) { return task.id; }));
    return {
      id: id,
      title: title,
      status: status,
      description: String(input.description || ''),
      artifacts: (input.artifacts || [])
        .map(function (item) { return String(item).trim(); })
        .filter(Boolean),
      relatedIds: unique(input.relatedIds || []).filter(function (relatedId) {
        return relatedId !== id && existing.has(relatedId);
      })
    };
  }

  // getStorage vrací objekt s rozhraním localStorage. Je to funkce, protože
  // už samotný přístup k window.localStorage může v prohlížeči vyhodit chybu.
  function createStore(getStorage) {
    function unavailable() {
      return new StoreError('unavailable',
        'Úložiště prohlížeče není dostupné, tasky nelze načíst ani uložit.');
    }

    function load() {
      var raw;
      try {
        raw = getStorage().getItem(STORAGE_KEY);
      } catch (error) {
        throw unavailable();
      }
      return raw === null ? [] : parse(raw);
    }

    function write(tasks) {
      try {
        getStorage().setItem(STORAGE_KEY, JSON.stringify({ version: VERSION, tasks: tasks }));
      } catch (error) {
        throw new StoreError('write',
          'Změnu se nepodařilo uložit. Úložiště prohlížeče je možná plné nebo zakázané.');
      }
    }

    function indexOf(tasks, id) {
      var index = tasks.findIndex(function (task) { return task.id === id; });
      if (index === -1) {
        throw new StoreError('not-found', 'Task už neexistuje, mohl být smazán v jiném okně.');
      }
      return index;
    }

    // Každá změna nejdřív znovu načte úložiště: nepřepíše tak poškozená data
    // ani změny provedené mezitím v jiném okně.
    return {
      load: load,

      create: function (input) {
        var tasks = load();
        var task = buildTask(createId(), input, tasks);
        write(tasks.concat(task));
        return task;
      },

      update: function (id, input) {
        var tasks = load();
        var index = indexOf(tasks, id);
        var task = Object.assign({}, tasks[index], buildTask(id, input, tasks));
        tasks[index] = task;
        write(tasks);
        return task;
      },

      remove: function (id) {
        var tasks = load();
        tasks.splice(indexOf(tasks, id), 1);
        tasks.forEach(function (task) {
          task.relatedIds = task.relatedIds.filter(function (relatedId) {
            return relatedId !== id;
          });
        });
        write(tasks);
      },

      // Jediná cesta, jak zahodit poškozená data; volá se jen po potvrzení uživatelem.
      reset: function () {
        write([]);
      }
    };
  }

  var api = {
    STORAGE_KEY: STORAGE_KEY,
    STATUSES: STATUSES,
    StoreError: StoreError,
    createStore: createStore
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.TodoStore = api;
  }
})(typeof window !== 'undefined' ? window : globalThis);
