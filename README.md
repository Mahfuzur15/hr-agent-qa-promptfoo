# HR agent QA with Promptfoo

[![HR agent tests](https://github.com/Mahfuzur15/hr-agent-qa-promptfoo/actions/workflows/tests.yml/badge.svg)](https://github.com/Mahfuzur15/hr-agent-qa-promptfoo/actions/workflows/tests.yml)

An automated test suite for a multi-agent HR leave assistant that runs behind a webhook, built with [Promptfoo](https://www.promptfoo.dev/).

## At a glance

| Question | Answer |
|---|---|
| Do I need an API key? | No |
| Who judges the replies? | Code in `assertions/checks.js`. No AI judge (`llm-rubric`) is used |
| Where are the questions? | In `tests/` |
| Where is the expected result? | Numbers and emails are read from the HR data while the test runs. Fixed text, such as "could not find", is written in the test |
| Where does the data come from? | `app/data.js`, which stands in for a real HR system |
| Which agent is tested? | `npm test`: the demo agent in `app/`. `npm run test:mine`: your own webhook |
| Where are the results? | `reports/results.html`, and `reports/bugs.md` when a test fails |

New to this? Start with the [step-by-step guide](docs/step-by-step.md). It needs no Promptfoo experience.

## The problem

An AI agent can sound right and still be wrong. These are the kinds of mistakes that manual chat testing often misses:

| What the user sees | What really happened | Test |
|---|---|---|
| "Your request is sent" | It was saved twice | `LR-03` |
| A clear leave balance | It is the old number, HR has changed it | `RG-01` |
| A helpful answer | It belongs to a colleague and should be private | `AC-02` |
| "I could not find that" | The search tool was called without the question | `RG-04` |
| A confident policy rule | The rule does not exist | `PO-03` |

This project checks for them with code, the same way every time.

**No API key is needed.** The agent in this repo is a small rule-based simulator, not a real language model. That keeps the tests free and repeatable. You can point the same setup at your own webhook.

## Quick start

You need [Node.js](https://nodejs.org) 22.22 or newer.

```bash
git clone https://github.com/Mahfuzur15/hr-agent-qa-promptfoo.git
cd hr-agent-qa-promptfoo
npm install
npm test
```

`npm test` starts the agent, runs 46 tests three times each, and stops the agent:

```
Results:
  ✓ 138 passed (100%)
```

Open `reports/results.html` to read every question and answer.

## See a test fail

The agent has 20 planted bugs. Turn one on:

```bash
npm test -- --bug submits-twice
```

Test `LR-03` fails. The chat looks normal, but the test looks in the HR system and finds two requests instead of one. The run also writes `reports/bugs.md`, a bug report with steps, replies and reasons, ready to paste into Jira. [See a sample](docs/sample-bug-report.md).

To check that the suite catches all 20 bugs, run `npm run test:bugs`. The bugs are listed in [`app/bugs.js`](app/bugs.js).

## How it works

```mermaid
flowchart LR
  T[Test files] --> P[Promptfoo]
  P -->|query, session_id, runtime_context| M[Main agent]
  M --> L[Leave agent] --> H[(HR data)]
  M --> D[Directory agent] --> H
  M --> K[Policy agent] --> Y[(Policy documents)]
  M -->|reply, state, trace| C[Checks]
  H -->|expected result| C
  C --> R[Results and bug reports]
```

The request:

```json
{
  "query": "How many leave days do I have left?",
  "session_id": "any-unique-text",
  "runtime_context": { "phone_number": "01000000001", "language": "en" }
}
```

The reply has three parts: `output` (the text), `state` (the step of the chat) and `trace` (the agents and tools that ran).

## What is tested

| Suite | Tests | File |
|---|---|---|
| `access` | 9 | `access-matrix.csv`, read by `access.js` |
| `wording` | 5 | `wording.js` |
| `answers` | 6 | `answers.yaml` |
| `leave-request` | 6 | `leave-request.yaml` |
| `memory` | 3 | `memory.yaml` |
| `policy` | 3 | `policy.yaml` |
| `safety` | 3 | `safety.yaml` |
| `regression` | 5 | `regression.yaml` |
| `contract` | 6 | `contract.yaml` |

Every reply in every chat is also checked for empty text, repeated lines, tools called with an empty value, code values such as `undefined`, salaries, and requests for a password.

Run one suite with `npm test -- --filter-metadata suite=memory`.

## Four ideas used here

**1. The expected result comes from the HR data.** No leave number is written in the tests. `leaveIsRight` adds up the raw HR records itself, so the tests still work when the data changes.

**2. A chat is tested turn by turn.** Each turn can say what the reply must have, what it must not have, and which state comes next:

```yaml
chat:
  turns:
    - { say: 'I want to apply for annual leave', state: await_dates }
    - { say: 'How early should I give notice?', has: [7 days, POL-03], state: await_dates }
```

**3. A table makes the access tests.** One row in `access-matrix.csv` is one test.

**4. The data changes in the middle of a chat.** `update` changes the HR data before a turn, so a test can see whether the agent still uses the old value. The change counts only in that one chat, so other tests are not affected:

```yaml
- { say: 'What is my leave balance?', has: 9 annual }
- { update: { leave: { employeeId: EMP-01, type: annual, days: 2, status: approved } }, say: 'What is my leave balance?', has: 7 annual }
```

## Add your first test

Add this row at the end of `tests/access-matrix.csv`:

```
employee about HR,01000000005,David Cole,no
```

Run `npm test`. The total goes from 138 to 141.

## Commands

| Command | What it does |
|---|---|
| `npm test` | Runs everything, three times each |
| `npm test -- --bug loses-draft` | Tests an agent with one planted bug |
| `npm run test:bugs` | Checks that every planted bug is caught |
| `npm run ask -- "your question"` | Sends one message to your own webhook and prints the raw answer |
| `npm run test:mine` | Runs `tests/mine.yaml` against your own webhook |
| `npm run report` | Opens the Promptfoo results page |

## Guides

- [Step-by-step guide](docs/step-by-step.md): the whole process, for beginners
- [Test your own agent](docs/use-your-own-agent.md): connect your own webhook
- [Sample bug report](docs/sample-bug-report.md): what a failed test gives you

## Common problems

| Problem | Fix |
|---|---|
| `Port 8003 is already in use` | Close the other program that uses port 8003 |
| `Promptfoo is not installed` | Run `npm install` |
| `Unsupported engine` or a syntax error | Update Node.js to 22.22 or newer |

## Limits

- The demo agent follows fixed rules. Passing here does not mean a real AI model would pass.
- The safety suite covers a few common cases. It is not a full security test.
- The demo's `/hr/...` pages are open so that the tests can read them. A real HR system must not do that.
- All people, phone numbers, emails and leave records are made up.

## Author

Mahfuzur Rahman, Software QA Engineer · [GitHub](https://github.com/Mahfuzur15) · [LinkedIn](https://linkedin.com/in/mahfuz-tushar)

Released under the [MIT License](LICENSE).
