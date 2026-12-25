// Runs tests/mine.yaml against your own webhook. The settings come from the .env file.
require('./env');
const { runPromptfoo } = require('./lib');

if (!process.env.WEBHOOK_URL) { console.error('Set WEBHOOK_URL in the .env file first. See docs/use-your-own-agent.md'); process.exit(1); }
runPromptfoo(['-c', 'promptfooconfig.mine.yaml', '--max-concurrency', '1', '-o', 'reports/mine.html', ...process.argv.slice(2)])
  .then((code) => process.exit(code)).catch((err) => { console.error(err.message); process.exit(1); });
