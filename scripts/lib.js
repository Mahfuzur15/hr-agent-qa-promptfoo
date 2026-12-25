const { spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');

function promptfooBin() {
  const dir = path.join(root, 'node_modules', 'promptfoo');
  if (!fs.existsSync(dir)) throw new Error('Promptfoo is not installed. Run: npm install');
  const { bin } = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8'));
  return path.join(dir, typeof bin === 'string' ? bin : bin.promptfoo);
}

// Starts the demo agent and waits until it is ready.
function startAgent({ bug, port }) {
  return new Promise((resolve, reject) => {
    const args = ['app/server.js', ...(bug ? ['--bug', bug] : [])];
    const agent = spawn(process.execPath, args, { cwd: root, env: { ...process.env, PORT: String(port) } });
    let log = '';
    agent.stdout.on('data', (d) => { log += d; if (log.includes('ready')) resolve(agent); });
    agent.stderr.on('data', (d) => { log += d; });
    agent.on('exit', () => reject(new Error(log.trim() || 'The demo agent stopped')));
  });
}

function stopAgent(agent) {
  agent.removeAllListeners('exit');
  return new Promise((done) => { agent.on('exit', done); agent.kill(); });
}

// Telemetry is off, because the tests can hold company data.
function runPromptfoo(args, { env = {}, quiet = false } = {}) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [promptfooBin(), 'eval', '--no-cache', ...args], {
      cwd: root, env: { PROMPTFOO_DISABLE_TELEMETRY: '1', PROMPTFOO_DISABLE_UPDATE: '1', ...process.env, ...env }, stdio: quiet ? 'ignore' : 'inherit',
    });
    child.on('exit', (code) => resolve(code ?? 1));
  });
}

const demoUrl = (port) => `http://127.0.0.1:${port}/chat_with_states/demo-hr-flow`;

module.exports = { root, demoUrl, startAgent, stopAgent, runPromptfoo };
