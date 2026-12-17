// node test/parser.test.js
const assert = require("assert"), fs = require("fs"), vm = require("vm");
const ctx = { Class: { create: () => function() {} }, TextDecoder };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(__dirname + "/../js/gedcom/parser.js", "utf8"), ctx);
const decode = (...parts) => ctx.GedcomParser.decode(new Uint8Array(Buffer.concat(parts.map(p => Buffer.from(p)))));

assert.strictEqual(decode("Hél"), "Hél");
assert.strictEqual(decode("0 HEAD\n1 CHAR ANSEL\n", [0xE2], "e", [0xA1]), "0 HEAD\n1 CHAR ANSEL\néŁ");
assert.strictEqual(decode("0 HEAD\n1 CHAR ANSI\n", [0xE9]), "0 HEAD\n1 CHAR ANSI\né");
assert.strictEqual(decode([0xFF, 0xFE, 0x41, 0x00]), "A");
assert.strictEqual(decode("0 HEAD\n1 CHAR ANSEL\n", [0xEA], "A", [0xC0, 0xF0], "c"), "0 HEAD\n1 CHAR ANSEL\nÅ°ç");
console.log("ok");
