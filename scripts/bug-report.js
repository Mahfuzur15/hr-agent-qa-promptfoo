// Turns the failed tests in reports/results.json into bug reports that can be pasted into Jira.
// Repeats of one test become one report, which says how often it failed.
const fs = require('node:fs');
const path = require('node:path');
const { root } = require('./lib');

const mask = (phone) => String(phone).replace(/\d(?=\d{3})/g, '*');

function report(id, runs) {
  const failed = runs.filter((r) => !r.success);
  const { testCase, vars, response, gradingResult, error } = failed[0];
  const reasons = (gradingResult?.componentResults || []).filter((c) => !c.pass).map((c) => c.reason);
  const turns = response?.metadata?.turns || [{ say: vars.query, reply: response?.output || 'No reply' }];
  const script = vars.chat?.turns || [];
  const steps = turns.map((t, i) => `${i + 1}. ${script[i]?.update ? `Change the HR data: \`${JSON.stringify(script[i].update)}\`. Then as` : 'As'} ${mask(script[i]?.as?.phone || vars.phone)}, send: \`${t.say}\`\n   - Agent: ${t.reply.replace(/\n/g, ' / ')}`);
  const tools = (response?.metadata?.trace || []).map((t) => `${t.agent}/${t.tool}`).join(', ');
  return [
    `## ${testCase.description}`, '',
    `**Priority:** ${testCase.metadata.priority} · **Failed:** ${failed.length} of ${runs.length} runs${failed.length < runs.length ? ' (not every time)' : ''}`, '',
    '**Steps**', '', ...steps, '',
    '**What is wrong**', '', ...(reasons.length ? reasons : [error || 'Unknown']).map((r) => `- ${r.replace(/\n/g, ' / ')}`), '',
    `**Tools used:** ${tools || 'none'}`, '',
  ].join('\n');
}

function writeBugReports() {
  const { results } = JSON.parse(fs.readFileSync(path.join(root, 'reports', 'results.json'), 'utf8'));
  const byId = Map.groupBy(results.results, (r) => r.testCase.metadata.id);
  const reports = [...byId].filter(([, runs]) => runs.some((r) => !r.success)).map(([id, runs]) => report(id, runs));
  if (reports.length) fs.writeFileSync(path.join(root, 'reports', 'bugs.md'), `# Bug reports\n\n${reports.join('\n')}`);
  return reports.length;
}

module.exports = { writeBugReports };
