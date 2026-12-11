# Teacher export selection Implementation Plan

> **For agentic workers:** Use superpowers:executing-plans to implement this plan.

**Goal:** Search an individual student's records and export only checked rows.

**Architecture:** Reuse authenticated teacherExport results without backend changes. Keep result rows and selected indexes in teacher.js; render a safe title/date preview under export filters.

**Tech Stack:** Vanilla JavaScript, HTML/CSS, Node test runner.

**Spec:** ../specs/2026-12-11-teacher-export-selection-design.md

## Global Constraints

Preserve CSV headers, leading zeros and current bulk export. Never display citizen IDs in preview.

## Review Focus

Stale searches after filter changes; duplicate titles; empty selection; session expiry/logout; no matching rows.

### Task 1: Search, selection and CSV export

**Files:** teacher.js, teacher.css, index.html, tests/teacher-export-selection.test.cjs, README.md.

**Interfaces:** existing teacherExport returns headers/rows/type/student_id/grade/room/date_from/date_to. Search stores exactly these rows; downloadTeacherCsv receives only checked rows.

- [x] Add behavior tests running teacher.js in a VM with browser boundaries stubbed; cover search, no automatic download, subset/all/none, duplicates, validation, filter invalidation, stale responses and session cleanup.
- [x] Run `node --test tests/*.test.cjs`; seven new feature tests failed before implementation.
- [x] Implement search and row selection, safe preview, responsive controls, invalidation and individual export guard. Keep empty-ID bulk behavior.
- [x] Run all 18 tests, syntax check and whitespace check. Verify actual CSV Blob BOM, headers, quoting and selected rows with synthetic data.
- [x] Independent code review: fixed stale error/session and programmatic filter invalidation findings, both reproduced RED then GREEN.
- [ ] Rendered desktop/mobile UI and live Apps Script end-to-end: blocked by localhost connectivity timeout; file navigation is disallowed by browser policy. No real student data or credentials used.

Pre-flight: single task, no shared interfaces.

Final review: independent reviewer inspected feature and tests. Both findings fixed with regression tests; complete suite 18/18. Browser visual verification remains outstanding before production deployment.
