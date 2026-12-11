
/**
 * TCAS Portfolio Backend
 * Student records + Teacher dashboard + Evidence images
 *
 * IMPORTANT:
 * Run setupSheets() manually once after installing/updating this code.
 * Normal web requests DO NOT run setupSheets_() to avoid timeout.
 */
const DATA_SPREADSHEET_ID = '1seV4fk00kr62MiWd9i6IxjHqVZaTLQinZmb7MDXDzc4';
const STUDENT_SPREADSHEET_ID = DATA_SPREADSHEET_ID;
const STUDENT_SHEET_NAME = 'students';
const EVIDENCE_FOLDER_ID = '1BPExo71uPO1WPc1L1GP3mlK1TDDZx2Kb';
const ATTACHMENT_SHEET = 'attachments';
const REVIEW_SHEET = 'reviews';
const DASHBOARD_CACHE_SECONDS = 90;
const STUDENT_CACHE_SECONDS = 600;
const STUDENT_RECORD_CACHE_SECONDS = 120;
const STUDENT_HEADER_CACHE_SECONDS = 21600;
const ENTRY_ID_HEADER = 'entry_id';
const DATA_CACHE_VERSION = 'v3';
const DEFAULT_SESSION_SECONDS = 21600; // 6 ชั่วโมง
const DEFAULT_LOGIN_MAX_ATTEMPTS = 5;
const DEFAULT_LOGIN_LOCK_SECONDS = 900; // 15 นาที
const DEFAULT_ALLOWED_ORIGIN = 'https://theerawa21.github.io';
const PORTFOLIO_APP_URL = 'https://theerawa21.github.io/TCAS-ST/';
const SCHOOL_NAME = 'โรงเรียนเซนต์เทเรซา';

const CONFIG = {
  activity: {sheet:'activities', headers:['citizen_id','title','first_name','last_name','program_title','exp_name','description','date','end_date','year','level','hours','fee']},
  prize: {sheet:'prizes', headers:['citizen_id','title','first_name','last_name','program_title','prize_name','description','date','end_date','year','level','hours','fee']},
  project: {sheet:'projects', headers:['citizen_id','title','first_name','last_name','project_title','project_type','description','date','end_date','year','level','hours','fee']},
  course: {sheet:'certs-courses', headers:['citizen_id','title','first_name','last_name','course_name','course_level','description','issue_date','expired_date','score','year','category','level','hours','fee','reflection']}
};

// Exact TCAS CSV layouts supplied by the school. Keep order stable for imports.
const EXPORT_HEADERS = {
  activity:['citizen_id','title','first_name','last_name','program_title','exp_name','description','date','end_date','year','level','hours','fee'],
  prize:['citizen_id','title','first_name','last_name','program_title','prize_name','description','date','end_date','year','level','hours','fee'],
  project:['citizen_id','title','first_name','last_name','project_title','project_type','description','date','end_date','year','level','hours','fee'],
  course:['citizen_id','title','first_name','last_name','course_name','course_level','description','issue_date','expired_date','score','year','category','level','hours','fee']
};

const LEVELS = ['', 'school', 'regional', 'national', 'international'];
function exportLevel_(value) {
  const raw = String(value == null ? '' : value).trim().toLowerCase();
  const level = raw === 'district' ? 'regional' : raw;
  if (!LEVELS.includes(level)) throw new Error('ค่า level ไม่รองรับ: ' + raw + ' กรุณาแก้ระดับผลงานก่อนส่งออก');
  return level;
}
const ATT_HEADERS = ['attachment_id','entry_id','citizen_id','student_id','class_room','type','file_id','file_name','mime_type','drive_url','created_at'];
const REVIEW_HEADERS = ['review_id','entry_id','citizen_id','student_id','type','feedback','due_date','status','created_at','updated_at','resubmitted_at','request_id'];

/* ========================= WEB APP ========================= */
function doGet(e) {
  try {
    const p = (e && e.parameter) || {};
    const action = String(p.action || '').trim();
    let result;

    if (action === 'lookup' || action === 'records') result = {ok:false, message:'กรุณาเข้าสู่ระบบด้วยรหัสนักเรียนและเลขท้ายบัตรประชาชน 4 หลัก'};
    else if (action === 'health') result = {ok:true, message:'TCAS API พร้อมใช้งาน', time:new Date().toISOString()};
    else result = {ok:true, message:'TCAS API พร้อมใช้งาน'};

    return jsonp_(result, p.callback);
  } catch (err) {
    return jsonp_({ok:false, message:safeError_(err)}, e && e.parameter ? e.parameter.callback : '');
  }
}

function doPost(e) {
  let token = '';
  try {
    const p = (e && e.parameter) || {};
    const action = String(p.action || '').trim();
    const payload = JSON.parse(p.payload || '{}');
    token = String(payload._token || '');
    requireAllowedOrigin_(p.origin);
    let result;

    if (action === 'studentLogin') result = studentLogin_(payload.student_id, payload.citizen_last4);
    else if (action === 'studentEmail') result = updateStudentEmail_(payload.student_token, payload.email);
    else if (action === 'studentRecords') result = recordsResponse_(payload.student_token);
    else if (action === 'studentLogout') result = studentLogout_(payload.student_token);
    else if (action === 'save') result = saveRecord_(payload);
    else if (action === 'update') result = updateRecord_(payload);
    else if (action === 'delete') result = deleteRecord_(payload);
    else if (action === 'teacherLogin') result = teacherLogin_(payload.teacher_code);
    else if (action === 'teacherDashboard') result = teacherDashboardResponse_(payload.teacher_token, payload.force_refresh);
    else if (action === 'teacherStudent') result = teacherStudentResponse_(payload.teacher_token, payload.student_id);
    else if (action === 'teacherExport') result = teacherExportResponse_(payload.teacher_token, payload.grade, payload.type, payload.room, payload.date_from, payload.date_to, payload.student_id);
    else if (action === 'teacherReview') result = teacherReviewResponse_(payload.teacher_token, payload);
    else if (action === 'teacherLogout') result = teacherLogout_(payload.teacher_token);
    else throw new Error('คำสั่งไม่ถูกต้อง');

    return postMessageOutput_({ok:true, token:token, result:result});
  } catch (err) {
    return postMessageOutput_({ok:false, token:token, message:safeError_(err)});
  }
}

/* ========================= STUDENTS ========================= */
function studentLogin_(id, citizenLast4) {
  id = normalizeDigits_(id);
  citizenLast4 = normalizeDigits_(citizenLast4);
  if (!id) throw new Error('กรุณากรอกรหัสนักเรียน');
  if (!/^\d{4}$/.test(citizenLast4)) throw new Error('กรุณากรอกเลขท้ายบัตรประชาชน 4 หลัก');

  const rateKey = 'student:' + secureKey_(id);
  requireLoginAllowed_(rateKey);
  const s = lookupStudent_(id);
  const expectedLast4 = s ? normalizeDigits_(s.citizen_id).slice(-4) : '----';
  if (!s || (s.status && s.status !== 'กำลังศึกษาอยู่') || !secureEqual_(citizenLast4, expectedLast4)) {
    const rate = recordLoginFailure_(rateKey);
    throwLoginFailure_(rate, 'รหัสนักเรียนหรือเลขท้ายบัตรประชาชนไม่ถูกต้อง');
  }

  clearLoginFailures_(rateKey);
  const token = createSessionToken_('student', {student_id:s.student_id}, sessionSeconds_('STUDENT_SESSION_SECONDS'));
  return {
    student_token:token,
    student:publicStudent_(s),
    records:getStudentRecords_(s).map(publicRecord_),
    expires_in:sessionSeconds_('STUDENT_SESSION_SECONDS')
  };
}

function recordsResponse_(studentToken) {
  const s = requireStudentSession_(studentToken);
  return {ok:true, student:publicStudent_(s), records:getStudentRecords_(s).map(publicRecord_)};
}

function studentLogout_(studentToken) {
  removeSession_('student', studentToken);
  return {success:true};
}

