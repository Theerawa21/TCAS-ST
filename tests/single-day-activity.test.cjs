const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
function harness(type='activity'){
 const start={value:'2026-12-11'},end={value:'2026-12-15',readOnly:false},toggle={checked:false};
 const elements={};const element=id=>elements[id]??={value:'',textContent:'',listeners:{},classList:{toggle(){},add(){},remove(){}},setAttribute(){},addEventListener(name,fn){this.listeners[name]=fn;}};
 const form=element('entryForm');form.querySelector=()=>toggle;form.elements={namedItem:key=>key==='date'?start:key==='end_date'?end:null};
 const document={getElementById:element,querySelectorAll:()=>[]};
 const context={document,window:{},console,scrollTo(){},setTimeout(){return 1},clearTimeout(){},FormData:class{*[Symbol.iterator](){yield ['date',start.value];yield ['end_date',end.value];yield ['level',''];}},crypto:{randomUUID:()=> 'fixture'}};
 vm.createContext(context);
 let source=fs.readFileSync(path.join(__dirname,'../app.js'),'utf8');
 source=source.replace('\ninit();',`\ntype=${JSON.stringify(type)};student={};studentToken='fixture';post=async(action,payload)=>{window.saved={action,payload}};refresh=async()=>{};window.testDay={form,sync:typeof syncActivityDates==='function'?syncActivityDates:null};`);
 vm.runInContext(source,context);
 return {api:context.window.testDay,start,end,toggle,form,window:context.window};
}
test('single-day option appears only in activity form',()=>{const h=harness();assert.match(h.api.form('activity',{}),/data-single-day/);for(const type of ['prize','project','course'])assert.doesNotMatch(h.api.form(type,{}),/data-single-day/);});
test('only existing equal valid dates open marked as single day',()=>{const h=harness();assert.match(h.api.form('activity',{date:'11/12/2569',end_date:'11/12/2569'}),/data-single-day[^>]*checked/);assert.doesNotMatch(h.api.form('activity',{date:'11/12/2569'}),/data-single-day[^>]*checked/);assert.doesNotMatch(h.api.form('activity',{date:'11/12/2569',end_date:'12/12/2569'}),/data-single-day[^>]*checked/);});
test('checking copies date and subsequent start date changes stay in sync',()=>{const h=harness();h.toggle.checked=true;h.form.listeners.change();assert.equal(h.end.value,'2026-12-11');assert.equal(h.end.readOnly,true);h.start.value='2026-12-12';h.form.listeners.input();assert.equal(h.end.value,'2026-12-12');});
test('unchecking restores manual end dates and leaves multi-day activities intact',()=>{const h=harness();h.toggle.checked=true;h.form.listeners.change();h.toggle.checked=false;h.form.listeners.change();assert.equal(h.end.readOnly,false);h.end.value='2026-12-20';h.start.value='2026-12-13';h.form.listeners.input();assert.equal(h.end.value,'2026-12-20');});
test('checking before a start date does not invent a date',()=>{const h=harness();h.start.value='';h.toggle.checked=true;h.form.listeners.change();assert.equal(h.end.value,'');});
test('save sends equal Thai dates using existing backend fields',async()=>{const h=harness();h.toggle.checked=true;await h.form.onsubmit({preventDefault(){},target:h.form});assert.equal(h.window.saved.action,'save');assert.equal(h.window.saved.payload.date,'11/12/2569');assert.equal(h.window.saved.payload.end_date,'11/12/2569');assert.equal(h.window.saved.payload.single_day,undefined);});
test('other record categories retain their independent dates',()=>{const h=harness('prize');h.toggle.checked=true;h.form.listeners.change();assert.equal(h.end.value,'2026-12-15');assert.equal(h.end.readOnly,false);});
test('single-day dates survive backend storage and CSV export unchanged',async()=>{
 const h=harness();h.toggle.checked=true;await h.form.onsubmit({preventDefault(){},target:h.form});
 const backend={};vm.createContext(backend);vm.runInContext(fs.readFileSync(path.join(__dirname,'../apps-script/Code.gs'),'utf8'),backend);
 const student={citizen_id:'fixture',student_id:'00001',class_room:'ม.4/1'};
 const stored=backend.studentRow_(student,vm.runInContext('CONFIG.activity',backend),h.window.saved.payload);
 backend.requireTeacherSession_=()=>{};backend.getAllActiveStudents_=()=>[student];backend.Utilities={formatDate:()=>''};
 backend.SpreadsheetApp={openById:()=>({getSheetByName:()=>({getLastRow:()=>2,getRange:()=>({getDisplayValues:()=>[stored]})})})};
 const csv=backend.teacherExportResponse_('fixture','all','activity','all','','','00001');
 assert.equal(csv.rows[0][csv.headers.indexOf('date')],'11/12/2569');
 assert.equal(csv.rows[0][csv.headers.indexOf('end_date')],'11/12/2569');
});
