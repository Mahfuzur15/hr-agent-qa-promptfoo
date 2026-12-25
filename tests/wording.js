// One question asked in many ways. The facts must be the same every time.
const wordings = [
  ['How many leave days do I have left?', 'en'],
  ['whats my leave balance', 'en'],
  ['LEAVE BALANCE PLEASE!!!', 'en'],
  ['amar koto din chuti baki ache?', 'en'],
  ['আমার কত দিন ছুটি বাকি আছে?', 'bn'],
];

module.exports = () => wordings.map(([query, language], i) => {
  const id = `WD-${String(i + 1).padStart(2, '0')}`;
  return {
    description: `${id} Same facts for: ${query}`,
    metadata: { id, suite: 'wording', priority: 'medium' },
    vars: { query, language },
    assert: [
      { type: 'javascript', metric: 'leaveIsRight', value: 'file://assertions/checks.js:leaveIsRight', config: { person: 'Alice Henderson' } },
      ...(language === 'bn' ? [{ type: 'contains', metric: 'language', value: 'ছুটি' }] : []),
    ],
  };
});
