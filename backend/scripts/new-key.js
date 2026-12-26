// Make a key from the terminal. Use: npm run newkey -- 30 "cliente juan"
import { makeRecord, randomKey } from "../src/license.js";
import { getKey, putKey } from "../src/store.js";

const days = Number(process.argv[2] ?? 30);
const note = process.argv[3] || "";
let key;
do {
  key = randomKey("RIXXY");
} while (getKey(key));

const record = putKey(makeRecord({ key, days, note, deviceLimit: 1 }));
console.log(JSON.stringify(record, null, 2));
