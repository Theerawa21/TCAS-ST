# TCAS level values

Goal: level accepts only blank, school, regional, national, international. Regional includes province, district and region. User confirmed level only; no Excel changes.

Approach: remove district from forms, guides, backend validation and Sheets validation. Map existing district to regional during edit and CSV serialization without rewriting stored records. Lowercase/trim historical CSV level values and reject unknown values with a clear error rather than silently dropping data. Keep CSV column order and all other fields unchanged. Normalize in the browser too so existing deployed Apps Script is compatible.

- [x] Reproduce six missing behaviors with failing tests.
- [x] Update app.js options, legacy selection and guides; backend export/validation; teacher CSV normalization and selected-download error handling; bump cache versions.
- [x] Run full Node suite (26 passed), JavaScript syntax checks and whitespace check. Independent review found historical casing loss on edit and falsy backend inputs; reproduced both failures and fixed them. Unknown historical options remain visible until explicitly corrected.
- [ ] Publish feature branch and PR. Existing authorization to publish continues from this website task. Verify Pages serves the updated scripts. Document separately that strict server validation requires Apps Script deployment.
