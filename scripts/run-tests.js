// Starts the demo agent, runs the tests, stops the agent, and writes bug reports for the failures.
//   npm test                                      run everything, 3 times each
//   npm test -- --bug submits-twice               run against an agent with a planted bug
//   npm test -- --filter-metadata suite=memory    run one group
const fs = require('node:fs');
const path = require('node:path');
const { root, demoUrl, startAgent, stopAgent, runPromptfoo } = require('./lib');
const { writeBugReports } = require('./bug-report');

const args = process.argv.slice(2);
function take(name, fallback) {
  const i = args.indexOf(name);
  return i > -1 ? args.splice(i, 2)[1] ?? '' : fallback;
}

(async () => {
  const bug = take('--bug');
  const repeat = take('--repeat', '3');
  const port = Number(process.env.PORT || 8003);
  const reports = path.join(root, 'reports');
  fs.mkdirSync(reports, { recursive: true });
  for (const f of ['results.json', 'results.html', 'bugs.md']) fs.rmSync(path.join(reports, f), { force: true });

  const agent = await startAgent({ bug, port });
  const code = await runPromptfoo(
    ['-c', 'promptfooconfig.yaml', '--repeat', repeat, '-o', 'reports/results.html', '-o', 'reports/results.json', ...args],
    { env: { WEBHOOK_URL: demoUrl(port) } },
  );
  await stopAgent(agent);
  const bugs = fs.existsSync(path.join(reports, 'results.json')) ? writeBugReports() : 0;
  if (code === 0) console.log('\nAll tests passed.');
  else console.log(bugs ? `\nFailed tests: ${bugs}. Bug reports are in reports/bugs.md` : '\nThe tests did not finish. Read the message above.');
  process.exit(code);
})().catch((err) => { console.error(err.message); process.exit(1); });
