'use strict';
const fs = require('fs');
const path = require('path');
const T = require('./time');
const { encrypt, decrypt, isEncrypted, encryptWithPassword, decryptWithPassword, isPasswordContainer } = require('./crypto');
const { Store } = require('./db');

class BackupManager {
  constructor({ dir, key, getStore }) {
    this.dir = dir;
    this.key = key;
    this.getStore = getStore;
    fs.mkdirSync(dir, { recursive: true });
  }

  list() {
    return fs.readdirSync(this.dir).filter((f) => f.endsWith('.rbk')).map((f) => {
      const st = fs.statSync(path.join(this.dir, f));
      const m = /^rasd-(\d{8})-(\d{6})-(\w+)\.rbk$/.exec(f);
      return { name: f, size: st.size, created: T.fmtDateTime(st.mtime), kind: m ? m[3] : 'manual' };
    }).sort((a, b) => b.name.localeCompare(a.name));
  }

  create(kind = 'manual') {
    const store = this.getStore();
    const raw = store.exportBytes();
    const d = new Date();
    const stamp = `${T.fmtDate(d).replace(/-/g, '')}-${T.pad(d.getHours())}${T.pad(d.getMinutes())}${T.pad(d.getSeconds())}`;
    let name = `rasd-${stamp}-${kind}.rbk`;
    let i = 1;
    while (fs.existsSync(path.join(this.dir, name))) name = `rasd-${stamp}-${kind}${i++}.rbk`;
    fs.writeFileSync(path.join(this.dir, name), this.key ? encrypt(raw, this.key) : raw);
    return { name };
  }

  prune(keep) {
    const auto = this.list().filter((b) => b.kind === 'auto' || b.kind === 'exit' || b.kind === 'startup');
    for (const b of auto.slice(Math.max(1, keep))) {
      try { fs.unlinkSync(path.join(this.dir, b.name)); } catch (_) { /* ignore */ }
    }
  }

  lastAutoTime() {
    const b = this.list().find((x) => x.kind === 'auto' || x.kind === 'startup');
    return b ? T.parseDateTime(b.created) : null;
  }

  /** Read a local backup and return raw sqlite bytes after validating it. */
  async readLocal(name) {
    const safe = path.basename(name);
    const buf = fs.readFileSync(path.join(this.dir, safe));
    const raw = isEncrypted(buf) ? decrypt(buf, this.key) : buf;
    await this.validate(raw);
    return raw;
  }

  async validate(raw) {
    const s = await Store.fromBytes(raw);
    const ok = s.get("SELECT name FROM sqlite_master WHERE type='table' AND name='teachers'");
    s.db.close();
    if (!ok) throw Object.assign(new Error('INVALID_BACKUP_FILE'), { code: 'INVALID_BACKUP_FILE' });
  }

  portableBuffer(password) {
    if (!password || String(password).length < 4) throw Object.assign(new Error('WEAK_PASSWORD'), { code: 'WEAK_PASSWORD' });
    return encryptWithPassword(this.getStore().exportBytes(), password);
  }

  exportPortable(filePath, password) { fs.writeFileSync(filePath, this.portableBuffer(password)); }

  async readPortable(filePath, password) { return this.readPortableBuffer(fs.readFileSync(filePath), password); }

  async readPortableBuffer(buf, password) {
    let raw;
    if (isPasswordContainer(buf)) {
      try { raw = decryptWithPassword(buf, password); } catch (e) { throw Object.assign(new Error(e.message), { code: e.message }); }
    } else if (isEncrypted(buf) && this.key) {
      try { raw = decrypt(buf, this.key); } catch (e) { throw Object.assign(new Error('INVALID_BACKUP_FILE'), { code: 'INVALID_BACKUP_FILE' }); }
    } else {
      raw = buf; // plain sqlite file
    }
    try { await this.validate(raw); } catch (e) { throw Object.assign(new Error('INVALID_BACKUP_FILE'), { code: 'INVALID_BACKUP_FILE' }); }
    return raw;
  }
}

module.exports = { BackupManager };