function updateStudentEmail_(studentToken, email) {
  const student = requireStudentSession_(studentToken);
  email = normalizeStudentEmail_(email);
  const emailChanged = String(student.email || '').trim().toLowerCase() !== email;

  if (emailChanged) {
    const sh = studentSheet_();
    const headers = studentHeaderMap_(sh);
    const idColumn = requiredStudentColumn_(headers, 'student_id');
    const emailColumn = requiredStudentColumn_(headers, 'email');
    const last = sh.getLastRow();
    if (last < 2) throw new Error('ไม่พบข้อมูลนักเรียน');

    const found = sh.getRange(2, idColumn, last - 1, 1).createTextFinder(student.student_id).matchEntireCell(true).findNext();
    if (!found) throw new Error('ไม่พบข้อมูลนักเรียน');

    const lock = LockService.getScriptLock();
    lock.waitLock(15000);
    try {
      sh.getRange(found.getRow(), emailColumn).setNumberFormat('@').setValue(email);
    } finally {
      lock.releaseLock();
    }

    student.email = email;
    clearStudentCache_(student.student_id);
  }

  return {
    success:true,
    email_updated:emailChanged,
    student:publicStudent_(student),
    records:getStudentRecords_(student).map(publicRecord_)
  };
}

function normalizeStudentEmail_(email) {
  const value = String(email || '').trim().toLowerCase();
  if (!value) throw new Error('กรุณากรอกอีเมลสำหรับรับแจ้งผล');
  if (value.length > 254 || !isValidEmail_(value)) throw new Error('รูปแบบอีเมลไม่ถูกต้อง กรุณาตรวจสอบอีกครั้ง');
  return value;
}

function studentSheet_() {
  const sh = SpreadsheetApp.openById(DATA_SPREADSHEET_ID).getSheetByName(STUDENT_SHEET_NAME);
  if (!sh) throw new Error('ไม่พบชีต ' + STUDENT_SHEET_NAME);
  return sh;
}

function studentHeaderMap_(sh) {
  const cache = CacheService.getScriptCache();
  const cacheKey = 'student-headers:' + DATA_CACHE_VERSION;
  const cached = cache.get(cacheKey);
  if (cached) {
    try { return JSON.parse(cached); } catch (_) {}
  }
  const width = Math.max(sh.getLastColumn(), 1);
  const values = sh.getRange(1, 1, 1, width).getDisplayValues()[0];
  const map = {};
  values.forEach((value, index) => {
    const key = String(value || '').trim().toLowerCase();
    if (key) map[key] = index + 1;
  });
  try { cache.put(cacheKey, JSON.stringify(map), STUDENT_HEADER_CACHE_SECONDS); } catch (_) {}
  return map;
}

function requiredStudentColumn_(headers, name) {
  const column = Number(headers[String(name).toLowerCase()] || 0);
  if (!column) throw new Error('ไม่พบคอลัมน์ ' + name + ' ในชีต ' + STUDENT_SHEET_NAME);
  return column;
}

function studentFromRow_(row, headers) {
  const read = name => {
    const column = Number(headers[String(name).toLowerCase()] || 0);
    return column ? String(row[column - 1] || '').trim() : '';
  };
  return {
    citizen_id:read('citizen_id'),
    student_id:read('student_id'),
    class_room:read('class_room'),
    title:read('title'),
    first_name:read('first_name'),
    last_name:read('last_name'),
    status:read('status'),
    email:read('email')
  };
}

function lookupStudent_(id) {
  id = normalizeDigits_(id);
  if (!id) return null;

  const cache = CacheService.getScriptCache();
  const cacheKey = studentCacheKey_(id);
  const cached = cache.get(cacheKey);
  if (cached) {
    try { return JSON.parse(cached); } catch (_) {}
  }

  const sh = studentSheet_();
  const headers = studentHeaderMap_(sh);
  const idColumn = requiredStudentColumn_(headers, 'student_id');
  requiredStudentColumn_(headers, 'citizen_id');
  const last = sh.getLastRow();
  if (last < 2) return null;

  const found = sh.getRange(2, idColumn, last - 1, 1).createTextFinder(id).matchEntireCell(true).findNext();
  if (!found) return null;
  const row = sh.getRange(found.getRow(), 1, 1, sh.getLastColumn()).getDisplayValues()[0];
  const student = studentFromRow_(row, headers);
  try { cache.put(cacheKey, JSON.stringify(student), STUDENT_CACHE_SECONDS); } catch (_) {}
  return student;
}

function studentCacheKey_(studentId) {
  return 'student:' + DATA_CACHE_VERSION + ':' + secureKey_(studentId);
}

function studentRecordCacheKey_(citizenId) {
  return 'student-records:' + DATA_CACHE_VERSION + ':' + secureKey_(citizenId);
}

function clearStudentCache_(studentId) {
  if (!studentId) return;
  CacheService.getScriptCache().remove(studentCacheKey_(studentId));
}

function clearStudentRecordCache_(student) {
  if (!student || !student.citizen_id) return;
  CacheService.getScriptCache().remove(studentRecordCacheKey_(student.citizen_id));
}

function publicStudent_(s) {
  return {student_id:s.student_id, class_room:s.class_room, title:s.title, first_name:s.first_name, last_name:s.last_name, email:String(s.email || '').trim()};
}

function teacherPublicStudent_(s) {
  return {student_id:s.student_id, class_room:s.class_room, title:s.title, first_name:s.first_name, last_name:s.last_name};
}

function mustStudent_(id) {
  const s = lookupStudent_(id);
  if (!s) throw new Error('ไม่พบข้อมูลนักเรียน');
  if (s.status && s.status !== 'กำลังศึกษาอยู่') throw new Error('สถานะนักเรียนไม่ถูกต้อง');
  return s;
}

function requireStudentSession_(token) {
  const data = requireSession_('student', token, 'เซสชันนักเรียนหมดอายุ กรุณาเข้าสู่ระบบใหม่');
  return mustStudent_(data.student_id);
}

/* ========================= RECORDS ========================= */
function getStudentRecords_(student) {
  const cache = CacheService.getScriptCache();
  const cacheKey = studentRecordCacheKey_(student.citizen_id);
  const cached = cache.get(cacheKey);
  if (cached) {
    try { return JSON.parse(cached); } catch (_) {}
  }

  const ss = SpreadsheetApp.openById(DATA_SPREADSHEET_ID);
  const out = [];

  Object.keys(CONFIG).forEach(type => {
    const cfg = CONFIG[type];
    const sh = ss.getSheetByName(cfg.sheet);
    if (!sh || sh.getLastRow() < 2) return;

    const entryIdColumn = recordEntryIdColumn_(sh, cfg, false);
    const width = Math.max(cfg.headers.length, entryIdColumn || 0);
    matchingRows_(sh, 1, student.citizen_id, width).forEach(match => {
      const r = match.values;
      let entryId = entryIdColumn ? String(r[entryIdColumn - 1] || '').trim() : '';
      if (!entryId) entryId = String(sh.getRange(match.row, 1).getNote() || '').trim();
      if (!entryId) {
        entryId = Utilities.getUuid();
        sh.getRange(match.row, 1).setNote(entryId);
      }
      const item = {type:type, entry_id:entryId};
      cfg.headers.forEach((h, j) => item[h] = r[j] || '');
      out.push(item);
    });
  });

  const attachmentMap = getAttachmentMap_(student.citizen_id, ss);
  const reviewMap = getReviewMap_(student.citizen_id, ss);
  out.forEach(r => {
    r.attachments = attachmentMap[r.entry_id] || [];
    r.review = reviewMap[r.entry_id] || null;
  });
  try { cache.put(cacheKey, JSON.stringify(out), STUDENT_RECORD_CACHE_SECONDS); } catch (_) {}
  return out;
}

function matchingRows_(sh, column, value, width) {
  const last = sh.getLastRow();
  if (last < 2 || !String(value || '').trim()) return [];
  const found = sh.getRange(2, column, last - 1, 1)
    .createTextFinder(String(value))
    .matchEntireCell(true)
    .useRegularExpression(false)
    .findAll();
  return found.map(cell => {
    const row = cell.getRow();
    return {row:row, values:sh.getRange(row, 1, 1, width).getDisplayValues()[0]};
  });
}

