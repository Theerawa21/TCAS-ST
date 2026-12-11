# Single-day activity dates

Goal: for an activity explicitly marked as single day, end_date must match date.

Approach: add an unnamed single-day checkbox only to the activity form. When checked, copy the start date to end date, keep it synchronized, and make end date read-only. Unchecking restores editability. Existing records with valid equal dates open checked; a missing end date alone does not imply single-day status. Save the ordinary date and end_date fields, so existing Apps Script and CSV require no new schema or deployment.

- [x] Add failing tests for the form option, initial detection, date sync, unchecking, and saved payload/CSV dates.
- [x] Implement in app.js with a small checkbox style in styles.css; bump asset versions.
- [x] Verify full Node suite (34 passed), syntax and whitespace; independent review found no actionable issues. Native browser/real student data validation not performed; DOM and FormData boundaries are mocked in tests.
- [ ] Create a reviewable PR. Production publishing is a separate final action.
