'use strict';

// Kouřový test UI s minimální náhradou DOM. Nenahrazuje zkoušku v prohlížeči.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const read = (file) => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');

class Node {
  constructor(tag) {
    Object.assign(this, { tag, children: [], listeners: {}, value: '', hidden: false, checked: false, text: '' });
  }
  set textContent(value) { this.text = String(value); this.children = []; }
  get textContent() {
    return this.text + this.children.map((c) => (typeof c === 'string' ? c : c.textContent)).join('');
  }
  append(...nodes) { this.children.push(...nodes); }
  replaceChildren(...nodes) { this.children = nodes; }
  addEventListener(type, listener) { this.listeners[type] = listener; }
  emit(type) { this.listeners[type]({ preventDefault() {} }); }
  focus() {}
  find(match) {
    return this.children.filter((c) => typeof c !== 'string')
      .flatMap((c) => [...(match(c) ? [c] : []), ...c.find(match)]);
  }
  querySelectorAll(tag) { return this.find((c) => c.tag === tag); }
}

// Spustí skripty v pořadí z index.html, jako po otevření stránky.
function openPage(data) {
  const html = read('index.html');
  const nodes = {};
  for (const [, tag, id] of html.matchAll(/<(\w+)[^>]*?\sid="([^"]+)"/g)) nodes[id] = new Node(tag);
  nodes['task-form'].reset = () => {
    for (const id of ['title', 'description', 'artifacts']) nodes[id].value = '';
    nodes.status.value = 'todo';
  };
  nodes.status.value = 'todo';

  const window = {
    localStorage: {
      getItem: (key) => (data.has(key) ? data.get(key) : null),
      setItem: (key, value) => { data.set(key, value); }
    },
    confirm: () => true,
    addEventListener() {}
  };
  const context = vm.createContext({
    window,
    document: { getElementById: (id) => nodes[id], createElement: (tag) => new Node(tag) }
  });
  for (const [, src] of html.matchAll(/<script src="([^"]+)"/g)) vm.runInContext(read(src), context);
  return nodes;
}

const items = (page) => page['task-list'].children;
const button = (node, label) => node.find((c) => c.tag === 'button' && c.textContent === label)[0];

test('vytvoření, úprava a smazání přes formulář se zachovají po obnovení', () => {
  const data = new Map();
  let page = openPage(data);
  assert.equal(page.empty.hidden, false);
  assert.equal(page.error.textContent, '');

  page.title.value = 'První';
  page.description.value = '<b>popis</b>';
  page.artifacts.value = 'a.txt\nb.txt';
  page['task-form'].emit('submit');
  assert.equal(page.title.value, '');

  page = openPage(data);
  assert.equal(items(page).length, 1);
  assert.match(items(page)[0].textContent, /První.*K udělání.*<b>popis<\/b>.*a\.txtb\.txt/);

  button(items(page)[0], 'Upravit').emit('click');
  assert.equal(page.artifacts.value, 'a.txt\nb.txt');
  page.title.value = 'Upravený';
  page.status.value = 'done';
  page['task-form'].emit('submit');

  page = openPage(data);
  assert.match(items(page)[0].textContent, /Upravený.*Hotovo/);

  button(items(page)[0], 'Smazat').emit('click');
  page = openPage(data);
  assert.equal(items(page).length, 0);
  assert.equal(page.empty.hidden, false);
});

test('poškozené úložiště zobrazí chybu a data ponechá beze změny', () => {
  const data = new Map([['todo-app.tasks', '{rozbité']]);
  const page = openPage(data);

  assert.equal(page.app.hidden, true);
  assert.equal(page.recovery.hidden, false);
  assert.match(page.error.textContent, /poškozené/);
  assert.equal(page['raw-data'].value, '{rozbité');
  assert.equal(data.get('todo-app.tasks'), '{rozbité');
});