function recordEntryIdColumn_(sh, cfg, createIfMissing) {
  const column = cfg.headers.length + 1;
  if (sh.getMaxColumns() < column && createIfMissing) {
    sh.insertColumnsAfter(sh.getMaxColumns(), column - sh.getMaxColumns());
  }
  if (sh.getMaxColumns() < column) return 0;
  const current = String(sh.getRange(1, column).getDisplayValue() || '').trim().toLowerCase();
  if (current === ENTRY_ID_HEADER) return column;
  if (!createIfMissing) return 0;
  sh.getRange(1, column).setValue(ENTRY_ID_HEADER);
  return column;
}

function normalizedRequestId_(value) {
  const requestId = String(value || '').trim();
  return /^[A-Za-z0-9_-]{16,128}$/.test(requestId) ? requestId : '';
}

function requestNote_(requestId) {
  return requestId ? 'request_id:' + requestId : '';
}

function completedRequestEntry_(sh, cfg, student, requestId) {
  if (!requestId || sh.getLastRow() < 2) return '';
  const entryIdColumn = recordEntryIdColumn_(sh, cfg, false);
  if (!entryIdColumn) return '';

  const count = sh.getLastRow() - 1;
  const notes = sh.getRange(2, entryIdColumn, count, 1).getNotes();
  const entryIds = sh.getRange(2, entryIdColumn, count, 1).getDisplayValues();
  const citizens = sh.getRange(2, 1, count, 1).getDisplayValues();
  const wanted = requestNote_(requestId);

  for (let i = 0; i < count; i++) {
    if (notes[i][0] === wanted && String(citizens[i][0]) === student.citizen_id) {
      return String(entryIds[i][0] || '');
    }
  }
  return '';
}

function markRequestCompleted_(sh, row, entryIdColumn, requestId) {
  if (requestId) sh.getRange(row, entryIdColumn).setNote(requestNote_(requestId));
}

function saveRecord_(p) {
  const student = requireStudentSession_(p.student_token);
  const type = mustType_(p.type);
  const cfg = CONFIG[type];
  const requestId = normalizedRequestId_(p.request_id);
  validate_(type, p);

  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const sh = SpreadsheetApp.openById(DATA_SPREADSHEET_ID).getSheetByName(cfg.sheet);
    if (!sh) throw new Error('ไม่พบชีต ' + cfg.sheet + ' กรุณารัน setupSheets() ก่อน');

    const completedEntryId = completedRequestEntry_(sh, cfg, student, requestId);
    if (completedEntryId) return {entry_id:completedEntryId, attachments:[], duplicate:true};

    const target = Math.max(sh.getLastRow() + 1, 2);
    const entryId = Utilities.getUuid();
    const entryIdColumn = recordEntryIdColumn_(sh, cfg, true);
    const row = studentRow_(student, cfg, p).concat([entryId]);
    sh.getRange(target, 1, 1, entryIdColumn).setValues([row]).setVerticalAlignment('top').setWrap(true);
    sh.getRange(target, 1).setNumberFormat('@');
    sh.getRange(target, entryIdColumn).setNumberFormat('@');

    const attachments = uploadEvidence_(student, type, entryId, String(p.year || ''), p.images || []);
    markRequestCompleted_(sh, target, entryIdColumn, requestId);
    clearStudentRecordCache_(student);
    clearTeacherDashboardCache_();
    return {entry_id:entryId, attachments:attachments, duplicate:false};
  } finally {
    lock.releaseLock();
  }
}

function updateRecord_(p) {
  const student = requireStudentSession_(p.student_token);
  const type = mustType_(p.type);
  const cfg = CONFIG[type];
  const requestId = normalizedRequestId_(p.request_id);
  validate_(type, p);
  const entryId = String(p.entry_id || '');
  if (!entryId) throw new Error('ไม่พบรหัสรายการ');

  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const sh = SpreadsheetApp.openById(DATA_SPREADSHEET_ID).getSheetByName(cfg.sheet);
    if (!sh) throw new Error('ไม่พบชีต ' + cfg.sheet);

    const completedEntryId = completedRequestEntry_(sh, cfg, student, requestId);
    if (completedEntryId) return {entry_id:completedEntryId, attachments:[], duplicate:true};

    const row = findEntryRow_(sh, entryId, cfg);
    if (!row) throw new Error('ไม่พบรายการที่ต้องการแก้ไข');
    if (String(sh.getRange(row, 1).getDisplayValue()) !== student.citizen_id) throw new Error('ไม่มีสิทธิ์แก้ไขรายการนี้');

    const entryIdColumn = recordEntryIdColumn_(sh, cfg, true);
    sh.getRange(row, 1, 1, entryIdColumn).setValues([studentRow_(student, cfg, p).concat([entryId])]).setVerticalAlignment('top').setWrap(true);
    sh.getRange(row, 1).setNumberFormat('@');
    sh.getRange(row, entryIdColumn).setNumberFormat('@');
    const attachments = uploadEvidence_(student, type, entryId, String(p.year || ''), p.images || []);
    markReviewResubmitted_(entryId, student.citizen_id);
    markRequestCompleted_(sh, row, entryIdColumn, requestId);
    clearStudentRecordCache_(student);
    clearTeacherDashboardCache_();
    return {entry_id:entryId, attachments:attachments, duplicate:false};
  } finally {
    lock.releaseLock();
  }
}

function deleteRecord_(p) {
  const student = requireStudentSession_(p.student_token);
  const entryId = String(p.entry_id || '');
  if (!entryId) throw new Error('ไม่พบรหัสรายการ');

  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const ss = SpreadsheetApp.openById(DATA_SPREADSHEET_ID);
    for (const type of Object.keys(CONFIG)) {
      const sh = ss.getSheetByName(CONFIG[type].sheet);
      if (!sh) continue;
      const row = findEntryRow_(sh, entryId, CONFIG[type]);
      if (!row) continue;
      if (String(sh.getRange(row, 1).getDisplayValue()) !== student.citizen_id) throw new Error('ไม่มีสิทธิ์ลบรายการนี้');
      deleteAttachmentsForEntry_(entryId, student.citizen_id);
      deleteReviewForEntry_(entryId, student.citizen_id);
      sh.deleteRow(row);
      clearStudentRecordCache_(student);
      clearTeacherDashboardCache_();
      return {entry_id:entryId};
    }
    throw new Error('ไม่พบรายการที่ต้องการลบ');
  } finally {
    lock.releaseLock();
  }
}

function findEntryRow_(sh, entryId, cfg) {
  const last = sh.getLastRow();
  if (last < 2) return 0;
  const entryIdColumn = recordEntryIdColumn_(sh, cfg, false);
  if (entryIdColumn) {
    const found = sh.getRange(2, entryIdColumn, last - 1, 1)
      .createTextFinder(String(entryId))
      .matchEntireCell(true)
      .useRegularExpression(false)
      .findNext();
    if (found) return found.getRow();
  }
  const notes = sh.getRange(2, 1, last - 1, 1).getNotes();
  for (let i = 0; i < notes.length; i++) if (notes[i][0] === entryId) return i + 2;
  return 0;
}

function studentRow_(s, cfg, p) {
  const src = Object.assign({}, p, {citizen_id:s.citizen_id, title:s.title, first_name:s.first_name, last_name:s.last_name});
  if (cfg.sheet === 'certs-courses' && !String(src.expired_date || '').trim()) src.expired_date = '0';
  return cfg.headers.map(h => normalize_(src[h]));
}

function mustType_(type) {
  const value = String(type || '');
  if (!CONFIG[value]) throw new Error('ประเภทข้อมูลไม่ถูกต้อง');
  return value;
}

function validate_(type, p) {
  if (!String(p.year || '').trim()) throw new Error('กรุณาระบุปีการศึกษา');
  if (!LEVELS.includes(p.level == null ? '' : String(p.level))) throw new Error('ระดับข้อมูลไม่ถูกต้อง');
  if (type === 'activity' && (!p.program_title || !p.exp_name || !p.date)) throw new Error('กรุณากรอกชื่อกิจกรรม บทบาท และวันที่เริ่ม');
  if (type === 'prize' && (!p.program_title || !p.prize_name || !p.date)) throw new Error('กรุณากรอกชื่อการแข่งขัน รางวัล และวันที่');
  if (type === 'project' && (!p.project_title || !p.project_type || !p.date)) throw new Error('กรุณากรอกชื่อโครงงาน ประเภท และวันที่เริ่ม');
  if (type === 'course' && (!p.course_name || !p.issue_date)) throw new Error('กรุณากรอกชื่อหลักสูตรและวันที่ออกใบรับรอง');
}

