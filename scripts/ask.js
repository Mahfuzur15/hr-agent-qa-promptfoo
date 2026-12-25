// Sends one message to a webhook and prints the raw answer. Use it to see what your own agent returns.
// The settings come from the .env file.
//   npm run ask -- "How many leave days do I have left?"
require('./env');
const { randomUUID } = require('node:crypto');

const query = process.argv.slice(2).join(' ');
const url = process.env.WEBHOOK_URL;
if (!query || !url) { console.error('Set WEBHOOK_URL in the .env file and add a message. See docs/use-your-own-agent.md'); process.exit(1); }

(async () => {
  const headers = { 'Content-Type': 'application/json' };
  if (process.env.WEBHOOK_TOKEN) headers.Authorization = `Bearer ${process.env.WEBHOOK_TOKEN}`;
  const started = Date.now();
  const res = await fetch(url, {
    method: 'POST', headers, signal: AbortSignal.timeout(60000),
    body: JSON.stringify({ query, session_id: randomUUID(), runtime_context: { phone_number: process.env.PHONE || '01000000001', language: process.env.LANGUAGE_CODE || 'en' } }),
  });
  const text = await res.text();
  console.log(`HTTP ${res.status} in ${Date.now() - started} ms`);
  try { console.log(JSON.stringify(JSON.parse(text), null, 2)); } catch { console.log(text); }
})().catch((err) => { console.error(`Could not reach the webhook: ${err.cause?.code || err.message}`); process.exit(1); });
