// ── VerbSearch ───────────────────────────────────────────────────────────────
// Finds verbs by any conjugated form ("sōhte" → sēċan), not just the lemma.

const VerbSearch = (function () {

  const MIN_PARTIAL = 3;   // shorter queries only match whole forms

  const SLOTS = [
    ['presentInd', 'sg1', 'present', '1st'],
    ['presentInd', 'sg2', 'present', '2nd'],
    ['presentInd', 'sg3', 'present', '3rd'],
    ['presentInd', 'pl', 'present', 'plural'],
    ['altPresentInd', 'sg1', 'present', '1st'],
    ['altPresentInd', 'sg2', 'present', '2nd'],
    ['altPresentInd', 'sg3', 'present', '3rd'],
    ['altPresentInd', 'pl', 'present', 'plural'],
    ['pastInd', 'sg1', 'past', '1st'],
    ['pastInd', 'sg2', 'past', '2nd'],
    ['pastInd', 'sg3', 'past', '3rd'],
    ['pastInd', 'pl', 'past', 'plural'],
    ['presentSubj', 'sg', 'present subj.', 'sg.'],
    ['presentSubj', 'pl', 'present subj.', 'plural'],
    ['altPresentSubj', 'sg', 'present subj.', 'sg.'],
    ['altPresentSubj', 'pl', 'present subj.', 'plural'],
    ['pastSubj', 'sg', 'past subj.', 'sg.'],
    ['pastSubj', 'pl', 'past subj.', 'plural'],
    ['imperative', 'sg', 'imperative', 'sg.'],
    ['imperative', 'pl', 'imperative', 'plural'],
    ['nonFinite', 'inflectedInfinitive', 'inflected infinitive', ''],
    ['nonFinite', 'presentParticiple', 'present participle', ''],
    ['nonFinite', 'pastParticiple', 'past participle', ''],
  ];

  // Lets readers type without diacritics: "sohte" finds sōhte, "thencan" þenċan.
  function fold(str) {
    return (str || '')
      .toLowerCase()
      .normalize('NFD')                 // ā→a+◌̄, ġ→g+◌̇, ǣ→æ+◌̄, ȳ→y+◌̄, etc.
      .replace(/[\u0300-\u036f]/g, '')  // strip combining marks (macrons, dots)
      .replace(/æ/g, 'ae')              // ash → ae (also catches decomposed ǣ)
      .replace(/þ/g, 'th')              // thorn → th
      .replace(/ð/g, 'th');             // eth  → th
  }

  // "meahte/mihte" → both; "c(w)ōm" → cōm, cwōm; "tō sēċenne" → sēċenne
  function spellings(form) {
    if (!form || form === '—') return [];
    return form.split('/').flatMap(part => {
      const s = part.trim().replace(/^tō /, '');
      return /\(.+\)/.test(s)
        ? [s.replace(/\(.+?\)/g, ''), s.replace(/[()]/g, '')]
        : [s];
    });
  }

  function buildFormIndex(verbs, conjugate) {
    return verbs.map(verb => {
      const conj = conjugate(verb);
      const lemma = fold(verb.lemma);
      const forms = new Map();   // form → { keys, slots }
      for (const [block, key, tense, person] of SLOTS) {
        for (const form of spellings(conj[block] && conj[block][key])) {
          if (!forms.has(form)) forms.set(form, { form, keys: new Set([fold(form)]), slots: [] });
          const entry = forms.get(form);
          entry.slots.push([tense, person]);
          // The participle's ġe- is optional in real texts, unless it belongs to the verb.
          if (key === 'pastParticiple' && !lemma.startsWith('ge')) {
            entry.keys.add(fold(form).replace(/^ge/, ''));
          }
        }
      }
      return { verb, lemma, gloss: fold(verb.gloss), forms: [...forms.values()] };
    });
  }

  // [['past','1st'], ['past','3rd'], ['past subj.','sg.']] → "past 1st/3rd sg. · past subj. sg."
  function describe(slots) {
    const byTense = new Map();
    for (const [tense, person] of slots) {
      if (!byTense.has(tense)) byTense.set(tense, new Set());
      byTense.get(tense).add(person);
    }
    return [...byTense].map(([tense, set]) => {
      const persons = [...set];
      const ordinals = persons.filter(p => /\d/.test(p));
      const rest = persons.filter(p => p && !/\d/.test(p));
      const parts = (ordinals.length ? [ordinals.join('/') + ' sg.'] : []).concat(rest);
      return [tense, parts.join(' & ')].filter(Boolean).join(' ');
    }).join(' · ');
  }

  // Returns { exact, verbs, partial }. A verb appears in only one list:
  //   exact   — [{ verb, matches }] the query is one of its forms
  //   verbs   — [verb] matched by lemma or gloss
  //   partial — [{ verb, matches }] one of its forms starts with the query
  // matches is [{ form, label }]. It can hold several exact forms that differ only
  // in diacritics (drīfe "present", drife "past"), the one typed exactly first.
  function search(index, query) {
    const q = fold(query.trim());
    const formQ = q.replace(/^to /, '');
    const typed = query.trim().toLowerCase().normalize('NFC');
    const result = { exact: [], verbs: [], partial: [] };

    for (const { verb, lemma, gloss, forms } of index) {
      const hit = found => ({
        verb,
        matches: found.map(f => ({ form: f.form, label: describe(f.slots) })),
      });
      if (!q || lemma.includes(q)) { result.verbs.push(verb); continue; }

      const exact = forms
        .filter(f => f.keys.has(formQ))
        .sort((a, b) => (b.form === typed) - (a.form === typed));
      if (exact.length) { result.exact.push(hit(exact)); continue; }

      if (gloss.includes(q)) { result.verbs.push(verb); continue; }

      if (formQ.length < MIN_PARTIAL) continue;
      const partial = forms
        .filter(f => [...f.keys].some(k => k.startsWith(formQ)))
        .sort((a, b) => a.form.length - b.form.length);
      if (partial.length) result.partial.push(hit(partial.slice(0, 1)));
    }
    return result;
  }

  return { fold, buildFormIndex, search };
})();

if (typeof module !== 'undefined') module.exports = { VerbSearch };