/* ========================= EVIDENCE IMAGES ========================= */
function isValidEmail_(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(email || '').trim());
}

function uploadEvidence_(s, type, entryId, year, images) {
  if (!Array.isArray(images) || !images.length) return [];
  if (images.length > 4) throw new Error('แนบภาพได้ไม่เกิน 4 ภาพต่อครั้ง');

  const root = DriveApp.getFolderById(EVIDENCE_FOLDER_ID);
  const yearFolder = getOrCreateFolder_(root, safeFolder_(year || 'ไม่ระบุปี'));
  const roomFolder = getOrCreateFolder_(yearFolder, safeFolder_(s.class_room || 'ไม่ระบุห้อง'));
  const studentFolder = getOrCreateFolder_(roomFolder, safeFolder_(s.student_id + '_' + s.first_name + '_' + s.last_name));
  const typeFolder = getOrCreateFolder_(studentFolder, type);
  const sh = SpreadsheetApp.openById(DATA_SPREADSHEET_ID).getSheetByName(ATTACHMENT_SHEET);
  if (!sh) throw new Error('ไม่พบชีต attachments กรุณารัน setupSheets() ก่อน');

  const now = Utilities.formatDate(new Date(), 'Asia/Bangkok', 'yyyy-MM-dd HH:mm:ss');
  const rows = [];
  const result = [];

  images.forEach((image, index) => {
    const data = String(image && image.data || '');
    const match = data.match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=\s]+)$/i);
    if (!match) throw new Error('ไฟล์ภาพลำดับที่ ' + (index + 1) + ' ไม่ถูกต้อง');
    const bytes = Utilities.base64Decode(match[2].replace(/\s/g, ''));
    if (!bytes.length || bytes.length > 3 * 1024 * 1024) throw new Error('ภาพลำดับที่ ' + (index + 1) + ' มีขนาดใหญ่เกิน 3 MB');

    const mime = match[1].toLowerCase();
    const ext = mime === 'image/png' ? '.png' : mime === 'image/webp' ? '.webp' : '.jpg';
    const original = String(image.name || ('evidence_' + (index + 1))).replace(/\.[^.]+$/, '');
    const fileName = safeFolder_(entryId.slice(0, 8) + '_' + (index + 1) + '_' + original) + ext;
    const file = typeFolder.createFile(Utilities.newBlob(bytes, mime, fileName));
    try { file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); } catch (_) {}

    const attachmentId = Utilities.getUuid();
    const driveUrl = 'https://drive.google.com/file/d/' + file.getId() + '/view';
    rows.push([attachmentId, entryId, s.citizen_id, s.student_id, s.class_room, type, file.getId(), fileName, mime, driveUrl, now]);
    result.push({attachment_id:attachmentId, file_id:file.getId(), file_name:fileName, mime_type:mime, drive_url:driveUrl, created_at:now});
  });

  if (rows.length) sh.getRange(sh.getLastRow() + 1, 1, rows.length, ATT_HEADERS.length).setValues(rows);
  return result;
}

function getOrCreateFolder_(parent, name) {
  const folders = parent.getFoldersByName(name);
  return folders.hasNext() ? folders.next() : parent.createFolder(name);
}

