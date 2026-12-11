const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
function studentUi(){
 const elements={};const document={getElementById:id=>elements[id]??={addEventListener(){}},querySelectorAll:()=>[]};
 const context={window:{},document,console};vm.createContext(context);
 vm.runInContext(read('app.js').replace('\ninit();','\nwindow.testLevels={opts,lvl,form};'),context);
 return context.window.testLevels;
}
test('student forms offer exactly four supported levels plus blank',()=>{
 const ui=studentUi();for(const type of ['prize','activity','project','course']){
  const html=ui.form(type,{});const options=[...html.matchAll(/<select name="level">([\s\S]*?)<\/select>/g)][0][1];
  assert.deepEqual([...options.matchAll(/value="([^"]*)"/g)].map(m=>m[1]),['','school','regional','national','international']);
  assert.doesNotMatch(html,/District|district/);assert.match(html,/จังหวัด/);
 }
});
test('editing legacy district keeps its meaning as regional',()=>{
 const ui=studentUi();assert.match(ui.opts('district'),/value="regional" selected/);assert.match(ui.lvl('district'),/จังหวัด/);
});
test('editing historical casing and whitespace preserves the level',()=>{
 const ui=studentUi();for(const [input,level] of [[' NATIONAL ','national'],['School','school'],[' District ','regional']])assert.match(ui.opts(input),new RegExp('value="'+level+'" selected'));
});
test('unknown historical level remains visible for explicit correction',()=>{
 const ui=studentUi();assert.match(ui.opts('province'),/value="province" selected/);assert.match(ui.opts('province'),/ไม่รองรับ/);
});
const backend={};vm.createContext(backend);vm.runInContext(read('apps-script/Code.gs'),backend);
test('backend validation accepts only the four lowercase levels or blank',()=>{
 const p={year:'2569',program_title:'Test',prize_name:'Test',date:'11/12/2569'};
 for(const level of ['', 'school','regional','national','international'])assert.doesNotThrow(()=>backend.validate_('prize',{...p,level}));
 for(const level of ['district','Regional','NATIONAL','province',0,false])assert.throws(()=>backend.validate_('prize',{...p,level}),/ระดับ/);
});
test('backend CSV converts historical district and uppercase values to supported codes',()=>{
 backend.SpreadsheetApp={openById:()=>({getSheetByName:()=>({getLastRow:()=>5,getRange:()=>({getDisplayValues:()=>[['test','A','district'],['test','B',' NATIONAL '],['test','C',''],['test','D','international']]})})})};
 backend.Utilities={formatDate:()=>''};backend.requireTeacherSession_=()=>{};backend.getAllActiveStudents_=()=>[{citizen_id:'test',student_id:'00001',class_room:'ม.4/1'}];
 vm.runInContext("CONFIG.prize.headers=['citizen_id','program_title','level'];EXPORT_HEADERS.prize=['citizen_id','program_title','level'];",backend);
 const result=backend.teacherExportResponse_('valid','all','prize','all','','','00001');
 assert.deepEqual(Array.from(result.rows,r=>r[2]),['regional','national','','international']);
});
