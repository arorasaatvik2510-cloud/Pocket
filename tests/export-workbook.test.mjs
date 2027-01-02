import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import http from 'node:http';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');
const XLSX = require('xlsx');
assert.equal(XLSX.version, '0.20.3', 'Use the same SheetJS version pinned by the app');
const root = path.resolve(process.env.POCKETWISE_DIST || 'dist');
let browser, server, base, out;
const currentMonth = new Date().toISOString().slice(0,7);
const fixtures = [
  {id:'qa-1',date:currentMonth+'-01',title:'=1+1',type:'expense',category:'Education',amount:42.25,note:'@SUM(1)',created:1},
  {id:'qa-2',date:currentMonth+'-01',title:'Sample income',type:'income',category:'Allowance',amount:100,note:'Test data only',created:2},
  {id:'qa-3',date:'2020-01-01',title:'Earlier month',type:'expense',category:'Food',amount:19,note:'',created:3},
];
before(async()=>{
  out = process.env.QA_OUTPUT_DIR || await fs.mkdtemp(path.join(os.tmpdir(),'pocket-export-'));
  await fs.mkdir(out,{recursive:true});
  server = http.createServer(async(req,res)=>{
    try{
      const pathname=new URL(req.url,'http://127.0.0.1').pathname;
      const file=path.resolve(root,'.'+(pathname==='/'?'/index.html':pathname));
      if(!file.startsWith(root+path.sep)) {res.writeHead(403).end();return;}
      const ext=path.extname(file);
      res.setHeader('Content-Type',({'.html':'text/html','.js':'application/javascript','.css':'text/css'})[ext]||'application/octet-stream');
      res.end(await fs.readFile(file));
    }catch{res.writeHead(404).end();}
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  base='http://127.0.0.1:'+server.address().port;
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox']});
});
after(async()=>{await browser?.close();await new Promise(resolve=>server?.close(resolve));});
async function pageFor(t,currency,transactions=fixtures){
  const context=await browser.newContext({acceptDownloads:true,viewport:{width:390,height:844}});
  t.after(()=>context.close());
  await context.route('**/*',route=>route.request().url().startsWith(base+'/')?route.continue():route.abort());
  await context.addInitScript(({currency,transactions})=>{
    localStorage.setItem('pocketwise.transactions.v1',JSON.stringify(transactions));
    localStorage.setItem('pocketwise.currency.v1',currency);
    localStorage.setItem('pocketwise.budget.v1','1200');
    localStorage.setItem('pocketwise.budget.initial1200.v1','applied');
  },{currency,transactions});
  const page=await context.newPage();
  await page.goto(base+'/');
  await page.waitForFunction(()=>window.XLSX?.version==='0.20.3');
  const skip=page.getByRole('button',{name:'Skip',exact:true});
  if(await skip.isVisible())await skip.click();
  return page;
}
async function download(page,button,name){
  const pending=page.waitForEvent('download');
  await page.locator(button).click();
  const download=await pending;
  assert.match(download.suggestedFilename(),name.endsWith('.csv')?/\.csv$/:/\.xlsx$/);
  const destination=path.join(out,name);
  await download.saveAs(destination);
  return destination;
}
for(const currency of ['INR','USD']){
  test(currency+' actual browser XLSX download round-trips dates, numbers, formulas and safe text',async t=>{
    const page=await pageFor(t,currency);
    const file=await download(page,'#exportExcel',currency+'.xlsx');
    const book=XLSX.read(await fs.readFile(file),{type:'buffer',cellDates:true,cellNF:true});
    assert.deepEqual(book.SheetNames,['Dashboard','Transactions']);
    const d=book.Sheets.Dashboard,l=book.Sheets.Transactions;
    assert.equal(d.A4.v,'Monthly budget ('+currency+')');
    assert.equal(d.B5.v,42.25);assert.equal(d.B6.v,100);assert.equal(d.B7.v,1157.75);
    assert.match(d.B5.f,/SUMIFS/);assert.match(d.B7.f,/B4-B5/);
    assert.equal(l.E2.t,'n');assert.equal(l.E2.v,42.25);
    assert.ok(l.A2.v instanceof Date);assert.equal(l.E2.z,'"'+currency+' "#,##0.00');
    assert.equal(l.C2.v,'=1+1');assert.equal(l.C2.t,'s');assert.equal(l.C2.f,undefined);
    assert.equal(l.F2.v,'@SUM(1)');assert.equal(l.F2.f,undefined);
    assert.equal(l['!autofilter'].ref,'A1:F4');
    assert.match(await page.locator('#exportStatus').textContent(),/3 transactions/);
    assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem('pocketwise.transactions.v1'))),fixtures);
  });
}
test('empty workbook creates both sheets and valid zero balances',async t=>{
  const page=await pageFor(t,'INR',[]);
  const file=await download(page,'#exportExcel','empty.xlsx');
  const book=XLSX.read(await fs.readFile(file),{type:'buffer'});
  assert.deepEqual(book.SheetNames,['Dashboard','Transactions']);
  assert.equal(book.Sheets.Dashboard.B5.v,0);
  assert.equal(book.Sheets.Dashboard.B8.v,0);
  assert.equal(book.Sheets.Transactions['!ref'],'A1:F1');
});
test('real CSV download neutralises formula-like descriptions and notes',async t=>{
  const page=await pageFor(t,'INR');
  const file=await download(page,'#export','safe.csv');
  const csv=await fs.readFile(file,'utf8');
  assert.ok(csv.startsWith('\uFEFF'));
  assert.ok(csv.includes('"\'=1+1"'));assert.ok(csv.includes('"\'@SUM(1)"'));
});
