'use strict';

const fs = require('fs');
const path = require('path');
const { sha256Canonical } = require('./canonical-json');
const { validateTrackingStagingItem } = require('./tracking-run-staging');
const { TRACKING_PARSER_VERSION } = require('./tracking-json');
const { policy } = require('./policy-engine');

class TrackingCheckpoint {
  constructor(filePath, binding) {
    this.filePath = filePath;
    this.binding = sha256Canonical({
      ...binding,
      parser: TRACKING_PARSER_VERSION,
      classification: policy.dataVersion,
    });
    this.items = {};
    if (!fs.existsSync(filePath)) return;
    const stored = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    const { checksum, ...body } = stored;
    if (checksum !== sha256Canonical(body))
      throw new Error(
        'Tracking checkpoint integrity check failed. Discard incomplete work explicitly before retrying.',
      );
    if (body.binding !== this.binding) return; // Different input/account/parser: no reuse.
    for (const entry of Object.values(body.items || {})) {
      validateTrackingStagingItem(entry.item, 'checkpoint');
      if (entry.semantics?.passed !== true)
        throw new Error('Tracking checkpoint contains unverified evidence.');
    }
    this.items = body.items;
  }
  get(pin) {
    const entry = this.items[pin];
    // Resume recent work only; old unfinished runs need fresh tracking evidence.
    return entry && Date.now() - Date.parse(entry.savedAt) < 86400000
      ? entry
      : null;
  }
  save(item, semantics) {
    validateTrackingStagingItem(item, 'checkpoint-save');
    if (semantics?.passed !== true) return;
    this.items[item.pin] = {
      item,
      semantics,
      savedAt: new Date().toISOString(),
    };
    const body = { version: 1, binding: this.binding, items: this.items };
    fs.mkdirSync(path.dirname(this.filePath), { recursive: true, mode: 0o700 });
    const temporary = `${this.filePath}.tmp`;
    const fd = fs.openSync(temporary, 'w', 0o600);
    try {
      fs.writeFileSync(
        fd,
        JSON.stringify({ ...body, checksum: sha256Canonical(body) }),
      );
      fs.fsyncSync(fd);
    } finally {
      fs.closeSync(fd);
    }
    fs.renameSync(temporary, this.filePath);
  }
  clear() {
    fs.rmSync(this.filePath, { force: true });
  }
}
module.exports = { TrackingCheckpoint };
