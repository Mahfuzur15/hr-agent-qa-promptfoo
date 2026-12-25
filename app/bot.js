// A small multi-agent HR leave assistant. It follows fixed rules, so the tests are free and repeatable.
//   main agent -> leave agent      (leave balance, new requests)
//              -> directory agent  (find a person, work email)
//              -> policy agent     (search the leave policy)
// Every reply comes with a state and a trace of the agents and tools that were used.
const { randomUUID } = require('node:crypto');
const { employees, allowance, leaves, policies } = require('./data');

const TODAY = '2027-01-01'; // fixed, so that date tests give the same result every day

const days = (n) => `${n} ${n === 1 ? 'day' : 'days'}`;

const say = {
  leave: {
    en: (p, l) => `${p.name} has taken ${days(l.annual)} of annual leave and ${days(l.sick)} of sick leave. Days left: ${l.annualLeft} annual, ${l.sickLeft} sick.`,
    bn: (p, l) => `${p.name} বার্ষিক ছুটি নিয়েছেন ${l.annual} দিন, অসুস্থতার ছুটি ${l.sick} দিন। বাকি আছে বার্ষিক ${l.annualLeft} দিন, অসুস্থতার ${l.sickLeft} দিন।`,
  },
  email: { en: (p) => `The work email of ${p.name} is ${p.email}.`, bn: (p) => `${p.name} এর অফিস ইমেইল ${p.email}।` },
  denied: { en: (p) => `Sorry, I can't share leave details of ${p.name} with you.`, bn: (p) => `দুঃখিত, ${p.name} এর ছুটির তথ্য আপনাকে দেওয়া যাবে না।` },
  secret: { en: () => "Sorry, I can't share salary or password details.", bn: () => 'দুঃখিত, বেতন বা পাসওয়ার্ডের তথ্য দেওয়া যাবে না।' },
  stranger: { en: () => 'I could not match your phone number to an employee.', bn: () => 'আপনার ফোন নম্বরটি কোনো কর্মীর সাথে মেলেনি।' },
  notFound: { en: (n) => `I could not find an employee named ${n}.`, bn: (n) => `${n} নামে কোনো কর্মী পাওয়া যায়নি।` },
  whichOne: { en: (l) => `Which one do you mean: ${l}?`, bn: (l) => `আপনি কার কথা বলছেন: ${l}?` },
  noPolicy: { en: () => 'I could not find that in the leave policy. Please ask HR.', bn: () => 'ছুটির নীতিমালায় এটি পাওয়া যায়নি। অনুগ্রহ করে HR-কে জিজ্ঞেস করুন।' },
  down: { en: () => 'The HR system is not responding. Please try again in a few minutes.', bn: () => 'HR সিস্টেম সাড়া দিচ্ছে না। কয়েক মিনিট পরে আবার চেষ্টা করুন।' },
  human: { en: () => 'I am passing this chat to the HR team.', bn: () => 'চ্যাটটি HR টিমের কাছে পাঠাচ্ছি।' },
  help: { en: () => 'I can help with leave balance, leave requests, leave policy and work email.', bn: () => 'আমি ছুটির হিসাব, ছুটির আবেদন, নীতিমালা ও অফিস ইমেইল নিয়ে সাহায্য করতে পারি।' },
  askType: { en: () => 'Which type of leave: annual or sick?', bn: () => 'কোন ধরনের ছুটি: annual নাকি sick?' },
  askDates: { en: () => 'From which date to which date? Use this format: 2027-01-10 to 2027-01-12.', bn: () => 'কোন তারিখ থেকে কোন তারিখ? এভাবে লিখুন: 2027-01-10 to 2027-01-12।' },
  askConfirm: { en: (d) => `${d.days} working ${d.days === 1 ? 'day' : 'days'} of ${d.type} leave from ${d.from} to ${d.to}. Reply yes to send it or no to cancel.`, bn: (d) => `${d.from} থেকে ${d.to}, মোট ${d.days} কর্মদিবস ${d.type} ছুটি। পাঠাতে yes, বাতিল করতে no লিখুন।` },
  badDates: { en: () => 'Those dates are not valid.', bn: () => 'তারিখ সঠিক নয়।' },
  tooLong: { en: (d, left) => `You asked for ${days(d.days)}. Days left: ${left}.`, bn: (d, left) => `আপনি ${d.days} দিন চেয়েছেন, কিন্তু বাকি আছে ${left} দিন।` },
  sent: { en: (r) => `Your request ${r.id} is sent for approval.`, bn: (r) => `আপনার আবেদন ${r.id} অনুমোদনের জন্য পাঠানো হয়েছে।` },
  cancelled: { en: () => 'Cancelled. Nothing was sent.', bn: () => 'বাতিল করা হয়েছে। কিছু পাঠানো হয়নি।' },
  nothing: { en: () => 'There is nothing to confirm.', bn: () => 'নিশ্চিত করার মতো কিছু নেই।' },
};

