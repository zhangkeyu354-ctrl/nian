/* Missing API compatibility for older browsers; native implementations stay untouched. */
(function () {
  "use strict";
  function define(obj, name, fn) {
    if (typeof obj[name] !== "function") Object.defineProperty(obj, name, { value: fn, configurable: true, writable: true });
  }
  function integer(v) { var n = +v; return isNaN(n) || n === 0 ? 0 : n < 0 ? Math.ceil(n) : Math.floor(n); }
  function length(v) { return Math.max(0, Math.min(integer(v), 9007199254740991)); }
  function at(index) {
    if (this == null) throw new TypeError("at receiver");
    var n = length(this.length), i = integer(index);
    if (i < 0) i += n;
    return i < 0 || i >= n ? undefined : this[i];
  }
  define(Array.prototype, "at", at);
  define(String.prototype, "at", at);
  function findLast(value, predicate, receiver, index) {
    if (value == null || typeof predicate !== "function") throw new TypeError("findLast arguments");
    var o = Object(value);
    for (var i = length(o.length) - 1; i >= 0; i--) {
      var v = o[i]; if (predicate.call(receiver, v, i, o)) return index ? i : v;
    }
    return index ? -1 : undefined;
  }
  define(Array.prototype, "findLast", function (fn, self) { return findLast(this, fn, self, false); });
  define(Array.prototype, "findLastIndex", function (fn, self) { return findLast(this, fn, self, true); });
  define(Array.prototype, "toSorted", function (fn) { return Array.from(this).sort(fn); });
  define(Array.prototype, "toSpliced", function () { var a = Array.from(this); Array.prototype.splice.apply(a, arguments); return a; });
  define(Object, "hasOwn", function (o, p) { return Object.prototype.hasOwnProperty.call(o, p); });
  define(String.prototype, "replaceAll", function (search, replacement) {
    if (this == null) throw new TypeError("replaceAll receiver");
    if (search instanceof RegExp) {
      if (!search.global) throw new TypeError("replaceAll requires global RegExp");
      return String(this).replace(search, replacement);
    }
    var escaped = String(search).replace(/[.*+?^$\{\}()|[\]\\]/g, "\\$&");
    return String(this).replace(new RegExp(escaped, "g"), replacement);
  });
  // No Math.random() fallback for IDs.
  if (window.crypto && typeof window.crypto.getRandomValues === "function") {
    define(window.crypto, "randomUUID", function () {
      var b = new Uint8Array(16); window.crypto.getRandomValues(b);
      b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128;
      var h = Array.prototype.map.call(b, function (v) { return ("0" + v.toString(16)).slice(-2); }).join("");
      return h.slice(0,8)+"-"+h.slice(8,12)+"-"+h.slice(12,16)+"-"+h.slice(16,20)+"-"+h.slice(20);
    });
  }
  // Structured clone fallback for game snapshots: plain records, arrays and supported built-ins.
  // Preserve aliases, cycles, holes and undefined; reject unknown types/transfers instead of corrupting data.
  define(window, "structuredClone", function (value, options) {
    function fail() { throw new DOMException("Unsupported structured clone type", "DataCloneError"); }
    if (options && options.transfer && options.transfer.length) fail();
    var seen = new Map();
    function copy(v) {
      if (typeof v === "symbol" || typeof v === "function") fail();
      if (v === null || typeof v !== "object") return v;
      if (seen.has(v)) return seen.get(v);
      var result, proto = Object.getPrototypeOf(v);
      if (v instanceof Date) result = new Date(v.getTime());
      else if (v instanceof RegExp) result = new RegExp(v.source, v.flags);
      else if (v instanceof ArrayBuffer) result = v.slice(0);
      else if (ArrayBuffer.isView(v)) {
        var buffer = copy(v.buffer);
        result = v instanceof DataView ? new DataView(buffer, v.byteOffset, v.byteLength) : new v.constructor(buffer, v.byteOffset, v.length);
      } else if (Array.isArray(v)) result = new Array(v.length);
      else if (v instanceof Map) result = new Map();
      else if (v instanceof Set) result = new Set();
      else if (proto === Object.prototype || proto === null) result = {};
      else fail();
      seen.set(v, result);
      if (v instanceof Map) v.forEach(function (item, key) { result.set(copy(key), copy(item)); });
      else if (v instanceof Set) v.forEach(function (item) { result.add(copy(item)); });
      else if (Array.isArray(v) || proto === Object.prototype || proto === null) {
        Object.keys(v).forEach(function (key) {
          Object.defineProperty(result, key, { value: copy(v[key]), enumerable: true, configurable: true, writable: true });
        });
      }
      return result;
    }
    return copy(value);
  });
  if (typeof AbortSignal !== "undefined" && typeof AbortController !== "undefined") {
    define(AbortSignal, "timeout", function (ms) {
      var c = new AbortController();
      setTimeout(function () { c.abort(); }, ms);
      return c.signal;
    });
  }
})();
