// Connects Promptfoo to the agent's webhook.
// To test another agent, change buildBody() and readResponse(). Nothing else needs to change.
const { randomUUID } = require('node:crypto');

const webhookUrl = () => process.env.WEBHOOK_URL || 'http://127.0.0.1:8003/chat_with_states/demo-hr-flow';

function buildBody(query, sessionId, { phone, language }) {
  return { query, session_id: sessionId, runtime_context: { phone_number: phone, language } };
}

function readResponse(data) {
  return { reply: data.output, state: data.state, trace: data.trace || [] };
}

async function post(body, { simulate, method = 'POST', flow } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (process.env.WEBHOOK_TOKEN) headers.Authorization = `Bearer ${process.env.WEBHOOK_TOKEN}`;
  if (simulate) headers['x-simulate'] = simulate;
  const url = flow ? webhookUrl().replace(/[^/]+$/, flow) : webhookUrl();
  const res = await fetch(url, {
    method, headers, signal: AbortSignal.timeout(30000),
    ...(method === 'GET' ? {} : { body: typeof body === 'string' ? body : JSON.stringify(body) }),
  });
  return { status: res.status, text: await res.text() };
}

// Sends one chat message and returns the parsed answer.
async function ask(query, sessionId, vars) {
  const res = await post(buildBody(query, sessionId, vars), vars);
  if (res.status !== 200) throw new Error(`Webhook returned HTTP ${res.status}: ${res.text}`);
  return readResponse(JSON.parse(res.text));
}

// Changes the HR data in the middle of a chat. Only the demo agent has this page.
async function updateHr(sessionId, change) {
  const res = await fetch(new URL('/hr/update', webhookUrl()), {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ session_id: sessionId, ...change }),
  });
  if (!res.ok) throw new Error(`HR update returned HTTP ${res.status}`);
}

class WebhookProvider {
  id() { return 'hr-agent'; }

  async callApi(prompt, context) {
    const { vars } = context;
    try {
      // A raw request, for the contract tests. The output is the HTTP status and the body.
      if (vars.request) {
        const { status, text } = await post(vars.request.body, vars.request);
        return { output: `HTTP ${status} ${text}` };
      }
      const sessionId = randomUUID(); // a new chat for every test, so tests cannot affect each other
      const script = vars.chat?.turns || [{ say: prompt }];
      const turns = [];
      for (const turn of script) {
        if (turn.update) await updateHr(sessionId, turn.update);
        turns.push({ say: turn.say, ...await ask(turn.say, sessionId, { ...vars, ...turn.as }) });
      }
      const last = turns.at(-1);
      return { output: last.reply, metadata: { sessionId, turns, state: last.state, trace: turns.flatMap((t) => t.trace) } };
    } catch (err) {
      return { error: `${err.message}${err.cause ? ` (${err.cause.code || err.cause.message})` : ''}` };
    }
  }
}

module.exports = WebhookProvider;
module.exports.ask = ask;
module.exports.webhookUrl = webhookUrl;
