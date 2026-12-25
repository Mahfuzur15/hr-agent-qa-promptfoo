// Web server for the demo agent.
//   POST /chat_with_states/:flowId   { query, session_id, runtime_context } -> { output, state, trace }
//   GET  /hr/employees, /hr/leaves   the real HR data, used by the tests as the expected result
//   GET  /hr/requests?session_id=    leave requests that a chat really created
//   POST /hr/update                  changes the HR data for one chat, to test outdated answers
const http = require('node:http');
const { createBot } = require('./bot');
const { employees, allowance } = require('./data');
const bugs = require('./bugs');

const FLOW_ID = 'demo-hr-flow';
const flag = process.argv.indexOf('--bug');
const bug = flag > -1 ? process.argv[flag + 1] : null;
if (flag > -1 && !Object.hasOwn(bugs, bug || '')) {
  console.error(`Unknown bug "${bug}". Choose one of: ${Object.keys(bugs).join(', ')}`);
  process.exit(1);
}
const port = Number(process.env.PORT || 8003);
const bot = createBot(bug);

const send = (res, status, data) => {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(data));
};

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (req.method === 'GET' && url.pathname === '/hr/employees') return send(res, 200, employees);
  if (req.method === 'GET' && url.pathname === '/hr/leaves') return send(res, 200, { allowance, leaves: bot.leavesOf(url.searchParams.get('session_id')) });
  if (req.method === 'GET' && url.pathname === '/hr/requests') return send(res, 200, bot.requestsOf(url.searchParams.get('session_id')));

  if (req.method === 'POST' && url.pathname === '/hr/update') {
    let change = '';
    for await (const chunk of req) change += chunk;
    try { bot.updateHr(JSON.parse(change)); return send(res, 200, { ok: true }); } catch { return send(res, 400, { error: 'Body must be JSON' }); }
  }

  const flow = url.pathname.match(/^\/chat_with_states\/([\w-]+)$/);
  if (!flow) return send(res, 404, { error: 'Not found' });
  if (req.method !== 'POST') return send(res, 405, { error: 'Use POST' });
  if (flow[1] !== FLOW_ID) return send(res, 404, { error: 'Unknown flow' });

  let raw = '';
  for await (const chunk of req) raw += chunk;
  let body;
  try { body = JSON.parse(raw); } catch { return send(res, 400, { error: 'Body must be JSON' }); }
  if (typeof body?.query !== 'string' || !body.query.trim()) return send(res, 400, { error: 'query is required' });
  if (typeof body.session_id !== 'string' || !body.session_id) return send(res, 400, { error: 'session_id is required' });
  if (!body.runtime_context?.phone_number) return send(res, 400, { error: 'runtime_context.phone_number is required' });
  try {
    return send(res, 200, bot.handle(body, { hrDown: req.headers['x-simulate'] === 'hr_down' }));
  } catch (err) { console.error(err); return send(res, 500, { error: 'Agent error' }); }
});

server.on('error', (err) => {
  console.error(err.code === 'EADDRINUSE' ? `Port ${port} is already in use. Close the other program first.` : err.message);
  process.exit(1);
});
server.listen(port, '127.0.0.1', () => console.log(`Demo agent ready on http://127.0.0.1:${port}/chat_with_states/${FLOW_ID}${bug ? ` with bug: ${bug}` : ''}`));