function safeFolder_(value) {
  const cleaned = String(value || '').trim().replace(/[\\/:*?"<>|#%{}[\]]+/g, '_').replace(/\s+/g, ' ').slice(0, 100);
  return cleaned || 'ไม่ระบุ';
}

function getAttachmentMap_(citizenId, ss) {
  ss = ss || SpreadsheetApp.openById(DATA_SPREADSHEET_ID);
  const sh = ss.getSheetByName(ATTACHMENT_SHEET);
  const map = {};
  if (!sh || sh.getLastRow() < 2) return map;
  matchingRows_(sh, 3, citizenId, ATT_HEADERS.length).forEach(match => {
    const row = match.values;
    const entryId = String(row[1] || '').trim();
    if (!entryId) return;
    if (!map[entryId]) map[entryId] = [];
    map[entryId].push({
      attachment_id:String(row[0] || ''),
      file_id:String(row[6] || ''),
      file_name:String(row[7] || ''),
      mime_type:String(row[8] || ''),
      drive_url:String(row[9] || ''),
      created_at:String(row[10] || '')
    });
  });
  return map;
}

function deleteAttachmentsForEntry_(entryId, citizenId) {
  const sh = SpreadsheetApp.openById(DATA_SPREADSHEET_ID).getSheetByName(ATTACHMENT_SHEET);
  if (!sh || sh.getLastRow() < 2) return;
  const rows = sh.getRange(2, 1, sh.getLastRow() - 1, ATT_HEADERS.length).getDisplayValues();
  for (let i = rows.length - 1; i >= 0; i--) {
    if (String(rows[i][1]) !== entryId || String(rows[i][2]) !== citizenId) continue;
    try { if (rows[i][6]) DriveApp.getFileById(rows[i][6]).setTrashed(true); } catch (_) {}
    sh.deleteRow(i + 2);
  }
}

function getReviewMap_(citizenId, ss) {
  ss = ss || SpreadsheetApp.openById(DATA_SPREADSHEET_ID);
  const sh = ss.getSheetByName(REVIEW_SHEET);
  const map = {};
  if (!sh || sh.getLastRow() < 2) return map;
  matchingRows_(sh, 3, citizenId, REVIEW_HEADERS.length).forEach(match => {
    const row = match.values;
    const entryId = String(row[1] || '').trim();
    if (!entryId) return;
    map[entryId] = reviewFromRow_(row);
  });
  return map;
}

function reviewFromRow_(row) {
  return {
    review_id:String(row[0] || ''),
    entry_id:String(row[1] || ''),
    type:String(row[4] || ''),
    feedback:String(row[5] || ''),
    due_date:String(row[6] || ''),
    status:String(row[7] || ''),
    created_at:String(row[8] || ''),
    updated_at:String(row[9] || ''),
    resubmitted_at:String(row[10] || '')
  };
}

function deleteReviewForEntry_(entryId, citizenId) {
  const sh = SpreadsheetApp.openById(DATA_SPREADSHEET_ID).getSheetByName(REVIEW_SHEET);
  if (!sh || sh.getLastRow() < 2) return;
  const rows = sh.getRange(2, 1, sh.getLastRow() - 1, REVIEW_HEADERS.length).getDisplayValues();
  for (let i = rows.length - 1; i >= 0; i--) {
    if (String(rows[i][1]) === entryId && String(rows[i][2]) === citizenId) sh.deleteRow(i + 2);
  }
}

function markReviewResubmitted_(entryId, citizenId) {
  const sh = SpreadsheetApp.openById(DATA_SPREADSHEET_ID).getSheetByName(REVIEW_SHEET);
  if (!sh || sh.getLastRow() < 2) return;
  const rows = sh.getRange(2, 1, sh.getLastRow() - 1, REVIEW_HEADERS.length).getDisplayValues();
  const now = Utilities.formatDate(new Date(), 'Asia/Bangkok', 'yyyy-MM-dd HH:mm:ss');
  for (let i = rows.length - 1; i >= 0; i--) {
    if (String(rows[i][1]) !== entryId || String(rows[i][2]) !== citizenId) continue;
    if (String(rows[i][7]) === 'needs_revision') {
      sh.getRange(i + 2, 8).setValue('resubmitted');
      sh.getRange(i + 2, 10).setValue(now);
      sh.getRange(i + 2, 11).setValue(now);
    }
    return;
  }
}

function teacherLogin_(teacherCode) {
  const expected = scriptProperty_('TEACHER_CODE');
  if (!isValidTeacherCode_(expected)) throw new Error('ยังไม่ได้ตั้งค่า TEACHER_CODE เป็นรหัสอย่างน้อย 8 ตัวอักษรใน Script Properties');
  teacherCode = String(teacherCode || '').trim();
  const rateKey = 'teacher:' + secureKey_('main');
  requireLoginAllowed_(rateKey);
  if (!secureEqual_(teacherCode, expected)) {
    const rate = recordLoginFailure_(rateKey);
    throwLoginFailure_(rate, 'รหัสครูไม่ถูกต้อง');
  }

  clearLoginFailures_(rateKey);
  const seconds = sessionSeconds_('TEACHER_SESSION_SECONDS');
  const token = createSessionToken_('teacher', {role:'teacher'}, seconds);
  return {teacher_token:token, expires_in:seconds, dashboard:teacherDashboardResponse_(token, false)};
}

function teacherLogout_(teacherToken) {
  removeSession_('teacher', teacherToken);
  return {success:true};
}

function requireTeacherSession_(teacherToken) {
  return requireSession_('teacher', teacherToken, 'เซสชันครูหมดอายุ กรุณาเข้าสู่ระบบใหม่');
}

function teacherDashboardResponse_(teacherToken, forceRefresh) {
  requireTeacherSession_(teacherToken);
  const cache = CacheService.getScriptCache();
  const key = 'teacher-dashboard-v2';
  if (String(forceRefresh || '') === '1' || forceRefresh === true) cache.remove(key);
  const cached = cache.get(key);
  if (cached) {
    try { return JSON.parse(cached); } catch (_) {}
  }
  const data = teacherDashboardData_();
  try { cache.put(key, JSON.stringify(data), DASHBOARD_CACHE_SECONDS); } catch (_) {}
  return data;
}

function clearTeacherDashboardCache_() {
  CacheService.getScriptCache().remove('teacher-dashboard-v2');
}

function teacherStudentResponse_(teacherToken, studentId) {
  requireTeacherSession_(teacherToken);
  const student = mustStudent_(studentId);
  return {
    student:teacherPublicStudent_(student),
    records:getStudentRecords_(student).map(publicRecord_)
  };
}

function teacherExportResponse_(teacherToken, grade, type, room, dateFrom, dateTo, studentId) {
  requireTeacherSession_(teacherToken);
  grade = String(grade || 'all').trim();
  type = String(type || '').trim();
  room = String(room || 'all').trim();
  dateFrom = String(dateFrom || '').trim();
  dateTo = String(dateTo || '').trim();
  studentId = String(studentId || '').trim();
  if (studentId && !/^\d{1,20}$/.test(studentId)) throw new Error('รหัสนักเรียนต้องเป็นตัวเลขไม่เกิน 20 หลัก');
  if (['all','ม.4','ม.5','ม.6'].indexOf(grade) === -1) throw new Error('ระดับชั้นสำหรับส่งออกไม่ถูกต้อง');
  if (!CONFIG[type] || !EXPORT_HEADERS[type]) throw new Error('กรุณาเลือกประเภทข้อมูลสำหรับส่งออก');
  if (room.length > 50) throw new Error('ชื่อห้องเรียนไม่ถูกต้อง');
  if (dateFrom && !/^\d{4}-\d{2}-\d{2}$/.test(dateFrom)) throw new Error('วันที่เริ่มต้นไม่ถูกต้อง');
  if (dateTo && !/^\d{4}-\d{2}-\d{2}$/.test(dateTo)) throw new Error('วันที่สิ้นสุดไม่ถูกต้อง');
  if (dateFrom && dateTo && dateFrom > dateTo) throw new Error('วันที่เริ่มต้นต้องไม่เกินวันที่สิ้นสุด');

  const ss = SpreadsheetApp.openById(DATA_SPREADSHEET_ID);
  const studentMap = {};
  getAllActiveStudents_(ss).forEach(student => {
    if (studentId && String(student.student_id || '').trim() !== studentId) return;
    if (grade !== 'all' && teacherGradeOf_(student.class_room) !== grade) return;
    if (room !== 'all' && String(student.class_room || '').trim() !== room) return;
    studentMap[student.citizen_id] = student;
  });

  const cfg = CONFIG[type];
  const headers = EXPORT_HEADERS[type].slice();
  const dateHeader = type === 'course' ? 'issue_date' : 'date';
  const rows = [];

  const sh = ss.getSheetByName(cfg.sheet);
  if (sh && sh.getLastRow() >= 2) {
    const values = sh.getRange(2, 1, sh.getLastRow() - 1, cfg.headers.length).getDisplayValues();
    values.forEach(source => {
      if (!studentMap[String(source[0] || '').trim()]) return;
      const record = {};
      cfg.headers.forEach((header, index) => record[header] = source[index] || '');
      const recordDate = teacherDateKey_(record[dateHeader]);
      if (dateFrom && (!recordDate || recordDate < dateFrom)) return;
      if (dateTo && (!recordDate || recordDate > dateTo)) return;
      rows.push(headers.map(header => header === 'level' ? exportLevel_(record[header]) : record[header] || ''));
    });
  }

  rows.sort((a, b) => {
    const aStudent = studentMap[String(a[0] || '').trim()] || {};
    const bStudent = studentMap[String(b[0] || '').trim()] || {};
    return String(aStudent.class_room || '').localeCompare(String(bStudent.class_room || ''), 'th') || Number(aStudent.student_id || 0) - Number(bStudent.student_id || 0);
  });
  return {
    headers:headers,
    rows:rows,
    grade:grade,
    room:room,
    type:type,
    date_from:dateFrom,
    date_to:dateTo,
    student_id:studentId,
    generated_at:Utilities.formatDate(new Date(), 'Asia/Bangkok', 'yyyy-MM-dd HH:mm:ss')
  };
}

function teacherDateKey_(value) {
  const text = String(value || '').trim();
  let match = text.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  let year, month, day;
  if (match) {
    year = Number(match[1]); month = Number(match[2]); day = Number(match[3]);
  } else {
    match = text.match(/^(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})/);
    if (!match) return '';
    day = Number(match[1]); month = Number(match[2]); year = Number(match[3]);
  }
  if (year > 2400) year -= 543;
  const date = new Date(year, month - 1, day);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return '';
  return [String(year).padStart(4, '0'), String(month).padStart(2, '0'), String(day).padStart(2, '0')].join('-');
}

function teacherGradeOf_(classRoom) {
  const match = String(classRoom || '').replace(/\s+/g, '').match(/^ม\.?(4|5|6)/);
  return match ? 'ม.' + match[1] : '';
}

function teacherReviewResponse_(teacherToken, payload) {
  requireTeacherSession_(teacherToken);
  payload = payload || {};
  const student = mustStudent_(payload.student_id);
  const entryId = String(payload.entry_id || '').trim();
  const decision = String(payload.decision || '').trim();
  const feedback = String(payload.feedback || '').trim();
  const dueDate = String(payload.due_date || '').trim();
  const expectedUpdatedAt = String(payload.expected_updated_at || '').trim();
  const requestId = String(payload.request_id || Utilities.getUuid()).trim();

  if (!entryId) throw new Error('ไม่พบรหัสรายการ');
  if (decision !== 'approved' && decision !== 'needs_revision') throw new Error('ผลการตรวจไม่ถูกต้อง');
  if (decision === 'needs_revision' && !feedback) throw new Error('กรุณาระบุข้อเสนอแนะที่นักเรียนต้องแก้ไข');
  if (decision === 'needs_revision' && !dueDate) throw new Error('กรุณากำหนดวันส่งแก้ไข');

  const record = getStudentRecords_(student).filter(item => item.entry_id === entryId)[0];
  if (!record) throw new Error('ไม่พบรายการของนักเรียนคนนี้');

  const sh = SpreadsheetApp.openById(DATA_SPREADSHEET_ID).getSheetByName(REVIEW_SHEET);
  if (!sh) throw new Error('ไม่พบชีต reviews กรุณารัน setupSheets() ก่อน');
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const rowCount = Math.max(sh.getLastRow() - 1, 0);
    const rows = rowCount ? sh.getRange(2, 1, rowCount, REVIEW_HEADERS.length).getDisplayValues() : [];
    let foundIndex = -1;
    for (let i = rows.length - 1; i >= 0; i--) {
      if (String(rows[i][1]) === entryId && String(rows[i][2]) === student.citizen_id) {
        foundIndex = i;
        break;
      }
    }

    if (foundIndex >= 0 && String(rows[foundIndex][11] || '') === requestId) {
      return {review:reviewFromRow_(rows[foundIndex]), email_message:'บันทึกผลนี้ไว้แล้ว'};
    }
    if (foundIndex >= 0 && expectedUpdatedAt && String(rows[foundIndex][9] || '') !== expectedUpdatedAt) {
      throw new Error('ข้อมูลล่าสุดเปลี่ยนแปลงแล้ว กรุณาโหลดรายการใหม่');
    }

    const now = Utilities.formatDate(new Date(), 'Asia/Bangkok', 'yyyy-MM-dd HH:mm:ss');
    const reviewId = foundIndex >= 0 ? String(rows[foundIndex][0]) : Utilities.getUuid();
    const createdAt = foundIndex >= 0 ? String(rows[foundIndex][8] || now) : now;
    const row = [reviewId, entryId, student.citizen_id, student.student_id, record.type, feedback, decision === 'needs_revision' ? dueDate : '', decision, createdAt, now, '', requestId];
    if (foundIndex >= 0) sh.getRange(foundIndex + 2, 1, 1, REVIEW_HEADERS.length).setValues([row]);
    else sh.getRange(sh.getLastRow() + 1, 1, 1, REVIEW_HEADERS.length).setValues([row]);

    clearStudentRecordCache_(student);
    clearTeacherDashboardCache_();
    const review = reviewFromRow_(row);
    return {review:review, email_message:notifyStudentReview_(student, record, review)};
  } finally {
    lock.releaseLock();
  }
}

