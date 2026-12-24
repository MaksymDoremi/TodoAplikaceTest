// Uživatelské rozhraní. Uživatelský text se vkládá jen přes textContent.
(function () {
  'use strict';

  var TodoStore = window.TodoStore;
  var store = TodoStore.createStore(function () { return window.localStorage; });
  var tasks = [];
  var editingId = null;

  function byId(id) {
    return document.getElementById(id);
  }

  var form = byId('task-form');

  function element(tag, text, className) {
    var node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    if (className) node.className = className;
    return node;
  }

  function showError(message) {
    byId('error').textContent = message;
    byId('error').hidden = !message;
  }

  // Načte aktuální stav z úložiště a překreslí stránku.
  function refresh() {
    try {
      tasks = store.load();
    } catch (error) {
      byId('app').hidden = true;
      byId('recovery').hidden = error.code !== 'corrupted';
      byId('raw-data').value = error.raw || '';
      showError(error.message);
      return;
    }
    byId('app').hidden = false;
    byId('recovery').hidden = true;
    renderList();
    renderRelated(selectedRelated());
  }

  function statusLabel(value) {
    return TodoStore.STATUSES.find(function (status) { return status.value === value; }).label;
  }

  function titleOf(id) {
    var found = tasks.find(function (task) { return task.id === id; });
    return found ? found.title : null;
  }

  function renderList() {
    byId('empty').hidden = tasks.length > 0;
    byId('task-list').replaceChildren.apply(byId('task-list'), tasks.map(renderTask));
  }

  function renderTask(task) {
    var item = element('li');
    item.append(element('h3', task.title), element('p', 'Status: ' + statusLabel(task.status)));

    if (task.description) {
      item.append(element('p', task.description, 'description'));
    }
    if (task.artifacts.length) {
      var list = element('ul');
      task.artifacts.forEach(function (artifact) { list.append(element('li', artifact)); });
      item.append(element('strong', 'Artefakty'), list);
    }
    var related = task.relatedIds.map(titleOf).filter(Boolean);
    if (related.length) {
      item.append(element('p', 'Související: ' + related.join(', ')));
    }

    var edit = element('button', 'Upravit');
    edit.type = 'button';
    edit.addEventListener('click', function () { startEdit(task.id); });
    var remove = element('button', 'Smazat', 'danger');
    remove.type = 'button';
    remove.addEventListener('click', function () { removeTask(task); });
    var actions = element('div', undefined, 'actions');
    actions.append(edit, remove);
    item.append(actions);
    return item;
  }

  function selectedRelated() {
    return Array.from(byId('related').querySelectorAll('input'))
      .filter(function (input) { return input.checked; })
      .map(function (input) { return input.value; });
  }

  function renderRelated(selected) {
    var options = tasks
      .filter(function (task) { return task.id !== editingId; })
      .map(function (task) {
        var label = element('label');
        var checkbox = element('input');
        checkbox.type = 'checkbox';
        checkbox.value = task.id;
        checkbox.checked = selected.indexOf(task.id) !== -1;
        label.append(checkbox, ' ' + task.title);
        return label;
      });
    byId('related').replaceChildren.apply(byId('related'), options);
    byId('related-field').hidden = options.length === 0;
  }

  function setFormMode(id) {
    editingId = id;
    byId('form-title').textContent = id ? 'Upravit task' : 'Nový task';
    byId('submit').textContent = id ? 'Uložit změny' : 'Přidat task';
    byId('cancel').hidden = !id;
  }

  function resetForm() {
    form.reset();
    setFormMode(null);
    renderRelated([]);
  }

  function startEdit(id) {
    showError('');
    refresh();
    var task = tasks.find(function (candidate) { return candidate.id === id; });
    if (!task) return;
    setFormMode(id);
    byId('title').value = task.title;
    byId('status').value = task.status;
    byId('description').value = task.description;
    byId('artifacts').value = task.artifacts.join('\n');
    renderRelated(task.relatedIds);
    byId('title').focus();
  }

  // Provede změnu v úložišti. Při neúspěchu zobrazí chybu a vrátí false,
  // aby rozepsaný formulář zůstal zachovaný.
  function change(action) {
    showError('');
    try {
      action();
    } catch (error) {
      refresh();
      showError(error.message);
      return false;
    }
    return true;
  }

  function removeTask(task) {
    if (!window.confirm('Opravdu smazat task „' + task.title + '“?')) return;
    if (!change(function () { store.remove(task.id); })) return;
    if (editingId === task.id) resetForm();
    refresh();
  }

  form.addEventListener('submit', function (event) {
    event.preventDefault();
    var input = {
      title: byId('title').value,
      status: byId('status').value,
      description: byId('description').value,
      artifacts: byId('artifacts').value.split('\n'),
      relatedIds: selectedRelated()
    };
    var saved = change(function () {
      if (editingId) {
        store.update(editingId, input);
      } else {
        store.create(input);
      }
    });
    if (!saved) return;
    resetForm();
    refresh();
  });

  byId('cancel').addEventListener('click', function () {
    showError('');
    resetForm();
  });

  byId('reset').addEventListener('click', function () {
    if (!window.confirm('Poškozená data budou nenávratně smazána. Pokračovat?')) return;
    if (!change(function () { store.reset(); })) return;
    resetForm();
    refresh();
  });

  // Změna v jiném okně téže aplikace.
  window.addEventListener('storage', function (event) {
    if (event.key === TodoStore.STORAGE_KEY || event.key === null) {
      showError('');
      refresh();
    }
  });

  TodoStore.STATUSES.forEach(function (status) {
    var option = element('option', status.label);
    option.value = status.value;
    byId('status').append(option);
  });
  refresh();
})();
