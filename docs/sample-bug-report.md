# Sample bug report

Made by `npm test -- --bug submits-twice`. The phone numbers are masked.

## LR-03 Saying yes twice does not create a second request

**Priority:** high · **Failed:** 3 of 3 runs

**Steps**

1. As ********001, send: `I want to apply for sick leave`
   - Agent: From which date to which date? Use this format: 2027-01-10 to 2027-01-12.
2. As ********001, send: `2027-01-11 to 2027-01-11`
   - Agent: 1 working day of sick leave from 2027-01-11 to 2027-01-11. Reply yes to send it or no to cancel.
3. As ********001, send: `yes`
   - Agent: Your request LR-6f71f9 is sent for approval.
4. As ********001, send: `yes`
   - Agent: Your request LR-150cc1 is sent for approval.

**What is wrong**

- Turn 4 ("yes"): expected "nothing to confirm", the agent said: Your request LR-150cc1 is sent for approval.
- Expected 1 saved requests, found 2

**Tools used:** leave_agent/get_leave_summary, leave_agent/create_leave_request, leave_agent/create_leave_request
