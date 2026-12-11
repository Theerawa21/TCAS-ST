# Teacher export selection

Teachers enter an exact student ID, press Search, inspect records for the selected category and existing grade/room/date filters, and tick records to export. Include Select all, selection count, empty/error/loading states. Preserve leading zeros and existing TCAS CSV columns/encoding. Show titles and dates, never citizen IDs, in the preview. Existing all-student export remains available with an empty ID.

Approach: reuse the authenticated teacherExport endpoint and retain its rows in memory, selecting by row index so duplicate titles remain distinct. This avoids a second mapping layer or backend deployment. Fetching via teacherStudent and joining to CSV would require additional calls and risk mismatches. Changing filters invalidates results; stale asynchronous responses must not restore them. Logout/session expiry clears cached export data.