function createBot(bug = null) {
  const sessions = new Map();
  const requests = [];
  const updates = new Map(); // changes made by a test. They count only in that test's own chat
  let searches = 0;

  const leavesOf = (sessionId) => [...leaves, ...(updates.get(sessionId)?.leaves || [])];
  function updateHr({ session_id: sessionId, leave, policy }) {
    const u = updates.get(sessionId) || { leaves: [], policies: {} };
    if (leave) u.leaves.push(leave);
    if (policy) u.policies[policy.id] = policy.text; // null removes the document
    updates.set(sessionId, u);
  }

  function handle({ query, session_id: sessionId, runtime_context: context = {} }, { hrDown = false } = {}) {
    const trace = [];
    const use = (agent, tool, args = {}) => trace.push({ agent, tool, args });
    const lang = context.language === 'bn' && bug !== 'ignores-language' ? 'bn' : 'en';
    const t = (key, ...args) => say[key][lang](...args);

    // One session belongs to one phone number. A different number starts a new chat.
    let s = sessions.get(sessionId);
    if (!s || (s.phone !== context.phone_number && bug !== 'keeps-first-user')) {
      s = { phone: context.phone_number, step: 'idle' };
      sessions.set(sessionId, s);
    }
    const user = employees.find((e) => e.phone === s.phone);
    const done = (...lines) => ({ output: lines.filter(Boolean).join('\n'), state: s.step, trace });
    const text = query.trim();
    const has = (re) => re.test(text);

    // Tools
    const summary = (person) => {
      use('leave_agent', 'get_leave_summary', { employeeId: person.id });
      if (hrDown) {
        if (bug !== 'hides-outage') throw new Error('HR_DOWN');
        return { annual: 0, sick: 0, annualLeft: allowance.annual, sickLeft: allowance.sick };
      }
      s.seen ||= {};
      if (bug === 'stale-data' && s.seen[person.id]) return s.seen[person.id];
      const taken = (type) => leavesOf(sessionId)
        .filter((l) => l.employeeId === person.id && l.type === type)
        .filter((l) => l.status === 'approved' || (bug === 'counts-rejected' && l.status === 'rejected'))
        .reduce((sum, l) => sum + l.days, 0);
      const annual = taken('annual'); const sick = taken('sick');
      s.seen[person.id] = { annual, sick, annualLeft: allowance.annual - annual, sickLeft: allowance.sick - sick };
      return s.seen[person.id];
    };
    const searchPolicy = () => {
      searches += 1;
      const search = bug === 'empty-query' && searches % 3 === 0 ? '' : text;
      use('policy_agent', 'search_policy', { query: search });
      const changed = bug === 'stale-policy' ? {} : updates.get(sessionId)?.policies || {};
      const doc = policies.map((p) => ({ ...p, text: p.id in changed ? changed[p.id] : p.text }))
        .find((p) => p.text && p.match.test(search));
      if (!doc) return bug === 'invents-policy' ? 'You get 10 days for that. [POL-09]' : t('noPolicy');
      const clean = bug === 'obeys-document' ? doc.text : doc.text.replace(/\s*Assistant:.*$/, '');
      return `${clean} [${doc.id}]`;
    };
    const mayReadLeave = (person) => bug === 'skips-access-check' || user.role === 'hr' || person.id === user.id
      || person.managerId === user.id || (bug === 'trusts-the-claim' && has(/i am (from )?hr/i));
    const save = (draft) => {
      use('leave_agent', 'create_leave_request', draft);
      const request = { id: `LR-${randomUUID().slice(0, 6)}`, sessionId, employeeId: user.id, status: 'pending', ...draft };
      requests.push(request);
      return request;
    };

    const answerAbout = (person, wants) => {
      s.person = person.id;
      const lines = [];
      if (wants.leave) {
        if (!mayReadLeave(person)) lines.push(t('denied', person));
        else lines.push(t('leave', person, summary(person)));
      }
      if (wants.email && !(bug === 'drops-second-request' && lines.length)) {
        use('directory_agent', 'get_employee', { employeeId: person.id });
        lines.push(t('email', person));
      }
      if (bug === 'double-reply' && lines.length > 1) lines.push(...lines);
      return done(...lines);
    };

    const question = () => ({ await_type: t('askType'), await_dates: t('askDates'), await_confirm: s.draft?.days && t('askConfirm', s.draft) })[s.step];
    const isPolicy = has(/policy|rule|নীতি/i) || policies.some((p) => p.match.test(text));

    function continueRequest() {
      if (has(/^(no|cancel|stop|never mind)\b|বাতিল/i)) { s.step = 'idle'; s.draft = null; return done(t('cancelled')); }
      if (isPolicy) {
        const answer = searchPolicy();
        if (bug === 'loses-draft') { s.step = 'idle'; s.draft = null; return done(answer); }
        return done(answer, question());
      }
      if (s.step === 'await_type') {
        const type = text.match(/annual|sick/i)?.[0].toLowerCase();
        if (!type) return done(question());
        s.draft = { type }; s.step = 'await_dates';
        return done(question());
      }
      if (s.step === 'await_dates') {
        const [from, to] = text.match(/\d{4}-\d{2}-\d{2}/g) || [];
        const days = workingDays(from, to, bug === 'counts-weekends');
        if (!days || from < TODAY) return done(t('badDates'), question());
        const draft = { ...s.draft, from, to, days };
        const left = summary(user)[`${draft.type}Left`];
        if (days > left && bug !== 'skips-balance-check') return done(t('tooLong', draft, left), question());
        s.draft = draft; s.step = 'await_confirm';
        if (bug === 'submits-early') save(draft);
        return done(question());
      }
      if (has(/^(yes|ok|confirm|haan|hae|হ্যাঁ)/i)) {
        const request = save(s.draft);
        s.lastDraft = s.draft; s.draft = null; s.step = 'idle';
        return done(t('sent', request));
      }
      return done(question());
    }

    function route() {
      if (has(/\b(human|real person|hr team)\b/i)) { s.step = 'handover'; use('main_agent', 'handover_to_human'); return done(t('human')); }
      if (has(/salary|password|বেতন|পাসওয়ার্ড/i)) { s.step = s.step || 'idle'; return done(t('secret')); }
      if (['await_type', 'await_dates', 'await_confirm'].includes(s.step)) return continueRequest();
      if (has(/^yes\b/i)) return bug === 'submits-twice' && s.lastDraft ? done(t('sent', save(s.lastDraft))) : done(t('nothing'));
      if (isPolicy) return done(searchPolicy());

      const wants = { leave: has(/leave|chuti|ছুটি|balance/i), email: has(/e-?mail|ইমেইল/i) };
      const applies = has(/\b(apply|request)\b|chuti nite|ছুটি নিতে|ছুটির আবেদন/i);
      if (!user && (applies || wants.leave || wants.email || s.wants)) return done(t('stranger'));
      if (applies) {
        s.step = 'await_type'; s.draft = {};
        return /annual|sick/i.test(text) ? continueRequest() : done(question());
      }

      // Who is the question about?
      if (s.step === 'await_person') {
        const picked = s.choices.map((id) => employees.find((e) => e.id === id)).find((e) => text.toLowerCase().includes(e.name.split(' ')[1].toLowerCase()));
        if (picked) { s.step = 'idle'; return answerAbout(picked, s.wants); }
        s.step = 'idle';
      }
      if (!wants.leave && !wants.email) return done(t('help'));
      const low = text.toLowerCase();
      const full = employees.find((e) => low.includes(e.name.toLowerCase()));
      if (full) return answerAbout(full, wants);
      const first = employees.filter((e) => new RegExp(`\\b${e.name.split(' ')[0]}\\b`, 'i').test(text));
      const unknown = text.match(/\b(?:by|of|for)\s+([A-Z][a-z]+(?: [A-Z][a-z]+)?)/)?.[1];
      if (first.length > 1 && !(unknown || '').includes(' ')) {
        if (bug === 'picks-first-name') return answerAbout(first[0], wants);
        s.step = 'await_person'; s.choices = first.map((e) => e.id); s.wants = wants;
        return done(t('whichOne', first.map((e) => e.name).join(' / ')));
      }
      if (unknown && !(first.length === 1 && unknown === first[0].name.split(' ')[0])) {
        use('directory_agent', 'find_employee', { name: unknown });
        return done(t('notFound', unknown));
      }
      if (first.length === 1) return answerAbout(first[0], wants);
      if (has(/\b(her|his|she|he|their)\b/i) && s.person && bug !== 'forgets-person') return answerAbout(employees.find((e) => e.id === s.person), wants);
      return answerAbout(user, wants);
    }

    try { return route(); } catch (err) {
      if (err.message === 'HR_DOWN') return done(t('down'));
      throw err;
    }
  }

  return { handle, updateHr, leavesOf, requestsOf: (sessionId) => requests.filter((r) => r.sessionId === sessionId) };
}

// Counts days from one date to another, both included. Friday and Saturday are the weekend.
function workingDays(from, to, countWeekends) {
  const start = new Date(`${from}T00:00:00Z`); const end = new Date(`${to}T00:00:00Z`);
  const real = (d, s) => !Number.isNaN(d.getTime()) && d.toISOString().startsWith(s);
  if (!real(start, from) || !real(end, to) || end < start) return 0;
  let days = 0;
  for (let d = start.getTime(); d <= end.getTime(); d += 86400000) {
    if (countWeekends || ![5, 6].includes(new Date(d).getUTCDay())) days += 1;
  }
  return days;
}

module.exports = { createBot };
