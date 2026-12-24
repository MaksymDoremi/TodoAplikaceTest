'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createStore, STORAGE_KEY } = require('../js/store.js');

// Jednorázová náhrada localStorage v paměti.
function memoryStorage(initial) {
  const data = new Map(initial === undefined ? [] : [[STORAGE_KEY, initial]]);
  return {
    getItem: (key) => (data.has(key) ? data.get(key) : null),
    setItem: (key, value) => { data.set(key, String(value)); }
  };
}

// Nový store nad stejným úložištěm odpovídá obnovení stránky.
const open = (storage) => createStore(() => storage);

const input = {
  title: '  Nakoupit ',
  status: 'in-progress',
  description: 'Mléko\na chléb',
  artifacts: ['seznam.txt', '  ', ' https://example.com '],
  relatedIds: []
};

test('prázdné úložiště vrátí prázdný seznam a nic nezapíše', () => {
  const storage = memoryStorage();
  assert.deepEqual(open(storage).load(), []);
  assert.equal(storage.getItem(STORAGE_KEY), null);
});

test('vytvořený task se všemi poli přežije obnovení', () => {
  const storage = memoryStorage();
  const first = open(storage).create({ title: 'První' });
  const created = open(storage).create({ ...input, relatedIds: [first.id, first.id, 'neexistuje'] });

  assert.deepEqual(open(storage).load()[1], {
    id: created.id,
    title: 'Nakoupit',
    status: 'in-progress',
    description: 'Mléko\na chléb',
    artifacts: ['seznam.txt', 'https://example.com'],
    relatedIds: [first.id]
  });
  assert.notEqual(created.id, first.id);
});

test('úprava přežije obnovení a task nemůže odkazovat sám na sebe', () => {
  const storage = memoryStorage();
  const task = open(storage).create(input);
  open(storage).update(task.id, { title: 'Hotovo', status: 'done', relatedIds: [task.id] });

  assert.deepEqual(open(storage).load(), [
    { id: task.id, title: 'Hotovo', status: 'done', description: '', artifacts: [], relatedIds: [] }
  ]);
});

test('smazání přežije obnovení a odstraní vazby na smazaný task', () => {
  const storage = memoryStorage();
  const first = open(storage).create({ title: 'A' });
  const second = open(storage).create({ title: 'B', relatedIds: [first.id] });
  open(storage).remove(first.id);

  const tasks = open(storage).load();
  assert.deepEqual(tasks.map((task) => task.id), [second.id]);
  assert.deepEqual(tasks[0].relatedIds, []);
});

test('neplatný vstup ani neexistující task úložiště nezmění', () => {
  const storage = memoryStorage();
  const store = open(storage);
  const task = store.create({ title: 'A' });
  const before = storage.getItem(STORAGE_KEY);

  assert.throws(() => store.create({ title: '   ' }), { code: 'invalid' });
  assert.throws(() => store.update(task.id, { title: 'A', status: 'x' }), { code: 'invalid' });
  assert.throws(() => store.update('chybí', { title: 'A' }), { code: 'not-found' });
  assert.throws(() => store.remove('chybí'), { code: 'not-found' });
  assert.equal(storage.getItem(STORAGE_KEY), before);
});

const valid = { id: '1', title: 'A', status: 'todo', description: '', artifacts: [], relatedIds: [] };
const wrap = (tasks) => JSON.stringify({ version: 1, tasks });
const damaged = {
  'prázdný řetězec': '',
  'useknutý JSON': '{"version":1,"tasks":[',
  'null': 'null',
  'pole bez obálky': '[]',
  'neznámá verze': JSON.stringify({ version: 2, tasks: [] }),
  'tasks není pole': JSON.stringify({ version: 1, tasks: {} }),
  'task je null': wrap([null]),
  'chybějící pole': wrap([{ id: '1', title: 'A' }]),
  'neznámý status': wrap([{ ...valid, status: 'x' }]),
  'artefakt není text': wrap([{ ...valid, artifacts: [1] }]),
  'duplicitní id': wrap([valid, valid])
};

for (const [name, raw] of Object.entries(damaged)) {
  test(`poškozená data (${name}) se ohlásí a žádná změna je nepřepíše`, () => {
    const storage = memoryStorage(raw);
    const store = open(storage);
    const corrupted = { name: 'StoreError', code: 'corrupted', raw };

    assert.throws(() => store.load(), corrupted);
    assert.throws(() => store.create({ title: 'Nový' }), corrupted);
    assert.throws(() => store.update('1', { title: 'Nový' }), corrupted);
    assert.throws(() => store.remove('1'), corrupted);
    assert.equal(storage.getItem(STORAGE_KEY), raw);
  });
}

test('reset nahradí poškozená data prázdným seznamem', () => {
  const storage = memoryStorage('rozbité');
  open(storage).reset();
  assert.deepEqual(open(storage).load(), []);
});

test('nedostupné úložiště a selhání zápisu se ohlásí srozumitelně', () => {
  const blocked = createStore(() => { throw new Error('SecurityError'); });
  assert.throws(() => blocked.load(), { code: 'unavailable' });

  const full = memoryStorage();
  full.setItem = () => { throw new Error('QuotaExceededError'); };
  assert.throws(() => open(full).create({ title: 'A' }), { code: 'write' });
});
