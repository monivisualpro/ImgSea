'use strict';
// After the rename to "ImgSea" the packaged app would look for its data in a new folder and seem empty.
// If the old "Local AI Image Studio" folder exists and the new one does not, keep using the old one (nothing is copied, moved or deleted).
const path = require('path');
const LEGACY_NAMES = ['Local AI Image Studio'];

function pickUserData({ appData, current, exists }) {
  if (exists(current)) return current;
  for (const n of LEGACY_NAMES) { const p = path.join(appData, n); if (p !== current && exists(p)) return p; }
  return current;
}
module.exports = { pickUserData, LEGACY_NAMES };
