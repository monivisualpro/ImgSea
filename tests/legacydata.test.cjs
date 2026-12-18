const assert = require('assert'); const path = require('path');
const { pickUserData } = require('../electron/legacyData.cjs');
const A = path.join('C:', 'AppData'), NEW = path.join(A, 'ImgSea'), OLD = path.join(A, 'Local AI Image Studio');
const ex = (set) => (p) => set.includes(p);
let n = 0; const t = (f) => { f(); n++; };
t(() => assert.equal(pickUserData({ appData: A, current: NEW, exists: ex([OLD]) }), OLD));          // upgrade: keep the old data
t(() => assert.equal(pickUserData({ appData: A, current: NEW, exists: ex([OLD, NEW]) }), NEW));    // new folder already in use
t(() => assert.equal(pickUserData({ appData: A, current: NEW, exists: ex([]) }), NEW));            // fresh install
t(() => assert.equal(pickUserData({ appData: A, current: OLD, exists: ex([OLD]) }), OLD));
console.log(`legacydata: ${n} passed`);