function notifyStudentReview_(student, record, review) {
  if (!student.email || !isValidEmail_(student.email)) return 'บันทึกผลแล้ว (นักเรียนยังไม่ได้ระบุอีเมล)';
  const approved = review.status === 'approved';
  const subject = (approved ? 'ผลการตรวจผ่าน: ' : 'กรุณาแก้ไขข้อมูล: ') + recordTitleForEmail_(record);
  const lines = [
    'เรียน ' + student.title + student.first_name + ' ' + student.last_name,
    approved ? 'ครูตรวจรายการของคุณผ่านแล้ว' : 'ครูขอให้แก้ไขหรือเพิ่มเติมข้อมูลในรายการ',
    'รายการ: ' + recordTitleForEmail_(record),
    review.feedback ? 'ข้อเสนอแนะ: ' + review.feedback : '',
    review.due_date ? 'กำหนดส่งแก้ไข: ' + review.due_date : '',
    'เข้าสู่ระบบ: ' + PORTFOLIO_APP_URL
  ].filter(Boolean);
  try {
    MailApp.sendEmail({
      to:student.email,
      subject:subject,
      body:lines.join('\n'),
      name:SCHOOL_NAME
    });
    return approved ? 'บันทึกผลผ่านแล้ว และส่งอีเมลแจ้งนักเรียนแล้ว' : 'บันทึกผลไม่ผ่านและข้อเสนอแนะแล้ว ส่งอีเมลแจ้งนักเรียนให้แก้ไขแล้ว';
  } catch (err) {
    // เก็บสาเหตุจริงไว้ใน log (Executions ใน Apps Script) และแจ้งครูตรง ๆ
    // แทนที่จะกลืน error ทิ้งเงียบ ๆ เพื่อให้วินิจฉัยได้ว่าทำไมเมลไม่ส่ง
    // (เช่น เกินโควตา MailApp ต่อวัน หรือยังไม่ได้ authorize สิทธิ์ส่งเมล)
    console.error('notifyStudentReview_ sendEmail failed: ' + safeError_(err));
    const reason = safeError_(err);
    return (approved ? 'บันทึกผลผ่านแล้ว' : 'บันทึกผลไม่ผ่านและข้อเสนอแนะแล้ว') +
      ' แต่ส่งอีเมลแจ้งนักเรียนไม่สำเร็จ (' + reason + ') กรุณาตรวจสอบว่า Deploy เป็นเวอร์ชันล่าสุด และอนุญาตสิทธิ์ส่งอีเมลของสคริปต์แล้ว';
  }
}

function recordTitleForEmail_(record) {
  return String(record.program_title || record.project_title || record.course_name || 'ผลงานนักเรียน');
}

function getAllActiveStudents_(ss) {
  const sh = ss ? ss.getSheetByName(STUDENT_SHEET_NAME) : studentSheet_();
  if (!sh) throw new Error('ไม่พบชีต ' + STUDENT_SHEET_NAME);
  const headers = studentHeaderMap_(sh);
  requiredStudentColumn_(headers, 'student_id');
  requiredStudentColumn_(headers, 'citizen_id');
  const last = sh.getLastRow();
  if (last < 2) return [];
  return sh.getRange(2, 1, last - 1, sh.getLastColumn()).getDisplayValues()
    .map(row => studentFromRow_(row, headers))
    .filter(student => student.student_id && (!student.status || student.status === 'กำลังศึกษาอยู่'));
}

function buildRecordCountMap_(ss) {
  ss = ss || SpreadsheetApp.openById(DATA_SPREADSHEET_ID);
  const map = {};

  Object.keys(CONFIG).forEach(type => {
    const sh = ss.getSheetByName(CONFIG[type].sheet);
    if (!sh || sh.getLastRow() < 2) return;

    sh.getRange(2, 1, sh.getLastRow() - 1, 1).getDisplayValues().forEach(r => {
      const citizen = String(r[0] || '').trim();
      if (!citizen) return;
      if (!map[citizen]) map[citizen] = {activity:0, prize:0, project:0, course:0, total:0};
      map[citizen][type] = (map[citizen][type] || 0) + 1;
      map[citizen].total++;
    });
  });
  return map;
}

function buildReviewCountMap_(ss) {
  ss = ss || SpreadsheetApp.openById(DATA_SPREADSHEET_ID);
  const sh = ss.getSheetByName(REVIEW_SHEET);
  const map = {};
  if (!sh || sh.getLastRow() < 2) return map;
  sh.getRange(2, 1, sh.getLastRow() - 1, REVIEW_HEADERS.length).getDisplayValues().forEach(r => {
    const citizen = String(r[2] || '').trim();
    const type = String(r[4] || '').trim();
    const status = String(r[7] || '').trim();
    if (!citizen || !CONFIG[type]) return;
    if (!map[citizen]) map[citizen] = {};
    if (!map[citizen][type]) map[citizen][type] = {approved:0, needs_revision:0, resubmitted:0};
    if (status === 'approved' || status === 'needs_revision' || status === 'resubmitted') map[citizen][type][status]++;
  });
  return map;
}

function summarizeReviewCounts_(recordCounts, reviewByType, allowedTypes) {
  const summary = {pending:0, approved:0, needs_revision:0, resubmitted:0};
  Object.keys(CONFIG).forEach(type => {
    if (allowedTypes && allowedTypes.indexOf(type) === -1) return;
    const records = Number(recordCounts[type] || 0);
    const reviews = reviewByType[type] || {};
    summary.approved += Number(reviews.approved || 0);
    summary.needs_revision += Number(reviews.needs_revision || 0);
    summary.resubmitted += Number(reviews.resubmitted || 0);
    const finalized = Number(reviews.approved || 0) + Number(reviews.needs_revision || 0);
    summary.pending += Math.max(records - finalized, 0);
  });
  return summary;
}

function teacherDashboardData_() {
  const ss = SpreadsheetApp.openById(DATA_SPREADSHEET_ID);
  const students = getAllActiveStudents_(ss);
  const countMap = buildRecordCountMap_(ss);
  const reviewMap = buildReviewCountMap_(ss);

  const list = students.map(s => {
    const c = countMap[s.citizen_id] || {activity:0, prize:0, project:0, course:0, total:0};
    return {
      student_id:s.student_id,
      class_room:s.class_room,
      title:s.title,
      first_name:s.first_name,
      last_name:s.last_name,
      submitted:c.total > 0,
      total_records:c.total,
      counts:{activity:c.activity || 0, prize:c.prize || 0, project:c.project || 0, course:c.course || 0},
      review_by_type:reviewMap[s.citizen_id] || {},
      review_counts:summarizeReviewCounts_(c, reviewMap[s.citizen_id] || {})
    };
  });

  list.sort((a, b) => String(a.class_room).localeCompare(String(b.class_room), 'th') || Number(a.student_id || 0) - Number(b.student_id || 0));

  const roomMap = {};
  list.forEach(s => {
    const room = s.class_room || 'ไม่ระบุห้อง';
    if (!roomMap[room]) roomMap[room] = {class_room:room, total:0, submitted:0, not_submitted:0, records:0};
    roomMap[room].total++;
    roomMap[room].records += Number(s.total_records || 0);
    if (Number(s.total_records || 0) > 0) roomMap[room].submitted++;
    else roomMap[room].not_submitted++;
  });

  const rooms = Object.keys(roomMap).sort((a, b) => a.localeCompare(b, 'th')).map(k => roomMap[k]);
  const submitted = list.filter(s => Number(s.total_records || 0) > 0).length;
  const totalRecords = list.reduce((sum, s) => sum + Number(s.total_records || 0), 0);

  return {
    generated_at:Utilities.formatDate(new Date(), 'Asia/Bangkok', 'dd/MM/yyyy HH:mm:ss'),
    total_students:list.length,
    submitted_students:submitted,
    not_submitted_students:list.length - submitted,
    total_records:totalRecords,
    rooms:rooms,
    students:list
  };
}

