import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const html=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8');
test('all inline scripts compile without executing network or user data actions',()=>{
  const scripts=[...html.matchAll(/<script\b(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)];
  assert.ok(scripts.length >= 2);
  for (const [,source] of scripts) new vm.Script(source);
});
test('ledger controls and storage keys are preserved',()=>{
  for(const id of ['txForm','balance','income','expenses','count','budgetLabel','budgetHint','historyModal','ledgerSheetModal','export','exportExcel','monthFilter','typeFilter']) assert.match(html,new RegExp('id="'+id+'"'));
  for(const k of ['transactions','currency','budget']) assert.ok(html.includes('pocketwise.'+k+'.v1'));
  assert.match(html,/src="\.\/src\/main\.ts"/);
});
test('keyboard affordances point to the correct view and reflect selected type',()=>{
  assert.match(html,/href="#ledger-content"/);
  assert.match(html,/id="ledger-content" tabindex="-1"/);
  assert.match(html,/id="expenseType"[^>]+aria-pressed="true"/);
  assert.match(html,/id="incomeType"[^>]+aria-pressed="false"/);
  assert.match(html,/setAttribute\('aria-pressed', String\(t === 'expense'\)\)/);
  assert.match(html,/setAttribute\('aria-pressed', String\(t === 'income'\)\)/);
  assert.match(html,/modal.contains\(document.activeElement\)/);
});
test('private ledger uses responsive layout and reduced motion',()=>{
  assert.match(html,/Private Ledger/);
  assert.match(html,/@media \(max-width: 760px\)/);
  assert.match(html,/@media \(max-width: 420px\)/);
  assert.match(html,/@media \(prefers-reduced-motion: reduce\)/);
  assert.match(html,/No cloud sync/);
});
