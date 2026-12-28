import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const code = html.slice(html.indexOf('function csvCell(value)'), html.indexOf("        $('export').onclick"));
function setup({ currency='USD', count=2, fail=false }={}) {
  const date = new Date().toISOString().slice(0,7)+'-15';
  const transactions = Array.from({length:count}, (_,i)=>({date,type:i%2?'income':'expense', amount:10,title:'Example'}));
  const elements = {exportExcel:{},exportStatus:{}};
  let saved, downloads=0;
  const context = vm.createContext({
    Date, currency, transactions, budget:100, monthKey:d=>d.slice(0,7), monthLabel:d=>d,
    $:id=>elements[id],
    window:{XLSX:{
      utils:{
        aoa_to_sheet: rows=>Object.fromEntries(rows.flatMap((row,r)=>row.map((v,c)=>[String.fromCharCode(65+c)+(r+1),{v}]))),
        book_new:()=>({sheets:{}}),
        book_append_sheet:(book,sheet,name)=>book.sheets[name]=sheet,
      },
      write: book=>{if(fail)throw Error('write failed');saved=book;return new Uint8Array([1]);},
    },setTimeout:()=>{}},
    Blob,URL:{createObjectURL:()=> 'blob:fixture',revokeObjectURL:()=>{}},
    document:{createElement:()=>({style:{},click:()=>downloads++,remove(){}}),body:{appendChild(){}}},
  });
  vm.runInContext(code,context);
  return {context, elements, transactions, result:()=>({saved,downloads}), run:()=>elements.exportExcel.onclick()};
}
test('Excel snapshot uses selected currency and fixed reporting month',()=>{
  const fixture=setup();fixture.run();
  const {saved,downloads}=fixture.result();
  const s=saved.sheets.Dashboard;
  assert.equal(downloads,1);
  assert.equal(s.A4.v,'Monthly budget (USD)');
  assert.equal(s.B5.z,'"USD "#,##0.00');
  assert.equal(saved.sheets.Transactions.E2.z,'"USD "#,##0.00');
  assert.equal(s.B5.v,10);
  assert.equal(s.B6.v,10);
  assert.doesNotMatch(s.B5.f,/TODAY/);
  assert.match(s.B5.f,/DATE\(\d{4},\d{1,2},1\)/);
});
test('large ledgers are not truncated by summary ranges',()=>{
  const fixture=setup({count:10001});fixture.run();
  assert.match(fixture.result().saved.sheets.Dashboard.B5.f,/\$10002/);
  assert.equal(fixture.result().saved.sheets.Transactions['!autofilter'].ref,'A1:F10002');
});
test('CSV escapes formula-like text including minus and control whitespace',()=>{
  const fixture=setup();
  for(const input of ['=1+1','-1+1',' +1','@SUM(1)','\tvalue','\rvalue','\nvalue']){
    fixture.context.input=input;
    assert.ok(vm.runInContext('csvCell(input)',fixture.context).startsWith('"\''));
  }
  assert.equal(vm.runInContext('csvCell("hello")',fixture.context),'"hello"');
});
test('failed XLSX serialization does not download or report success',()=>{
  const fixture=setup({fail:true});fixture.run();
  assert.equal(fixture.result().downloads,0);
  assert.match(fixture.elements.exportStatus.textContent,/failed/);
  assert.equal(fixture.transactions.length,2);
});
