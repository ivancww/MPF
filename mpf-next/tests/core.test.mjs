import {test} from 'node:test';
import assert from 'node:assert/strict';
import {previousMonth,weightedFer,simulate,periodStatus,validateDataset,sortedFunds} from '../core.mjs';
test('previous month uses Hong Kong time including year boundary',()=>{assert.equal(previousMonth(new Date('2026-01-01T00:01:00Z')),'2025-12');assert.equal(previousMonth(new Date('2026-01-31T16:01:00Z')),'2026-01')});
test('allocation must total 100 with every fee present',()=>{assert.equal(weightedFer([{weight:25,fer:2},{weight:75,fer:1}]),1.25);assert.equal(weightedFer([{weight:99,fer:1}]),null);assert.equal(weightedFer([{weight:100,fer:null}]),null)});
test('simulation handles zero return and contributions at month end',()=>{const r=simulate({assets:1000,monthly:100,years:1,gross:0,fee:0});assert.equal(r.value,2200);assert.equal(r.expenses,0);assert.equal(r.principal,2200)});
test('fee deduction and neutral lower comparison',()=>{const base={assets:100000,monthly:0,years:1,gross:0};const a=simulate({...base,fee:1}),b=simulate({...base,fee:2});assert.ok(Math.abs(a.value-99000)<1e-6);assert.ok(Math.abs(b.value-98000)<1e-6);assert.ok(b.value-a.value<0);assert.ok(Math.abs(b.expenses-2000)<1e-6)});
test('invalid values and dates fail closed',()=>{assert.throws(()=>simulate({assets:1,monthly:0,years:1,gross:-100,fee:0}));assert.equal(periodStatus('2026-02-30'),'invalid');assert.ok(validateDataset({funds:[]}).length)});
test('sorting retains negative return and missing last',()=>{const f=(name,v)=>({name,returns:{annualized:{1:v}}});assert.deepEqual(sortedFunds([f('a',null),f('b',-2),f('c',1)]).map(x=>x.name),['c','b','a'])});

test('manual import rejects mixed dates, duplicate keys and non-month-end reference',()=>{let f={providerId:'p',provider:'test',schemeId:'s',scheme:'test',fundId:'f',name:'test',category:'test',referenceDate:'2026-10-30'}; let d={referenceDate:'2026-10-30',expectedFundCount:2,expectedProviderCount:1,funds:[f,{...f,referenceDate:'2026-09-30'}]};let errors=validateDataset(d);assert.ok(errors.some(x=>x.includes('月結日')));assert.ok(errors.some(x=>x.includes('混合')));assert.ok(errors.some(x=>x.includes('重複')))});

test('semantic versions compare numerically rather than lexicographically',async()=>{const {compareVersions}=await import('../release.mjs');assert.equal(compareVersions('1.10.0','1.9.9'),1);assert.equal(compareVersions('1.2.0','1.2.0'),0);assert.equal(compareVersions('1.2','1.2.0'),null)});
