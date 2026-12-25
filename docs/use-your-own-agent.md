# Test your own agent

Use a test environment and test data. Some questions can create real records, such as a leave request.

## 1. Add your settings

Copy `.env.example` to `.env` and fill in `WEBHOOK_URL` and `PHONE`. If the webhook needs a token, fill in `WEBHOOK_TOKEN` too. Git ignores `.env`, so your URL is not published.

## 2. Look at the raw answer

```bash
npm run ask -- "How many leave days do I have left?"
```

This prints the HTTP status, the time and the full answer. Find the field that holds the reply text.

## 3. Match the field names

Open `provider/webhook.js`. Only two functions may need a change.

`buildBody` makes the request. Change it if your agent uses other field names:

```js
return { query, session_id: sessionId, runtime_context: { phone_number: phone, language } };
```

`readResponse` reads the answer. If your agent returns `{ "data": { "answer": "..." } }`, write:

```js
return { reply: data.data.answer, trace: [] };
```

If your agent returns a state or a list of tools, map them too. If it does not, leave out the `state` and tool checks.

## 4. Write your tests

Edit `tests/mine.yaml`. Start with five questions where you know the right answer. Then run:

```bash
npm run test:mine
```

The results are in `reports/mine.html`. The tests run one at a time, so your server is not flooded.

## 5. Add the expected data

`tests/mine.yaml` has fixed expected text. That breaks when the data changes. If your HR system has an API for reading data, copy the idea of `leaveIsRight` in `assertions/checks.js`: read the real value, then compare it with the reply.
