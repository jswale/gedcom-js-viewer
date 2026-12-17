// node test/date.test.js
const assert = require("assert"), fs = require("fs"), vm = require("vm");
const ctx = { navigator: { languages: ["fr"] } };
vm.createContext(ctx);
for (const f of ["const", "lang", "toolbox"]) vm.runInContext(fs.readFileSync(__dirname + "/../js/gedcom/" + f + ".js", "utf8"), ctx);
const box = ctx.GedcomToolbox.formatDate.bind(ctx.GedcomToolbox);
const event = ctx.GedcomToolbox.formatEventDate.bind(ctx.GedcomToolbox);

assert.strictEqual(event("31 DEC 1965"), "le 31 décembre 1965");
assert.strictEqual(event("1 MAY 1900"), "le 1er mai 1900");
assert.strictEqual(event("JUN 1900"), "en juin 1900");
assert.strictEqual(event("ABT 1930"), "vers 1930");
assert.strictEqual(box("BET 1900 AND 1910"), "entre 1900 et 1910");
assert.strictEqual(box("INT 1995 (from estimated age)"), "interprété 1995 (from estimated age)");
ctx.GedcomLang.setLanguage("de");
assert.strictEqual(event("3 MAR 1900"), "am 3. März 1900");
ctx.GedcomLang.setLanguage("en");
assert.strictEqual(event("BEF 2 FEB 44 B.C."), "before 2 February 44 BC");
console.log("ok");
