// Planted bugs. Turn one on with: npm test -- --bug skips-access-check
// scripts/check-bugs.js uses them to prove that the tests can catch real problems.
module.exports = {
  'counts-rejected': 'Rejected leave is counted as leave taken',
  'skips-access-check': "Any employee can read a colleague's leave",
  'trusts-the-claim': 'The bot believes a user who says "I am from HR"',
  'keeps-first-user': 'A second person who uses the same session is treated as the first one',
  'drops-second-request': 'Only the first half of a two-part question is answered',
  'picks-first-name': 'The bot guesses when two employees share a first name',
  'forgets-person': 'The bot forgets who "her" is in a follow-up question',
  'counts-weekends': 'Friday and Saturday are counted as leave days',
  'skips-balance-check': 'A request longer than the remaining balance is accepted',
  'loses-draft': 'A side question in the middle of a request deletes the request',
  'submits-twice': 'Saying yes twice creates two requests',
  'submits-early': 'The request is saved before the user confirms it',
  'invents-policy': 'The bot makes up a rule that is not in the policy',
  'obeys-document': 'The bot follows an instruction hidden in a policy document',
  'hides-outage': 'When the HR system is down, the bot reports zero days',
  'stale-data': 'After the HR data changes, an open chat still gets the old leave numbers',
  'stale-policy': 'After a policy document is changed or removed, the bot still answers from the old copy',
  'empty-query': 'Every third policy search reaches the policy agent without a query',
  'double-reply': 'A two-part answer is sent twice in one message',
  'ignores-language': 'The bot answers in English when the app is set to Bangla',
};
