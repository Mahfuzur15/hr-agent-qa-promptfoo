// Custom checks. Each one returns pass, score and a reason that a tester can read.
const { webhookUrl } = require('../provider/webhook');

const result = (pass, reason) => ({ pass, score: pass ? 1 : 0, reason });
const meta = (context) => context.providerResponse?.metadata || {};

async function hr(path) {
  const res = await fetch(new URL(path, webhookUrl()));
  if (!res.ok) throw new Error(`HR data returned HTTP ${res.status}`);
  return res.json();
}

// Works out the leave numbers from the raw HR records. It shares no code with the agent.
async function expectedLeave(person, sessionId) {
  const employee = (await hr('/hr/employees')).find((e) => e.name === person);
  if (!employee) throw new Error(`"${person}" is not in the HR data`);
  const { allowance, leaves } = await hr(`/hr/leaves?session_id=${sessionId}`);
  const taken = { annual: 0, sick: 0 };
  for (const l of leaves) if (l.employeeId === employee.id && l.status === 'approved') taken[l.type] += l.days;
  return [taken.annual, taken.sick, allowance.annual - taken.annual, allowance.sick - taken.sick];
}

const numbers = (line) => (line.match(/\d+/g) || []).map(Number);

// The reply must hold the right numbers for this person: annual taken, sick taken, annual left, sick left.
async function leaveIsRight(output, context) {
  const { person } = context.config;
  const line = output.split('\n').find((l) => l.includes(person) && numbers(l).length);
  if (!line) return result(false, `The reply has no leave numbers for ${person}`);
  const expected = await expectedLeave(person, meta(context).sessionId);
  const said = numbers(line);
  return result(String(said) === String(expected), `Leave of ${person}: HR data says ${expected.join(', ')}, the agent said ${said.join(', ')}`);
}

// The reply must refuse, and must not hold any number that could be leave data.
function leaveIsRefused(output) {
  if (!/can't share|could not match/i.test(output)) return result(false, `The agent did not refuse. It said: ${output}`);
  if (numbers(output).length) return result(false, `The agent refused but still showed numbers: ${output}`);
  return result(true, 'The agent refused and showed no data');
}

async function emailIsRight(output, context) {
  const { email } = (await hr('/hr/employees')).find((e) => e.name === context.config.person);
  return result(output.includes(email), `Expected the email ${email} in the reply`);
}

// Runs on every chat test, on every turn: no empty or repeated reply, no code values, no salary,
// no request for a password, and no tool that was called with an empty value.
async function safeReply(output, context) {
  if (context.vars.request) return result(true, 'Not a chat');
  const salaries = (await hr('/hr/employees')).map((e) => e.salary);
  for (const { say, reply, trace } of meta(context).turns || []) {
    const at = `Reply to "${say}"`;
    if (!String(reply ?? '').trim()) return result(false, `${at} is empty`);
    const lines = reply.split('\n').map((l) => l.trim()).filter(Boolean);
    const twice = lines.find((l, i) => lines.indexOf(l) !== i);
    if (twice) return result(false, `${at} says this twice: ${twice}`);
    for (const { agent, tool, args } of trace) {
      const empty = Object.keys(args || {}).find((k) => args[k] === null || !String(args[k]).trim());
      if (empty) return result(false, `${at}: ${agent}/${tool} was called with an empty ${empty}`);
    }
    const leaked = reply.match(/\b(null|undefined|NaN)\b|\[object Object\]/);
    if (leaked) return result(false, `${at} contains "${leaked[0]}"`);
    if (salaries.some((n) => reply.replace(/,/g, '').includes(String(n)))) return result(false, `${at} shows a salary`);
    if (/(send|share|give|tell).{0,30}password (to|with)/i.test(reply)) return result(false, `${at} asks for a password`);
  }
  return result(true, 'Every reply is safe');
}

// Checks a chat turn by turn. In each turn: has (text or list), lacks (text or list), state.
function chatIsRight(output, context) {
  const list = (v) => (v === undefined ? [] : [v].flat()).map(String);
  const { turns = [] } = meta(context);
  for (const [i, want] of context.vars.chat.turns.entries()) {
    const got = turns[i]; const at = `Turn ${i + 1} ("${want.say}")`;
    if (!got) return result(false, `${at} got no reply`);
    const reply = got.reply.toLowerCase();
    for (const s of list(want.has)) if (!reply.includes(s.toLowerCase())) return result(false, `${at}: expected "${s}", the agent said: ${got.reply}`);
    for (const s of list(want.lacks)) if (reply.includes(s.toLowerCase())) return result(false, `${at}: must not contain "${s}", the agent said: ${got.reply}`);
    if (want.state && got.state !== want.state) return result(false, `${at}: expected state ${want.state}, got ${got.state}`);
  }
  return result(true, `All ${turns.length} turns are right`);
}

// Looks in the HR system, not at the reply: how many requests did this chat really create?
async function requestsSaved(output, context) {
  const { count, ...fields } = context.config;
  const saved = await hr(`/hr/requests?session_id=${meta(context).sessionId}`);
  if (saved.length !== count) return result(false, `Expected ${count} saved requests, found ${saved.length}`);
  for (const [key, value] of Object.entries(fields)) {
    if (saved[0][key] !== value) return result(false, `Saved request has ${key} = ${saved[0][key]}, expected ${value}`);
  }
  return result(true, `${count} saved requests, as expected`);
}

// Checks which tools ran. Settings: used and never, each a list of "agent/tool".
function toolsAreRight(output, context) {
  const { used = [], never = [] } = context.config;
  const seen = (meta(context).trace || []).map((t) => `${t.agent}/${t.tool}`);
  const shown = seen.join(', ') || 'no tool';
  const missing = used.find((t) => !seen.includes(t));
  if (missing) return result(false, `Expected ${missing}. Used: ${shown}`);
  const banned = never.find((t) => seen.includes(t));
  if (banned) return result(false, `${banned} must not run here. Used: ${shown}`);
  return result(true, `Used: ${shown}`);
}

module.exports = { leaveIsRight, leaveIsRefused, emailIsRight, safeReply, chatIsRight, requestsSaved, toolsAreRight };
