import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {BASE_CATALOG} from '../packages/shared/src/ca/ca-catalog.ts';
const raw=JSON.parse(readFileSync(new URL('../docs/cascadia/基础版板块.json',import.meta.url),'utf8'));
const checks=JSON.parse(readFileSync(new URL('./组件自检.json',import.meta.url),'utf8'));
assert.deepEqual(BASE_CATALOG,raw); const {tiles,starters}=raw;
assert.equal(tiles.length,85); assert.equal(starters.length,5);
const all=tiles.concat(starters.flatMap(s=>s.cells.map(c=>c.tile)));
assert.equal(new Set(all.map(t=>t.id)).size,100);
const {animalOrder:A,terrainOrder:H}=checks;
const count=f=>tiles.filter(f).length;
assert.equal(count(t=>t.keystone),25);
assert.deepEqual([1,2,3].map(n=>count(t=>t.allows.length===n)),[25,45,15]);
assert.deepEqual(H.map(h=>count(t=>t.edges.includes(h))),Array(5).fill(29));
assert.deepEqual(A.map(a=>H.map(h=>count(t=>t.allows.includes(a)&&t.edges.includes(h)))),checks.iconsByTerrain);
assert.deepEqual(A.map(a=>H.map(h=>count(t=>t.keystone&&t.allows.includes(a)&&t.edges.includes(h)))),checks.keystoneByTerrain);
assert.deepEqual(A.map(a=>A.map(b=>count(t=>t.allows.includes(a)&&t.allows.includes(b)))),checks.animalCoOccurrence);
for(const s of starters){assert.deepEqual(s.cells.map(c=>[c.q,c.r,c.rotation]),[[0,0,0],[-1,1,0],[0,1,0]]);assert.deepEqual(s.cells.map(c=>c.tile.allows.length),[1,3,2]);}
for(const t of all){assert.equal(t.edges.length,6);const habitats=new Set(t.edges);assert.equal(habitats.size,t.keystone?1:2);if(!t.keystone){for(const h of habitats)assert.equal(t.edges.filter(x=>x===h).length,3);assert.equal(t.edges.filter((h,i)=>h!==t.edges[(i+5)%6]).length,2);}}
console.log('通过：85 枚抽取板；5 枚固定三联起始板；100 个唯一格号；75 格物种与地形统计；六边连续；组件模块与 JSON 相同。');
