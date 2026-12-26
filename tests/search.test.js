const { Paradigm } = require('../paradigm.js');
const { VerbSearch } = require('../search.js');
const verbs = require('../verbs.json');

const index = VerbSearch.buildFormIndex(verbs, Paradigm.conjugate);
const search = q => VerbSearch.search(index, q);
const ids = list => list.map(m => (m.verb || m).id);
const matchesFor = (q, id) => (search(q).exact.find(m => m.verb.id === id) || {}).matches;

describe('search by conjugated form', () => {
  test('finds a verb by a form that looks nothing like its lemma', () => {
    expect(ids(search('sōhte').exact)).toEqual(['secan']);
    expect(ids(search('wæs').exact).sort()).toEqual(['beon', 'wesan']);
  });

  test('every form of every verb finds that verb', () => {
    const missed = [];
    for (const { verb, forms } of index) {
      for (const { form, keys } of forms) {
        for (const q of [form, ...keys]) {
          const r = search(q);
          if (![...ids(r.exact), ...ids(r.verbs)].includes(verb.id)) missed.push(`${q} → ${verb.id}`);
        }
      }
    }
    expect(missed).toEqual([]);
  });

  test('diacritics and special letters are optional', () => {
    expect(ids(search('sohte').exact)).toEqual(['secan']);
    expect(ids(search('waes').exact)).toContain('wesan');
    expect(ids(search('thohte').exact)).toEqual(ids(search('þōhte').exact));
  });

  test('says which form matched', () => {
    expect(matchesFor('sōhte', 'secan'))
      .toEqual([{ form: 'sōhte', label: 'past 1st/3rd sg. · past subj. sg.' }]);
  });

  test('shows every form that differs only in diacritics, the typed one first', () => {
    expect(matchesFor('drife', 'drifan').map(m => m.form)).toEqual(['drife', 'drīfe']);
    expect(matchesFor('drīfe', 'drifan').map(m => m.form)).toEqual(['drīfe', 'drife']);
  });

  test('a past participle matches with or without its ġe-', () => {
    expect(ids(search('ġecoren').exact)).toContain('ceosan');
    expect(ids(search('coren').exact)).toContain('ceosan');
  });

  test('alternative spellings are searchable separately', () => {
    for (const q of ['cōm', 'cwōm']) expect(ids(search(q).exact)).toContain('cuman');
    for (const q of ['meahte', 'mihte']) expect(ids(search(q).exact)).toContain('magan');
    for (const q of ['sind', 'sindon']) expect(ids(search(q).exact)).toContain('wesan');
  });

  test('part of a form is enough from three letters', () => {
    expect(ids(search('soh').partial)).toContain('secan');
    expect(search('so').partial).toEqual([]);
  });
});

describe('search by lemma and meaning still works', () => {
  test('an empty search lists every verb', () => {
    expect(search('  ').verbs).toHaveLength(verbs.length);
  });

  test('finds everything the lemma or meaning contains, each verb once', () => {
    for (const q of ['sittan', 'carry', 'hold', 'is', 'come', 'ges']) {
      const f = VerbSearch.fold(q);
      const r = search(q);
      const found = [...ids(r.exact), ...ids(r.verbs), ...ids(r.partial)];
      const expected = verbs.filter(v =>
        VerbSearch.fold(v.lemma).includes(f) || VerbSearch.fold(v.gloss).includes(f));
      expect(found).toEqual(expect.arrayContaining(expected.map(v => v.id)));
      expect(new Set(found).size).toBe(found.length);
    }
  });

  test('nonsense finds nothing', () => {
    expect(search('xyzzy')).toEqual({ exact: [], verbs: [], partial: [] });
  });
});