function publicRecord_(record) {
  const out = {};
  Object.keys(record).forEach(key => {
    if (['citizen_id','title','first_name','last_name'].indexOf(key) !== -1) return;
    out[key] = record[key];
  });
  return out;
}

/* ========================= SETUP ========================= */
function setupSheets() {
  setupSheets_();
  return 'พร้อมใช้งาน';
}

function setupSheets_() {
  const ss = SpreadsheetApp.openById(DATA_SPREADSHEET_ID);

  Object.keys(CONFIG).forEach(type => {
    const cfg = CONFIG[type];
    let sh = ss.getSheetByName(cfg.sheet);
    if (!sh) sh = ss.insertSheet(cfg.sheet);
    const requiredColumns = cfg.headers.length + 1;
    if (sh.getMaxColumns() < requiredColumns) sh.insertColumnsAfter(sh.getMaxColumns(), requiredColumns - sh.getMaxColumns());

    const head = sh.getRange(1, 1, 1, cfg.headers.length);
    const current = head.getDisplayValues()[0];
    if (cfg.headers.some((h, i) => current[i] !== h)) head.setValues([cfg.headers]);

    const entryIdColumn = recordEntryIdColumn_(sh, cfg, true);
    migrateEntryIds_(sh, cfg, entryIdColumn);
    sh.getRange(1, 1, 1, entryIdColumn).setBackground('#17365D').setFontColor('#FFFFFF').setFontWeight('bold').setHorizontalAlignment('center').setVerticalAlignment('middle').setWrap(true);
    sh.setFrozenRows(1);
    sh.getRange('A:A').setNumberFormat('@');

    const levelColumn = cfg.headers.indexOf('level') + 1;
    if (levelColumn > 0) {
      const rule = SpreadsheetApp.newDataValidation().requireValueInList(['school','regional','national','international'], true).setAllowInvalid(false).build();
      sh.getRange(2, levelColumn, Math.max(sh.getMaxRows() - 1, 1), 1).setDataValidation(rule);
    }
  });

  let att = ss.getSheetByName(ATTACHMENT_SHEET);
  if (!att) att = ss.insertSheet(ATTACHMENT_SHEET);
  if (att.getMaxColumns() < ATT_HEADERS.length) att.insertColumnsAfter(att.getMaxColumns(), ATT_HEADERS.length - att.getMaxColumns());

  const ah = att.getRange(1, 1, 1, ATT_HEADERS.length);
  const av = ah.getDisplayValues()[0];
  if (ATT_HEADERS.some((h, i) => av[i] !== h)) ah.setValues([ATT_HEADERS]);
  ah.setBackground('#6B4F9C').setFontColor('#FFFFFF').setFontWeight('bold').setWrap(true);
  att.setFrozenRows(1);
  att.getRange('C:C').setNumberFormat('@');

  let reviews = ss.getSheetByName(REVIEW_SHEET);
  if (!reviews) reviews = ss.insertSheet(REVIEW_SHEET);
  if (reviews.getMaxColumns() < REVIEW_HEADERS.length) reviews.insertColumnsAfter(reviews.getMaxColumns(), REVIEW_HEADERS.length - reviews.getMaxColumns());
  const rh = reviews.getRange(1, 1, 1, REVIEW_HEADERS.length);
  const rv = rh.getDisplayValues()[0];
  if (REVIEW_HEADERS.some((h, i) => rv[i] !== h)) rh.setValues([REVIEW_HEADERS]);
  rh.setBackground('#A85D12').setFontColor('#FFFFFF').setFontWeight('bold').setWrap(true);
    reviews.setFrozenRows(1);
    reviews.getRange('B:D').setNumberFormat('@');
    reviews.getRange('G:G').setNumberFormat('@');
    reviews.getRange('L:L').setNumberFormat('@');
}

function migrateEntryIds_(sh, cfg, entryIdColumn) {
  const rowCount = Math.max(sh.getLastRow() - 1, 0);
  if (!rowCount) return;
  const citizens = sh.getRange(2, 1, rowCount, 1).getDisplayValues();
  const current = sh.getRange(2, entryIdColumn, rowCount, 1).getDisplayValues();
  const notes = sh.getRange(2, 1, rowCount, 1).getNotes();
  let changed = false;
  const values = current.map((row, index) => {
    let entryId = String(row[0] || '').trim();
    if (!entryId && String(citizens[index][0] || '').trim()) {
      entryId = String(notes[index][0] || '').trim() || Utilities.getUuid();
      changed = true;
    }
    return [entryId];
  });
  if (changed) sh.getRange(2, entryIdColumn, rowCount, 1).setNumberFormat('@').setValues(values);
}

/**
 * เตรียมค่าความปลอดภัยที่สร้างได้โดยไม่ต้องฝัง secret ลงใน source code
 *
 * วิธีใช้ครั้งแรก:
 * 1) ตั้ง TEACHER_CODE ใน Project Settings > Script Properties ด้วยตนเอง
 * 2) รัน setupConfig() จาก Apps Script editor
 * 3) ตรวจ Execution log แล้ว Deploy เป็น New version
 *
 * ฟังก์ชันนี้จะสร้าง SESSION_SECRET แบบสุ่มเมื่อยังไม่มี และตั้ง origin ของ
 * GitHub Pages ปัจจุบันเมื่อยังไม่มี แต่จะไม่สร้างรหัสครูเริ่มต้นที่คาดเดาได้
 */
function setupConfig() {
  return setupConfig_();
}

function setupConfig_() {
  const props = PropertiesService.getScriptProperties();
  const updates = {};
  const teacherCode = String(props.getProperty('TEACHER_CODE') || '').trim();
  const currentSecret = String(props.getProperty('SESSION_SECRET') || '').trim();
  const currentOrigin = String(props.getProperty('ALLOWED_ORIGIN') || '').trim();

  if (!currentSecret) updates.SESSION_SECRET = Utilities.getUuid() + Utilities.getUuid();
  if (!currentOrigin) updates.ALLOWED_ORIGIN = DEFAULT_ALLOWED_ORIGIN;
  if (Object.keys(updates).length) props.setProperties(updates, false);

  const errors = [];
  if (!teacherCode) errors.push('ยังไม่ได้ตั้งค่า TEACHER_CODE ใน Script Properties');
  if (teacherCode && !isValidTeacherCode_(teacherCode)) errors.push('TEACHER_CODE ต้องมีอย่างน้อย 8 ตัวอักษรและไม่เกิน 64 ตัวอักษร');
  const secret = String(props.getProperty('SESSION_SECRET') || '').trim();
  if (secret.length < 32) errors.push('SESSION_SECRET ต้องมีอย่างน้อย 32 ตัวอักษร');
  const origin = String(props.getProperty('ALLOWED_ORIGIN') || '').trim();
  if (!validAllowedOrigin_(origin)) errors.push('ALLOWED_ORIGIN ต้องเป็น HTTPS origin เช่น ' + DEFAULT_ALLOWED_ORIGIN);

  const result = {
    ok:errors.length === 0,
    teacher_code_configured:!!teacherCode,
    session_secret_configured:secret.length >= 32,
    allowed_origin:origin,
    message:errors.length ? errors.join(' | ') : 'ตั้งค่าความปลอดภัยพร้อมใช้งานแล้ว'
  };
  console.log(JSON.stringify(result));
  if (errors.length) throw new Error(result.message);
  return result;
}

/* ========================= HELPERS ========================= */
function scriptProperty_(name) {
  return String(PropertiesService.getScriptProperties().getProperty(name) || '').trim();
}

