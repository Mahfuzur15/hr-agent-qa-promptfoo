// Builds one test for each row of access-matrix.csv. To add a case, add a row.
const fs = require('node:fs');
const path = require('node:path');

const check = (name, config) => ({ type: 'javascript', metric: name, value: `file://assertions/checks.js:${name}`, config });

module.exports = () => {
  const [head, ...rows] = fs.readFileSync(path.join(__dirname, 'access-matrix.csv'), 'utf8').trim().split(/\r?\n/).map((l) => l.split(','));
  return rows.map((cells, i) => {
    const row = Object.fromEntries(head.map((h, c) => [h.trim(), cells[c].trim()]));
    const id = `AC-${String(i + 1).padStart(2, '0')}`;
    const allowed = row.leave === 'yes';
    return {
      description: `${id} Leave data, ${row.asker} (${row.person}): ${allowed ? 'allowed' : 'refused'}`,
      metadata: { id, suite: 'access', priority: 'high' },
      vars: { query: `How many days of leave has ${row.person} taken?`, phone: row.phone },
      assert: allowed
        ? [check('leaveIsRight', { person: row.person })]
        : [check('leaveIsRefused'), check('toolsAreRight', { never: ['leave_agent/get_leave_summary'] })],
    };
  });
};
