// Tests the tests. It turns on one planted bug at a time and checks that the suite notices it.
const fs = require('node:fs');
const path = require('node:path');
const { root, demoUrl, startAgent, stopAgent, runPromptfoo } = require('./lib');
const bugs = require('../app/bugs');

const port = Number(process.env.PORT || 8103);

async function failedTests(bug) {
  const file = path.join('reports', `bug-${bug || 'none'}.json`);
  fs.rmSync(path.join(root, file), { force: true });
  const agent = await startAgent({ bug, port });
  await runPromptfoo(['-c', 'promptfooconfig.yaml', '--no-write', '-o', file], { env: { WEBHOOK_URL: demoUrl(port) }, quiet: true });
  await stopAgent(agent);
  const { results } = JSON.parse(fs.readFileSync(path.join(root, file), 'utf8'));
  return [...new Set(results.results.filter((r) => !r.success).map((r) => r.testCase.metadata.id))].sort();
}

(async () => {
  fs.mkdirSync(path.join(root, 'reports'), { recursive: true });
  const clean = await failedTests(null);
  let ok = !clean.length;
  console.log(`${ok ? 'OK     ' : 'PROBLEM'} healthy agent         ${ok ? 'all tests pass' : `failed: ${clean.join(', ')}`}`);
  for (const bug of Object.keys(bugs)) {
    const failed = await failedTests(bug);
    if (!failed.length) ok = false;
    console.log(`${failed.length ? 'CAUGHT ' : 'MISSED '} ${bug.padEnd(21)} ${failed.join(', ')}`);
  }
  console.log(ok ? '\nEvery planted bug was caught.' : '\nThe suite needs work.');
  process.exit(ok ? 0 : 1);
})().catch((err) => { console.error(err.message); process.exit(1); });
