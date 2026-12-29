import { readFileSync } from "node:fs";
import { runInContext, createContext } from "node:vm";
import { webcrypto } from "node:crypto";
import { test, expect } from "vitest";

const code = readFileSync(new URL("../public/browser-compat.js", import.meta.url), "utf8");
function isolated(missing: boolean) {
  // Each test uses a fresh global to avoid modifying Node/Vitest's built-ins.
  const ctx = createContext({ DOMException, crypto: { getRandomValues: webcrypto.getRandomValues.bind(webcrypto) }, structuredClone: globalThis.structuredClone, setTimeout });
  runInContext("window=globalThis", ctx);
  if (missing) runInContext("delete Array.prototype.at; delete Array.prototype.findLast; delete Array.prototype.findLastIndex; delete Array.prototype.toSorted; delete Array.prototype.toSpliced; delete String.prototype.at; delete String.prototype.replaceAll; delete Object.hasOwn; delete window.structuredClone;", ctx);
  const native = runInContext("Array.prototype.at", ctx);
  runInContext(code, ctx);
  if (!missing) expect(runInContext("Array.prototype.at", ctx)).toBe(native);
  return ctx;
}
const cases = [
  '([1,2,3].at(-1)===3 && [1].at(2)===undefined && "abc".at(-2)==="b")',
  '([1,2,3,2].findLast(x=>x===2)===2 && [1,2,3,2].findLastIndex(x=>x===2)===3)',
  '(JSON.stringify([3,1,2].toSorted((a,b)=>a-b))==="[1,2,3]" && JSON.stringify([3,1,2].toSpliced(1,1,9))==="[3,9,2]")',
  '("a.a.".replaceAll(".","!") === "a!a!" && "a$a".replaceAll("$","!") === "a!a")',
  '(Object.hasOwn({x:1},"x")&&!Object.hasOwn({},"toString"))',
  '(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(crypto.randomUUID()))',
  '(()=>{let a={v:undefined};a.self=a;a.same=a;let b=structuredClone(a);return b!==a&&b.self===b&&b.same===b&&Object.hasOwn(b,"v")})()',
  '(()=>{let a=new Array(3);a[2]=5;let b=structuredClone(a);return b.length===3&&!(0 in b)&&b[2]===5})()',
  '(()=>{let a=new Map([[1,new Set([2])]]);return structuredClone(a).get(1).has(2)})()',
  '(()=>{let a=new Uint8Array([1,2]);let b=structuredClone({a,buffer:a.buffer});return b.a.buffer===b.buffer&&b.a[1]===2})()',
  '(()=>{try{structuredClone(()=>{});return false}catch(e){return e.name==="DataCloneError"}})()',
  '(()=>{let a=Object.create(null);Object.defineProperty(a,"__proto__",{value:{x:1},enumerable:true});let b=structuredClone(a);return Object.hasOwn(b,"__proto__")&&Object.getPrototypeOf(b)===Object.prototype})()',
];
cases.forEach((source, i) => test("missing browser API case " + (i + 1), () => expect(runInContext(source, isolated(true))).toBe(true)));
test("preserves native methods in a modern browser", () => { isolated(false); });