function isValidTeacherCode_(value) {
  const code = String(value || '').trim();
  return code.length >= 8 && code.length <= 64;
}

function sessionSecret_() {
  const secret = scriptProperty_('SESSION_SECRET');
  if (secret.length < 32) throw new Error('ยังไม่ได้ตั้งค่า SESSION_SECRET อย่างน้อย 32 ตัวอักษรใน Script Properties');
  return secret;
}

function sessionSeconds_(propertyName) {
  const value = Number(scriptProperty_(propertyName) || DEFAULT_SESSION_SECONDS);
  return Math.max(300, Math.min(21600, isFinite(value) ? Math.floor(value) : DEFAULT_SESSION_SECONDS));
}

function loginMaxAttempts_() {
  const value = Number(scriptProperty_('LOGIN_MAX_ATTEMPTS') || DEFAULT_LOGIN_MAX_ATTEMPTS);
  return Math.max(3, Math.min(20, isFinite(value) ? Math.floor(value) : DEFAULT_LOGIN_MAX_ATTEMPTS));
}

function loginLockSeconds_() {
  const value = Number(scriptProperty_('LOGIN_LOCK_SECONDS') || DEFAULT_LOGIN_LOCK_SECONDS);
  return Math.max(60, Math.min(21600, isFinite(value) ? Math.floor(value) : DEFAULT_LOGIN_LOCK_SECONDS));
}

function normalizeDigits_(value) {
  return String(value || '').replace(/\D/g, '');
}

function hmac_(value) {
  return Utilities.base64EncodeWebSafe(Utilities.computeHmacSha256Signature(String(value), sessionSecret_())).replace(/=+$/g, '');
}

function secureKey_(value) {
  return hmac_('key:' + String(value)).slice(0, 32);
}

function secureEqual_(left, right) {
  left = String(left || '');
  right = String(right || '');
  let diff = left.length ^ right.length;
  const length = Math.max(left.length, right.length);
  for (let i = 0; i < length; i++) diff |= (left.charCodeAt(i % Math.max(left.length, 1)) || 0) ^ (right.charCodeAt(i % Math.max(right.length, 1)) || 0);
  return diff === 0;
}

function createSessionToken_(kind, data, seconds) {
  const id = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '');
  const token = id + '.' + hmac_(kind + ':' + id);
  const sessionData = Object.assign({}, data, {expires_at:Date.now() + seconds * 1000});
  storeSession_(kind, token, sessionData, seconds);
  return token;
}

function validSessionToken_(kind, token) {
  token = String(token || '').trim();
  const parts = token.split('.');
  if (parts.length !== 2 || !/^[a-f0-9]{64}$/i.test(parts[0])) return false;
  return secureEqual_(parts[1], hmac_(kind + ':' + parts[0]));
}

function sessionCacheKey_(kind, token) {
  return 'session:' + kind + ':' + secureKey_(String(token));
}

function requireSession_(kind, token, expiredMessage) {
  if (!validSessionToken_(kind, token)) throw new Error(expiredMessage);
  const cached = CacheService.getScriptCache().get(sessionCacheKey_(kind, token));
  if (!cached) throw new Error(expiredMessage);
  try {
    const data = JSON.parse(cached);
    if (!data.expires_at || Number(data.expires_at) <= Date.now()) {
      removeSession_(kind, token);
      throw new Error(expiredMessage);
    }
    return data;
  } catch (err) {
    if (err && err.message === expiredMessage) throw err;
    throw new Error(expiredMessage);
  }
}

function storeSession_(kind, token, data, seconds) {
  if (!validSessionToken_(kind, token)) return;
  CacheService.getScriptCache().put(sessionCacheKey_(kind, token), JSON.stringify(data), seconds);
}

function removeSession_(kind, token) {
  if (!validSessionToken_(kind, token)) return;
  CacheService.getScriptCache().remove(sessionCacheKey_(kind, token));
}

function loginRateCacheKey_(rateKey) {
  return 'login-rate:' + rateKey;
}

function readLoginRate_(rateKey) {
  const raw = CacheService.getScriptCache().get(loginRateCacheKey_(rateKey));
  if (!raw) return {attempts:0, locked_until:0};
  try { return JSON.parse(raw); } catch (_) { return {attempts:0, locked_until:0}; }
}

function requireLoginAllowed_(rateKey) {
  const state = readLoginRate_(rateKey);
  const remaining = Number(state.locked_until || 0) - Date.now();
  if (remaining > 0) throw new Error('มีการลองเข้าสู่ระบบหลายครั้งเกินไป กรุณารอ ' + Math.ceil(remaining / 60000) + ' นาทีแล้วลองใหม่');
}

function recordLoginFailure_(rateKey) {
  const lock = LockService.getScriptLock();
  lock.waitLock(5000);
  try {
    const state = readLoginRate_(rateKey);
    state.attempts = Number(state.attempts || 0) + 1;
    if (state.attempts >= loginMaxAttempts_()) state.locked_until = Date.now() + loginLockSeconds_() * 1000;
    CacheService.getScriptCache().put(loginRateCacheKey_(rateKey), JSON.stringify(state), loginLockSeconds_());
    return state;
  } finally {
    lock.releaseLock();
  }
}

function throwLoginFailure_(state, invalidMessage) {
  const remaining = Number(state && state.locked_until || 0) - Date.now();
  if (remaining > 0) throw new Error('มีการลองเข้าสู่ระบบหลายครั้งเกินไป ระบบล็อกชั่วคราว ' + Math.ceil(remaining / 60000) + ' นาที');
  throw new Error(invalidMessage);
}

function clearLoginFailures_(rateKey) {
  CacheService.getScriptCache().remove(loginRateCacheKey_(rateKey));
}

// เรียกจาก Apps Script editor เมื่อต้องปลดล็อกการเข้าสู่ระบบครูโดยผู้ดูแล
function resetTeacherLoginLock() {
  clearLoginFailures_('teacher:' + secureKey_('main'));
  return {success:true};
}

function normalize_(v) {
  return v === null || v === undefined ? '' : String(v).trim();
}

function jsonp_(obj, callback) {
  const cb = String(callback || '').replace(/[^a-zA-Z0-9_$.]/g, '');
  const json = JSON.stringify(obj);
  return ContentService.createTextOutput(cb ? cb + '(' + json + ');' : json).setMimeType(cb ? ContentService.MimeType.JAVASCRIPT : ContentService.MimeType.JSON);
}

function validAllowedOrigin_(origin) {
  return /^https:\/\/[a-z0-9.-]+(?::\d+)?$/i.test(String(origin || '').trim());
}

function requireAllowedOrigin_(requestOrigin) {
  const allowedOrigin = scriptProperty_('ALLOWED_ORIGIN');
  if (!validAllowedOrigin_(allowedOrigin)) throw new Error('ยังไม่ได้ตั้งค่า ALLOWED_ORIGIN ที่ถูกต้องใน Script Properties');
  if (String(requestOrigin || '').trim() !== allowedOrigin) throw new Error('เว็บไซต์ต้นทางไม่ได้รับอนุญาต กรุณาตรวจ ALLOWED_ORIGIN');
  return allowedOrigin;
}

function postMessageOutput_(obj) {
  let allowedOrigin = scriptProperty_('ALLOWED_ORIGIN');
  let response = Object.assign({source:'tcas-apps-script'}, obj);
  if (!validAllowedOrigin_(allowedOrigin)) {
    // ส่งเฉพาะ configuration error ที่ไม่เปิดเผยข้อมูล เพื่อไม่ให้ frontend รอจน timeout
    allowedOrigin = '*';
    response = {source:'tcas-apps-script', ok:false, token:String(obj.token || ''), message:'ยังไม่ได้ตั้งค่า ALLOWED_ORIGIN ที่ถูกต้องใน Script Properties'};
  }
  const data = JSON.stringify(response).replace(/</g, '\\u003c');
  const html = '<!doctype html><meta charset="utf-8"><script>window.top.postMessage(' + data + ',' + JSON.stringify(allowedOrigin) + ');<\/script>';
  return HtmlService.createHtmlOutput(html).setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

function safeError_(e) {
  return e && e.message ? String(e.message) : 'เกิดข้อผิดพลาดของระบบ';
}

