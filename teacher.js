
(()=>{'use strict';
const $=id=>document.getElementById(id);
const TYPES={activity:{label:'กิจกรรม',icon:'🏃',file:'activities.csv'},prize:{label:'รางวัล',icon:'🏆',file:'prizes.csv'},project:{label:'โครงงาน',icon:'💡',file:'projects.csv'},course:{label:'หลักสูตร / Certificate',icon:'📜',file:'certs-courses.csv'}};
const GRADE_LEVELS=['ม.4','ม.5','ม.6'];
const gradeOf=cr=>{const m=String(cr||'').replace(/\s+/g,'').match(/^ม\.?(4|5|6)/);return m?('ม.'+m[1]):''};
const LABELS={program_title:'ชื่อกิจกรรม / การแข่งขัน',exp_name:'บทบาท / ผลที่ได้รับ',prize_name:'รางวัลที่ได้รับ',project_title:'ชื่อโครงงาน',project_type:'ประเภทโครงงาน',course_name:'ชื่อหลักสูตร / การอบรม',course_level:'ระดับหลักสูตร',category:'ประเภทหลักสูตร',description:'รายละเอียด',date:'วันที่เริ่ม / วันที่ได้รับ',end_date:'วันที่สิ้นสุด',issue_date:'วันที่ออกใบรับรอง',expired_date:'วันหมดอายุ',score:'ผลการอบรม / คะแนน',year:'ปีการศึกษา',level:'ระดับ',hours:'จำนวนชั่วโมง',fee:'ค่าใช้จ่าย',reflection:'Reflection / สิ่งที่ได้รับ'};
const HIDE_IDS=['levelView','setupView','loginView','confirmView','dashboardView','formView','teacherLoginView','teacherDashboardView','teacherDetailView'];
let teacherToken='',data=null,selectedLevel='all',selectedRoom='all',statusFilter='all',typeFilter='all',searchText='',activeStudentDetail=null;
const pendingReviewRequests={};
const esc=v=>String(v??'').replace(/[&<>'"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt',"'":'&#39;','"':'&quot;'}[c]));
const name=s=>`${s.title||''}${s.first_name||''} ${s.last_name||''}`.trim();
const recordTitle=r=>r.program_title||r.project_title||r.course_name||'-';
function hideAll(){HIDE_IDS.forEach(id=>{const el=$(id);if(el)el.classList.add('hidden')});if($('logoutBtn'))$('logoutBtn').classList.add('hidden')}
function showTeacher(id){hideAll();$(id).classList.remove('hidden');$('teacherEntryBtn').classList.toggle('hidden',id!=='loginView');window.scrollTo({top:0,behavior:'smooth'})}
function showStudentLogin(){hideAll();$('levelView').classList.remove('hidden');$('teacherEntryBtn').classList.remove('hidden');window.scrollTo({top:0,behavior:'smooth'})}
function loading(on){$('loader')?.classList.toggle('show',!!on)}
function toast(msg){const e=$('toast');if(!e)return;e.textContent=msg;e.classList.add('show');clearTimeout(e._teacherT);e._teacherT=setTimeout(()=>e.classList.remove('show'),3200)}

// Teacher dashboard can read several Sheets. Allow up to 90 seconds on slow first load.
function postTeacher(action,payload={}){return new Promise((resolve,reject)=>{const api=(window.TCAS_CONFIG&&window.TCAS_CONFIG.apiUrl)||localStorage.getItem('tcas_api_url')||'';if(!api){reject(new Error('ไม่พบการเชื่อมต่อฐานข้อมูล'));return}const token='t_'+Date.now()+'_'+Math.random().toString(36).slice(2);const form=$('postForm'),frame=$('postFrame');if(!form||!frame){reject(new Error('ไม่พบฟอร์มเชื่อมต่อ'));return}let timer;const handler=e=>{if(!e.data||e.data.source!=='tcas-apps-script'||e.data.token!==token)return;window.removeEventListener('message',handler);clearTimeout(timer);e.data.ok?resolve(e.data.result):reject(new Error(e.data.message||'เกิดข้อผิดพลาด'))};window.addEventListener('message',handler);form.action=api;form.elements.action.value=action;form.elements.payload.value=JSON.stringify({...payload,_token:token});form.elements.origin.value=location.origin;timer=setTimeout(()=>{window.removeEventListener('message',handler);reject(new Error('เชื่อมต่อ Backend ไม่สำเร็จ กรุณาตรวจ Web App URL, ALLOWED_ORIGIN และการ Deploy เวอร์ชันล่าสุด'))},90000);form.submit()})}
function handleTeacherSessionError(error){const message=error&&error.message?error.message:'เกิดข้อผิดพลาด';if(!/(?:สิทธิ์|เซสชัน)ครูหมดอายุ/.test(message))return false;teacherToken='';data=null;invalidateExportPreview();$('teacherCode').value='';$('teacherLoginError').textContent='เซสชันครูหมดอายุแล้ว กรุณาเข้าสู่ระบบใหม่';$('teacherLoginError').classList.remove('hidden');showTeacher('teacherLoginView');return true}
function countsOf(list){const c={total:list.length,submitted:0,notSubmitted:0,records:0};list.forEach(s=>{const n=Number(s.total_records||0);c.records+=n;n>0?c.submitted++:c.notSubmitted++});return c}
function filteredStudents(){if(!data)return[];return data.students.filter(s=>{if(selectedLevel!=='all'&&gradeOf(s.class_room)!==selectedLevel)return false;if(selectedRoom!=='all'&&s.class_room!==selectedRoom)return false;const submitted=Number(s.total_records||0)>0,review=s.review_counts||{};if(statusFilter==='sent'&&!submitted)return false;if(statusFilter==='none'&&submitted)return false;if(statusFilter==='pending'&&Number(review.pending||0)<1)return false;if(statusFilter==='resubmitted'&&Number(review.resubmitted||0)<1)return false;if(statusFilter==='needs_revision'&&Number(review.needs_revision||0)<1)return false;if(statusFilter==='approved'&&(Number(review.approved||0)<1||Number(review.pending||0)>0||Number(review.needs_revision||0)>0||Number(review.resubmitted||0)>0))return false;if(typeFilter!=='all'&&Number((s.counts||{})[typeFilter]||0)<1)return false;const q=searchText.trim().toLowerCase();if(q){const hay=`${s.student_id} ${s.title||''}${s.first_name||''} ${s.last_name||''}`.toLowerCase();if(!hay.includes(q))return false}return true})}
function levelStudents(){if(!data)return[];return selectedLevel==='all'?data.students:data.students.filter(s=>gradeOf(s.class_room)===selectedLevel)}
function roomStudents(){const list=levelStudents();return selectedRoom==='all'?list:list.filter(s=>s.class_room===selectedRoom)}
function renderStats(){const c=countsOf(roomStudents());$('teacherTotal').textContent=c.total;$('teacherSent').textContent=c.submitted;$('teacherNotSent').textContent=c.notSubmitted;$('teacherRecords').textContent=c.records;$('teacherScopeLabel').textContent=selectedRoom==='all'?'ทุกห้อง':selectedRoom}
function computeRooms(list){const map={};list.forEach(s=>{const room=s.class_room||'ไม่ระบุห้อง';if(!map[room])map[room]={class_room:room,total:0,submitted:0,not_submitted:0,records:0};map[room].total++;map[room].records+=Number(s.total_records||0);if(Number(s.total_records||0)>0)map[room].submitted++;else map[room].not_submitted++});return Object.keys(map).sort((a,b)=>a.localeCompare(b,'th')).map(k=>map[k])}
function renderExportRooms(){const select=$('teacherExportRoom');if(!select||!data)return;const grade=$('teacherExportLevel')?.value||'all',previous=select.value||'all',students=grade==='all'?data.students:data.students.filter(s=>gradeOf(s.class_room)===grade),rooms=computeRooms(students).map(r=>r.class_room);select.innerHTML='<option value="all">ทุกห้อง</option>'+rooms.map(room=>`<option value="${esc(room)}">${esc(room)}</option>`).join('');select.value=rooms.includes(previous)?previous:'all'}
function renderLevelTabs(){const wrap=$('teacherLevelTabs');if(!wrap)return;const tabs=[['all','ทุกระดับชั้น'],...GRADE_LEVELS.map(l=>[l,l])];wrap.innerHTML=tabs.map(([val,label])=>`<button class="level-tab ${selectedLevel===val?'active':''}" data-level-tab="${esc(val)}">${esc(label)}</button>`).join('');wrap.querySelectorAll('[data-level-tab]').forEach(b=>b.onclick=()=>{selectedLevel=b.dataset.levelTab;selectedRoom='all';if($('teacherExportLevel'))$('teacherExportLevel').value=selectedLevel;renderExportRooms();renderAll()})}
function renderRooms(){const wrap=$('teacherRoomGrid');if(!wrap||!data)return;const list=levelStudents(),all=countsOf(list),rooms=computeRooms(list);let html=`<button class="room-card ${selectedRoom==='all'?'active':''}" data-room="all"><div class="room-name">ทุกห้อง</div><div class="room-meta">${all.submitted}/${all.total} คนส่งแล้ว · ${all.records} รายการ</div></button>`;html+=rooms.map(r=>`<button class="room-card ${selectedRoom===r.class_room?'active':''}" data-room="${esc(r.class_room)}"><div class="room-name">${esc(r.class_room)}</div><div class="room-meta">${r.submitted}/${r.total} คนส่งแล้ว · ยังไม่ส่ง ${r.not_submitted} คน<br>${r.records} รายการ</div></button>`).join('');wrap.innerHTML=html;wrap.querySelectorAll('[data-room]').forEach(b=>b.onclick=()=>{selectedRoom=b.dataset.room;if($('teacherExportRoom'))$('teacherExportRoom').value=selectedRoom;renderAll()})}
function studentReviewStatus(s){const r=s.review_counts||{};if(!Number(s.total_records||0))return{label:'ยังไม่ส่ง',cls:'status-none'};if(Number(r.resubmitted||0)>0)return{label:`ส่งแก้ไข ${Number(r.resubmitted)} รายการ`,cls:'status-resubmitted'};if(Number(r.pending||0)>0)return{label:`รอตรวจ ${Number(r.pending)} รายการ`,cls:'status-pending'};if(Number(r.needs_revision||0)>0)return{label:`รอแก้ไข ${Number(r.needs_revision)} รายการ`,cls:'status-revision'};return{label:'✓ ตรวจครบแล้ว',cls:'status-sent'}}
function renderStudents(){const list=filteredStudents(),tbody=$('teacherStudentRows');$('teacherResultCount').textContent=`${list.length} คน`;if(!list.length){tbody.innerHTML='<tr><td colspan="5"><div class="teacher-empty">ไม่พบนักเรียนตามเงื่อนไขที่เลือก</div></td></tr>';return}tbody.innerHTML=list.map(s=>{const c=s.counts||{},sent=Number(s.total_records||0)>0,state=studentReviewStatus(s);return `<tr><td><div class="student-main"><strong>${esc(name(s))}</strong><span>รหัส ${esc(s.student_id)} · ${esc(s.class_room||'-')}</span></div></td><td><span class="status-pill ${state.cls}">${esc(state.label)}</span></td><td><strong>${Number(s.total_records||0)}</strong> รายการ</td><td><div class="record-badges"><span class="record-badge">🏃 ${Number(c.activity||0)}</span><span class="record-badge">🏆 ${Number(c.prize||0)}</span><span class="record-badge">💡 ${Number(c.project||0)}</span><span class="record-badge">📜 ${Number(c.course||0)}</span></div></td><td><button class="btn btn-secondary teacher-detail-btn" data-student="${esc(s.student_id)}" ${sent?'':'disabled'}>ดูรายละเอียด</button></td></tr>`}).join('');tbody.querySelectorAll('.teacher-detail-btn:not([disabled])').forEach(b=>b.onclick=()=>openStudentDetail(b.dataset.student))}
function renderAll(){const hadPreview=exportPreview||exportSearchBusy;invalidateExportPreview();if(hadPreview)exportMessage('ข้อมูลหรือตัวกรองเปลี่ยนแล้ว กรุณาค้นหาใหม่');renderLevelTabs();renderStats();renderRooms();renderStudents();renderExportRooms()}
function refreshDashboardSummary(){renderStats();renderRooms();renderStudents()}
async function openStudentDetail(studentId){loading(1);try{const res=await postTeacher('teacherStudent',{teacher_token:teacherToken,student_id:studentId});renderMultiDetail(res);showTeacher('teacherDetailView')}catch(e){if(!handleTeacherSessionError(e))toast(e.message)}finally{loading(0)}}
function attachmentHtml(r){const a=Array.isArray(r.attachments)?r.attachments:[];if(!a.length)return'<div style="margin-top:12px;color:#7a8895;font-size:12px">📷 ยังไม่ได้แนบภาพหลักฐาน</div>';return `<div style="margin-top:14px;padding-top:13px;border-top:1px solid #e2e8ef"><strong>📷 ภาพหลักฐาน ${a.length} ภาพ</strong><div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:9px">${a.map((x,i)=>`<a href="${esc(x.drive_url)}" target="_blank" rel="noopener" class="btn btn-secondary" style="padding:8px 11px;font-size:12px">เปิดภาพ ${i+1}</a>`).join('')}</div></div>`}
function reviewStatus(review){if(!review)return'';if(review.status==='approved')return'✓ ผ่านแล้ว';if(review.status==='resubmitted')return'↻ นักเรียนส่งแก้ไขแล้ว';return'✕ ไม่ผ่าน · รอแก้ไข'}
function reviewHtml(r){const v=r.review||{},state=v.status==='approved'?'is-approved':v.status==='resubmitted'?'is-resubmitted':'';return `<div class="teacher-review ${state}"><div class="teacher-review-head"><strong>ผลการตรวจและข้อเสนอแนะ</strong>${v.status?`<span class="review-status">${esc(reviewStatus(v))}</span>`:''}</div><label>ข้อเสนอแนะถึงนักเรียน <span class="teacher-optional">(กรณีผ่านไม่บังคับ)</span><textarea class="teacher-review-text" data-review-text="${esc(r.entry_id)}" maxlength="2000" placeholder="ระบุสิ่งที่ต้องแก้ไข หรือข้อความชื่นชมเมื่อตรวจผ่าน">${esc(v.feedback||'')}</textarea></label><div class="teacher-review-actions"><label>กำหนดส่งแก้ไข <span class="teacher-optional">(ใช้เมื่อไม่ผ่าน)</span><input type="date" class="teacher-review-due" data-review-due="${esc(r.entry_id)}" value="${esc(v.due_date||'')}"></label><div class="teacher-decision-buttons"><button class="btn teacher-pass" data-review-decision="approved" data-review-entry="${esc(r.entry_id)}">✓ ผ่าน</button><button class="btn teacher-revise" data-review-decision="needs_revision" data-review-entry="${esc(r.entry_id)}">✕ ไม่ผ่าน · ให้แก้ไขตามข้อเสนอแนะ</button></div></div>${v.resubmitted_at?`<div class="teacher-review-time">นักเรียนส่งแก้ไขล่าสุด ${esc(v.resubmitted_at)}</div>`:''}<div class="teacher-email-hint">ระบบจะส่งอีเมลแจ้งผลอัตโนมัติเมื่อมีอีเมลนักเรียนในคอลัมน์ J ของชีต students</div></div>`}
function renderDetail(res){activeStudentDetail=res;const s=res.student||{},records=res.records||[];$('teacherDetailName').textContent=name(s);$('teacherDetailMeta').textContent=`รหัส ${s.student_id||'-'} · ${s.class_room||'-'} · ${records.length} รายการ`;const wrap=$('teacherRecordList');if(!records.length){wrap.innerHTML='<div class="teacher-empty">นักเรียนคนนี้ยังไม่มีข้อมูลที่บันทึก</div>';return}wrap.innerHTML=records.map(r=>{const type=TYPES[r.type]||{label:r.type||'รายการ',icon:'📄'};const fields=Object.keys(LABELS).filter(k=>r[k]!==undefined&&String(r[k]).trim()!=='').map(k=>`<div class="teacher-record-field"><div class="k">${esc(LABELS[k])}</div><div class="v">${esc(r[k])}</div></div>`).join('');return `<div class="teacher-record"><div class="teacher-record-top"><div><div class="teacher-record-title">${type.icon} ${esc(recordTitle(r))}</div></div><span class="teacher-record-kind">${esc(type.label)}</span></div><div class="teacher-record-grid">${fields}</div>${attachmentHtml(r)}${reviewHtml(r)}</div>`}).join('');wrap.querySelectorAll('[data-review-decision]').forEach(b=>b.onclick=()=>saveReview(b.dataset.reviewEntry,b.dataset.reviewDecision,b))}
function recordReviewLabel(r){const status=r.review&&r.review.status;if(status==='approved')return'ผ่านแล้ว';if(status==='resubmitted')return'ส่งแก้ไขแล้ว';if(status==='needs_revision')return'รอแก้ไข';return'รอตรวจ'}
function renderMultiDetail(res){activeStudentDetail=res;const s=res.student||{},records=Array.isArray(res.records)?res.records:[];$('teacherDetailName').textContent=name(s);$('teacherDetailMeta').textContent='รหัส '+(s.student_id||'-')+' · '+(s.class_room||'-')+' · '+records.length+' รายการ';const wrap=$('teacherRecordList');if(!records.length){wrap.innerHTML='<div class="teacher-empty">นักเรียนคนนี้ยังไม่มีข้อมูลที่บันทึก</div>';return}const jumps=records.map((r,index)=>{const type=TYPES[r.type]||{label:r.type||'รายการ',icon:'📄'};return '<button type="button" class="teacher-record-jump" data-record-jump="'+index+'"><span class="teacher-record-jump-number">'+(index+1)+'</span><span class="teacher-record-jump-main"><strong>'+type.icon+' '+esc(recordTitle(r))+'</strong><small>'+esc(type.label)+' · '+esc(recordReviewLabel(r))+'</small></span></button>'}).join('');const cards=records.map((r,index)=>{const type=TYPES[r.type]||{label:r.type||'รายการ',icon:'📄'};const fields=Object.keys(LABELS).filter(k=>r[k]!==undefined&&String(r[k]).trim()!=='').map(k=>'<div class="teacher-record-field"><div class="k">'+esc(LABELS[k])+'</div><div class="v">'+esc(r[k])+'</div></div>').join('');return '<article class="teacher-record" data-record-index="'+index+'"><div class="teacher-record-sequence"><span>รายการที่ '+(index+1)+'</span><small>จาก '+records.length+' รายการ</small></div><div class="teacher-record-top"><div><div class="teacher-record-title">'+type.icon+' '+esc(recordTitle(r))+'</div></div><span class="teacher-record-kind">'+esc(type.label)+'</span></div><div class="teacher-record-grid">'+fields+'</div>'+attachmentHtml(r)+reviewHtml(r)+'</article>'}).join('');wrap.innerHTML='<div class="teacher-record-summary"><div><strong>ผลงานทั้งหมด '+records.length+' รายการ</strong><span>เลือกจากรายการด้านล่าง หรือเลื่อนลงเพื่อตรวจทีละรายการ</span></div><div class="teacher-record-jumps">'+jumps+'</div></div>'+cards;wrap.querySelectorAll('[data-record-jump]').forEach(b=>b.onclick=()=>{const target=wrap.querySelector('[data-record-index="'+b.dataset.recordJump+'"]');if(target){target.scrollIntoView({behavior:'smooth',block:'start'});target.classList.add('is-highlighted');setTimeout(()=>target.classList.remove('is-highlighted'),1400)}});wrap.querySelectorAll('[data-review-decision]').forEach(b=>b.onclick=()=>saveReview(b.dataset.reviewEntry,b.dataset.reviewDecision,b))}
function reviewRequestId(entryId){if(!pendingReviewRequests[entryId])pendingReviewRequests[entryId]='review_'+Date.now().toString(36)+'_'+Math.random().toString(36).slice(2,12);return pendingReviewRequests[entryId]}
async function saveReview(entryId,decision,button){if(!activeStudentDetail)return;const feedback=document.querySelector(`[data-review-text="${CSS.escape(entryId)}"]`)?.value.trim()||'';const dueDate=document.querySelector(`[data-review-due="${CSS.escape(entryId)}"]`)?.value||'';if(decision==='needs_revision'&&!feedback){toast('กรุณาระบุข้อเสนอแนะที่นักเรียนต้องแก้ไข');return}if(decision==='needs_revision'&&!dueDate){toast('กรุณากำหนดวันส่งแก้ไข');return}const record=activeStudentDetail.records.find(r=>r.entry_id===entryId),buttons=button.closest('.teacher-decision-buttons')?.querySelectorAll('button')||[];buttons.forEach(b=>b.disabled=true);loading(1);try{const result=await postTeacher('teacherReview',{teacher_token:teacherToken,student_id:activeStudentDetail.student.student_id,entry_id:entryId,decision:decision,feedback:feedback,due_date:decision==='needs_revision'?dueDate:'',expected_updated_at:record&&record.review?record.review.updated_at||'':'',request_id:reviewRequestId(entryId)});delete pendingReviewRequests[entryId];if(record)record.review=result.review;renderMultiDetail(activeStudentDetail);data=await postTeacher('teacherDashboard',{teacher_token:teacherToken,force_refresh:'1'});refreshDashboardSummary();toast(result.email_message||(decision==='approved'?'บันทึกผลผ่านแล้ว':'ส่งข้อเสนอแนะให้นักเรียนแล้ว'))}catch(e){if(/ข้อมูลล่าสุด|เปลี่ยนแปลงแล้ว/.test(e.message)){delete pendingReviewRequests[entryId];try{const latest=await postTeacher('teacherStudent',{teacher_token:teacherToken,student_id:activeStudentDetail.student.student_id});renderMultiDetail(latest)}catch(_){}}if(!handleTeacherSessionError(e))toast(e.message)}finally{buttons.forEach(b=>b.disabled=false);loading(0)}}

function csvCell(value){let text=String(value??'');if(/^[=+\-@]/.test(text))text="'"+text;return '"'+text.replace(/"/g,'""')+'"'}
function exportFilePart(value){return String(value||'').replace('ม.','M').replace(/[\\/:*?"<>|\s]+/g,'-').replace(/^-+|-+$/g,'')}
function exportCsvLevel(value){const raw=String(value??'').trim().toLowerCase(),level=raw==='district'?'regional':raw;if(!['','school','regional','national','international'].includes(level))throw new Error('ค่า level ไม่รองรับ: '+raw+' กรุณาแก้ระดับผลงานก่อนส่งออก');return level}
function downloadTeacherCsv(result){const levelColumn=result.headers.indexOf('level'),normalizedRows=result.rows.map(row=>row.map((cell,index)=>index===levelColumn?exportCsvLevel(cell):cell));const rows=[result.headers,...normalizedRows],csv='\uFEFF'+rows.map(row=>row.map((cell,index)=>csvCell(cell,result.headers[index])).join(',')).join('\r\n'),blob=new Blob([csv],{type:'text/csv;charset=utf-8'}),url=URL.createObjectURL(blob),file=(TYPES[result.type]||{}).file||`${result.type}.csv`,parts=file.split('.'),scope=[result.grade==='all'?'':exportFilePart(result.grade),result.room==='all'?'':exportFilePart(result.room),result.date_from?`from-${result.date_from}`:'',result.date_to?`to-${result.date_to}`:''].filter(Boolean),filename=scope.length?`${parts[0]}-${scope.join('-')}.${parts.slice(1).join('.')}`:file;const a=document.createElement('a');a.href=url;a.download=filename;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000)}

const EXPORT_FILTER_IDS=['teacherExportLevel','teacherExportRoom','teacherExportStudentId','teacherExportType','teacherExportDateFrom','teacherExportDateTo'];
let exportPreview=null,exportSelection=new Set(),exportSearchVersion=0,exportSearchBusy=false;
function exportFilters(){
  return {grade:$('teacherExportLevel')?.value||'all',room:$('teacherExportRoom')?.value||'all',student_id:$('teacherExportStudentId')?.value.trim()||'',type:$('teacherExportType')?.value||'activity',date_from:$('teacherExportDateFrom')?.value||'',date_to:$('teacherExportDateTo')?.value||''};
}
function exportFilterKey(filters=exportFilters()){return JSON.stringify(filters)}
function exportMessage(message){if($('teacherExportStatus'))$('teacherExportStatus').textContent=message}
function validateExportFilters(filters,requireStudent=false){
  if(requireStudent&&!filters.student_id)throw new Error('กรุณากรอกรหัสนักเรียนก่อนค้นหา');
  if(filters.student_id&&!/^\d{1,20}$/.test(filters.student_id))throw new Error('รหัสนักเรียนต้องเป็นตัวเลขไม่เกิน 20 หลัก');
  if(filters.date_from&&filters.date_to&&filters.date_from>filters.date_to)throw new Error('วันที่เริ่มต้นต้องไม่เกินวันที่สิ้นสุด');
}
function updateExportSelection(){
  const count=exportSelection.size,total=exportPreview?.result.rows.length||0;
  const all=$('teacherExportSelectAll');
  if(all){all.checked=total>0&&count===total;all.indeterminate=count>0&&count<total;all.disabled=!total}
  if($('teacherExportSelectionCount'))$('teacherExportSelectionCount').textContent='เลือกแล้ว '+count+' จาก '+total+' รายการ';
  if($('teacherExportBtn')){
    $('teacherExportBtn').disabled=!!exportFilters().student_id&&(!exportPreview||!count);
    $('teacherExportBtn').textContent=exportFilters().student_id?'⬇ ดาวน์โหลด CSV ที่เลือก ('+count+')':'⬇ ดาวน์โหลด CSV';
  }
}
function invalidateExportPreview(){
  exportSearchVersion++;exportPreview=null;exportSelection.clear();
  if($('teacherExportResults'))$('teacherExportResults').innerHTML='';
  if($('teacherExportStudentSummary'))$('teacherExportStudentSummary').textContent='';
  $('teacherExportPreview')?.classList.add('hidden');
  updateExportSelection();
}
function exportPreviewMatches(){
  return exportPreview&&exportPreview.key===exportFilterKey();
}
function renderExportPreview(){
  const result=exportPreview.result,headers=result.headers;
  const cell=(row,key)=>row[headers.indexOf(key)]||'';
  const titleKey=result.type==='project'?'project_title':result.type==='course'?'course_name':'program_title';
  const dateKey=result.type==='course'?'issue_date':'date';
  $('teacherExportResults').innerHTML=result.rows.map((row,index)=>
    '<label class="teacher-export-record"><input type="checkbox" data-export-row="'+index+'"><span><strong>'+esc(cell(row,titleKey)||'ไม่ระบุชื่อผลงาน')+'</strong><small>'+esc((TYPES[result.type]||{}).label||result.type)+' · '+esc(cell(row,dateKey)||'ไม่ระบุวันที่')+'</small></span></label>'
  ).join('');
  const row=result.rows[0];
  $('teacherExportStudentSummary').textContent='รหัส '+result.student_id+(row?' · '+[cell(row,'title')+cell(row,'first_name'),cell(row,'last_name')].filter(Boolean).join(' '):'')+' · '+((TYPES[result.type]||{}).label||result.type);
  $('teacherExportPreview').classList.remove('hidden');
  updateExportSelection();
}
async function searchTeacherExport(){
  if(!teacherToken||exportSearchBusy)return;
  invalidateExportPreview();
  const filters=exportFilters(),key=exportFilterKey(filters),version=exportSearchVersion;
  try{validateExportFilters(filters,true)}catch(e){exportMessage(e.message);return}
  const button=$('teacherExportSearchBtn');exportSearchBusy=true;if(button)button.disabled=true;
  exportMessage('กำลังค้นหาผลงานนักเรียน...');
  try{
    const result=await postTeacher('teacherExport',{teacher_token:teacherToken,...filters});
    if(version!==exportSearchVersion||key!==exportFilterKey()||!teacherToken)return;
    if(['grade','room','type','student_id','date_from','date_to'].some(k=>result[k]!==filters[k]))throw new Error('Backend ยังไม่รองรับตัวกรองนี้ กรุณา Deploy Code.gs เวอร์ชันล่าสุด');
    if(!Array.isArray(result.headers)||!Array.isArray(result.rows))throw new Error('รูปแบบข้อมูลส่งออกไม่ถูกต้อง');
    exportPreview={key,result};renderExportPreview();
    exportMessage(result.rows.length?'พบ '+result.rows.length+' รายการ · ติ๊กเลือกผลงานที่ต้องการดาวน์โหลด':'ไม่พบข้อมูลตามรหัสนักเรียน ชั้น ห้อง ประเภท และช่วงวันที่ที่เลือก');
  }catch(e){
    if(version!==exportSearchVersion||key!==exportFilterKey()||!teacherToken)return;
    if(handleTeacherSessionError(e))return;
    if(version===exportSearchVersion)exportMessage(e.message);
  }finally{exportSearchBusy=false;if(button)button.disabled=false}
}
function downloadSelectedTeacherExport(){
  if(!exportPreviewMatches()){invalidateExportPreview();exportMessage('กรุณากดค้นหาผลงานนักเรียนก่อนดาวน์โหลด');return}
  const result=exportPreview.result,rows=result.rows.filter((_,index)=>exportSelection.has(index));
  if(!rows.length){exportMessage('กรุณาติ๊กเลือกอย่างน้อย 1 รายการ');return}
  try{downloadTeacherCsv({...result,rows});exportMessage('ดาวน์โหลดแล้ว '+rows.length+' รายการ · รหัส '+result.student_id)}catch(e){exportMessage(e.message)}
}
EXPORT_FILTER_IDS.forEach(id=>{
  const el=$(id);
  const invalidate=()=>{invalidateExportPreview();exportMessage(exportFilters().student_id?'กดค้นหาเพื่อแสดงผลงานตามตัวกรองที่เลือก':'เว้นรหัสนักเรียนว่างเพื่อดาวน์โหลดทุกคนตามตัวกรอง')};
  el?.addEventListener('input',invalidate);el?.addEventListener('change',invalidate);
});
$('teacherExportSearchBtn')?.addEventListener('click',searchTeacherExport);
$('teacherExportStudentId')?.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();searchTeacherExport()}});
$('teacherExportResults')?.addEventListener('change',e=>{
  const index=Number(e.target.dataset.exportRow);
  if(!exportPreviewMatches()||e.target.dataset.exportRow===undefined||!Number.isInteger(index)||index<0||index>=exportPreview.result.rows.length)return;
  e.target.checked?exportSelection.add(index):exportSelection.delete(index);updateExportSelection();
});
$('teacherExportSelectAll')?.addEventListener('change',e=>{
  if(!exportPreviewMatches())return;
  exportSelection.clear();
  if(e.target.checked)exportPreview.result.rows.forEach((_,index)=>exportSelection.add(index));
  $('teacherExportResults').querySelectorAll('[data-export-row]').forEach(box=>{box.checked=e.target.checked});
  updateExportSelection();
});

async function exportTeacherData(){if(!teacherToken)return;if(exportFilters().student_id){downloadSelectedTeacherExport();return}const grade=$('teacherExportLevel')?.value||'all',room=$('teacherExportRoom')?.value||'all',type=$('teacherExportType')?.value||'activity',dateFrom=$('teacherExportDateFrom')?.value||'',dateTo=$('teacherExportDateTo')?.value||'',studentId=$('teacherExportStudentId')?.value.trim()||'',button=$('teacherExportBtn'),status=$('teacherExportStatus');if(studentId&&!/^\d{1,20}$/.test(studentId)){if(status)status.textContent='รหัสนักเรียนต้องเป็นตัวเลขไม่เกิน 20 หลัก';toast('กรุณาตรวจสอบรหัสนักเรียน');return}if(dateFrom&&dateTo&&dateFrom>dateTo){status.textContent='วันที่เริ่มต้นต้องไม่เกินวันที่สิ้นสุด';toast('กรุณาตรวจสอบช่วงวันที่');return}button.disabled=true;if(status)status.textContent='กำลังเตรียมไฟล์ กรุณารอสักครู่...';loading(1);try{const result=await postTeacher('teacherExport',{teacher_token:teacherToken,grade:grade,room:room,type:type,date_from:dateFrom,date_to:dateTo,student_id:studentId});if(result.room!==room||result.date_from!==dateFrom||result.date_to!==dateTo)throw new Error('Backend ยังไม่รองรับตัวกรองห้องและช่วงวันที่ กรุณา Deploy Code.gs เวอร์ชันล่าสุด');if(studentId&&result.student_id!==studentId)throw new Error('Backend ยังไม่รองรับส่งออกรายบุคคล กรุณา Deploy Code.gs เวอร์ชันล่าสุด');if(!result.rows||!result.rows.length){if(status)status.textContent='ไม่พบข้อมูลตามรหัสนักเรียน ชั้น ห้อง ประเภท และช่วงวันที่ที่เลือก';toast('ไม่พบข้อมูลสำหรับส่งออก');return}downloadTeacherCsv(result);if(status)status.textContent=`ดาวน์โหลดแล้ว ${result.rows.length} รายการ${studentId?' · รหัส '+studentId:''} · สร้างเมื่อ ${result.generated_at}`;toast(`ดาวน์โหลดข้อมูล ${result.rows.length} รายการแล้ว`)}catch(e){if(status)status.textContent=e.message;if(!handleTeacherSessionError(e))toast(e.message)}finally{button.disabled=false;loading(0)}}

$('teacherEntryBtn')?.addEventListener('click',()=>{teacherToken='';$('teacherCode').value='';$('teacherLoginError').classList.add('hidden');showTeacher('teacherLoginView')});
$('teacherBackStudentBtn')?.addEventListener('click',showStudentLogin);

$('teacherLoginForm')?.addEventListener('submit',async e=>{
  e.preventDefault();
  const code=$('teacherCode').value.trim();
  $('teacherLoginError').classList.add('hidden');
  if(!code)return;
  loading(1);
  try{
    // New backend validates the code first, then dashboard loads separately.
    const login=await postTeacher('teacherLogin',{teacher_code:code});
    if(!login||!login.teacher_token)throw new Error('Backend ไม่ได้ส่ง session สำหรับครู กรุณา Deploy Code.gs เวอร์ชันล่าสุด');
    teacherToken=login.teacher_token;
    toast('เข้าสู่ระบบแล้ว กำลังโหลดข้อมูลนักเรียน...');
    data=login.dashboard||await postTeacher('teacherDashboard',{teacher_token:teacherToken});
    selectedLevel='all';selectedRoom='all';statusFilter='all';typeFilter='all';searchText='';
    $('teacherSearch').value='';$('teacherStatus').value='all';$('teacherType').value='all';
    renderAll();showTeacher('teacherDashboardView');
  }catch(err){
    teacherToken='';
    $('teacherLoginError').textContent=err.message;
    $('teacherLoginError').classList.remove('hidden');
  }finally{loading(0)}
});

$('teacherRefreshBtn')?.addEventListener('click',async()=>{if(!teacherToken)return;loading(1);try{data=await postTeacher('teacherDashboard',{teacher_token:teacherToken,force_refresh:'1'});renderAll();toast('อัปเดตข้อมูลแล้ว')}catch(e){if(!handleTeacherSessionError(e))toast(e.message)}finally{loading(0)}});
$('teacherLogoutBtn')?.addEventListener('click',async()=>{try{if(teacherToken)await postTeacher('teacherLogout',{teacher_token:teacherToken})}catch(_){ }teacherToken='';data=null;invalidateExportPreview();showStudentLogin()});
$('teacherSearch')?.addEventListener('input',e=>{searchText=e.target.value;renderStudents()});
$('teacherStatus')?.addEventListener('change',e=>{statusFilter=e.target.value;renderStudents()});
$('teacherType')?.addEventListener('change',e=>{typeFilter=e.target.value;renderStudents()});
$('teacherExportLevel')?.addEventListener('change',renderExportRooms);
$('teacherExportBtn')?.addEventListener('click',exportTeacherData);
$('teacherDetailBackBtn')?.addEventListener('click',()=>showTeacher('teacherDashboardView'));

if(!document.querySelector('script[data-evidence]')){const s=document.createElement('script');s.src='attachments.js?v=20260826-v31';s.dataset.evidence='1';document.body.appendChild(s)}
})();


