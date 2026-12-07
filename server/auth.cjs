'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const M = require('../app/model.js');
class ApiError extends Error { constructor(status, message) { super(message); this.status = status; } }
const need = (ok, message, status = 400) => { if (!ok) throw new ApiError(status, message); };
const publicUser = u => ({ id: u.id, username: u.username, name: u.name, role: u.role, active: u.active, mustChangePassword: u.mustChangePassword, createdAt: u.createdAt });
class AuthStore {
  constructor(folder, persistence) {
    this.persistence = persistence;
    this.file = path.join(folder, 'users.json'); this.sessions = new Map(); this.attempts = new Map();
    need(!fs.existsSync(this.file) || fs.statSync(this.file).size <= 20 * 1024 * 1024, 'ملف الحسابات كبير أو غير سليم');
    this.data = persistence.readAuth() || { schema: 1, users: [], audit: [] };
    need(this.data.schema === 1 && Array.isArray(this.data.users) && Array.isArray(this.data.audit), 'ملف المستخدمين غير سليم');
    need(this.data.users.length <= 200 && this.data.audit.length <= 5000, 'ملف المستخدمين أكبر من الحد المدعوم');
    const names = new Set(), ids = new Set();
    for (const u of this.data.users) {
      const name = this.username(u.username); this.name(u.name);
      need(typeof u.id === 'string' && u.id.length > 0 && u.id.length <= 100 && !ids.has(u.id) && !names.has(name), 'معرف مستخدم مكرر أو غير سليم'); ids.add(u.id); names.add(name);
      need(['admin', 'staff', 'accountant', 'sales', 'cashier'].includes(u.role) && typeof u.active === 'boolean' && typeof u.mustChangePassword === 'boolean' && typeof u.stamp === 'string' && u.stamp.length > 0 && u.stamp.length <= 100, 'بيانات مستخدم غير سليمة');
      need(u.username === name && M.validStamp(u.createdAt), 'اسم دخول أو تاريخ حساب غير سليم');
      const salt = typeof u.salt === 'string' ? Buffer.from(u.salt, 'base64') : Buffer.alloc(0), hash = typeof u.hash === 'string' ? Buffer.from(u.hash, 'base64') : Buffer.alloc(0);
      need(Number.isInteger(u.iterations) && u.iterations >= 100000 && u.iterations <= 2000000 && salt.length >= 16 && salt.length <= 64 && hash.length === 32 && salt.toString('base64') === u.salt && hash.toString('base64') === u.hash, 'بيانات كلمة مرور غير سليمة');
    }
    const auditIds = new Set();
    for (const row of this.data.audit) {
      need(row && typeof row === 'object' && typeof row.id === 'string' && row.id.length > 0 && row.id.length <= 100 && !auditIds.has(row.id), 'معرف عملية حسابات غير سليم'); auditIds.add(row.id);
      for (const [key, max, required] of [['userId', 100, true], ['userName', 120, true], ['type', 80, true], ['reference', 100, false]]) need(typeof row[key] === 'string' && row[key].length <= max && (!required || row[key].trim().length > 0), 'بيانات سجل الحسابات غير سليمة');
      need(M.validStamp(row.at), 'تاريخ سجل الحسابات غير سليم');
    }
    need(!this.data.users.length || this.data.users.some(x => x.active && x.role === 'admin'), 'لا يوجد مدير نشط في ملف المستخدمين');
  }
  get setupRequired() { return this.data.users.length === 0; }
  save(next) {
    this.persistence.writeAuth(next); this.data = next;
  }
  event(data, user, type, reference = '') {
    data.audit.push({ id: crypto.randomUUID(), userId: user.id, userName: user.name, type, reference, at: new Date().toISOString() }); data.audit = data.audit.slice(-5000);
  }
  username(value) { need(typeof value === 'string' && /^[a-zA-Z0-9_.-]{3,40}$/.test(value.trim()), 'اسم الدخول من ٣ إلى ٤٠ حرفًا إنجليزيًا أو رقمًا أو . _ -'); return value.trim().toLowerCase(); }
  name(value) { need(typeof value === 'string' && value.trim().length > 0 && value.trim().length <= 120, 'راجع اسم المستخدم'); return value.trim(); }
  password(value) { need(typeof value === 'string' && value.length >= 3 && value.length <= 128 && value.trim().length > 0, 'كلمة المرور من ٣ إلى ١٢٨ خانة؛ يمكن استخدام ٣ أرقام'); return value; }
  credentials(password) {
    const salt = crypto.randomBytes(24).toString('base64'), iterations = 600000;
    return { salt, iterations, hash: crypto.pbkdf2Sync(this.password(password), Buffer.from(salt, 'base64'), iterations, 32, 'sha256').toString('base64') };
  }
  verify(user, password) {
    if (typeof password !== 'string' || password.length > 128) return false;
    const salt = user ? Buffer.from(user.salt, 'base64') : Buffer.alloc(24);
    const actual = crypto.pbkdf2Sync(password, salt, user ? user.iterations : 600000, 32, 'sha256');
    return !!user && crypto.timingSafeEqual(actual, Buffer.from(user.hash, 'base64'));
  }
  issue(user) {
    const session = crypto.randomBytes(32).toString('base64url'), now = Date.now();
    for (const [key, x] of this.sessions) {
      const u = this.data.users.find(u => u.id === x.userId);
      if (!u || !u.active || u.stamp !== x.stamp || now - x.last > 1800000 || now - x.issued > 28800000) this.sessions.delete(key);
    }
    need(this.sessions.size < 200, 'عدد جلسات مفتوحة كبير؛ أغلق جلسات قديمة', 429);
    this.sessions.set(session, { userId: user.id, stamp: user.stamp, last: now, issued: now });
    return { session, user: publicUser(user) };
  }
  user(session, allowChange = false, touch = true) {
    const x = this.sessions.get(session), now = Date.now();
    const u = x && this.data.users.find(z => z.id === x.userId);
    if (!x || !u || !u.active || x.stamp !== u.stamp || now - x.last > 1800000 || now - x.issued > 28800000) {
      this.sessions.delete(session); throw new ApiError(401, 'انتهت الجلسة؛ سجّل الدخول من جديد');
    }
    need(allowChange || !u.mustChangePassword, 'غيّر كلمة المرور المؤقتة أولًا', 428);
    if (touch) x.last = now;
    return u;
  }
  setup(p) {
    need(this.setupRequired, 'تم إنشاء حساب المدير بالفعل', 409);
    const u = { id: crypto.randomUUID(), username: this.username(p.username), name: this.name(p.name), role: 'admin', active: true,
      mustChangePassword: false, stamp: crypto.randomUUID(), createdAt: new Date().toISOString(), ...this.credentials(p.password) };
    const next = structuredClone(this.data); next.users.push(u); this.event(next, u, 'userSetup', u.username); this.save(next); return this.issue(u);
  }
  login(p) {
    const key = typeof p.username === 'string' ? p.username.trim().toLowerCase().slice(0, 80) : '', now = Date.now();
    const attempt = this.attempts.get(key) || { count: 0, since: now, until: 0 };
    need(now >= attempt.until, 'محاولات كثيرة؛ انتظر دقيقة ثم حاول مرة أخرى', 429);
    const u = this.data.users.find(x => x.username === key);
    if (!this.verify(u, p.password) || !u || !u.active) {
      if (now - attempt.since > 900000) { attempt.count = 0; attempt.since = now; }
      attempt.count++; if (attempt.count >= 5) attempt.until = now + 60000;
      if (this.attempts.size >= 500) this.attempts.delete(this.attempts.keys().next().value); this.attempts.set(key, attempt);
      throw new ApiError(401, 'اسم المستخدم أو كلمة المرور غير صحيحة');
    }
    this.attempts.delete(key); const next = structuredClone(this.data); this.event(next, u, 'login'); this.save(next); return this.issue(u);
  }
  logout(session) { const u = this.user(session, true, false); const next = structuredClone(this.data); this.event(next, u, 'logout'); this.save(next); this.sessions.delete(session); }
  list() { return this.data.users.map(publicUser); }
  manage(actor, p) {
    need(actor.role === 'admin', 'هذه العملية متاحة للمدير فقط', 403);
    const next = structuredClone(this.data); let u, previousUsername;
    if (p.action === 'create') {
      need(next.users.length < 200, 'الحد الأقصى ٢٠٠ مستخدم'); const username = this.username(p.username);
      need(!next.users.some(x => x.username === username), 'اسم الدخول مستخدم بالفعل');
      need(['admin', 'staff', 'accountant', 'sales', 'cashier'].includes(p.role), 'حدد الصلاحية');
      u = { id: crypto.randomUUID(), username, name: this.name(p.name), role: p.role, active: true, mustChangePassword: true,
        stamp: crypto.randomUUID(), createdAt: new Date().toISOString(), ...this.credentials(p.password) }; next.users.push(u);
    } else {
      u = next.users.find(x => x.id === p.id); need(u, 'المستخدم غير موجود');
      if(p.expectedUser!==undefined){const actual=publicUser(u);need(p.expectedUser&&typeof p.expectedUser==='object'&&!Array.isArray(p.expectedUser)&&Object.keys(p.expectedUser).length===Object.keys(actual).length&&Object.keys(actual).every(k=>actual[k]===p.expectedUser[k]),'هذا المستخدم اتعدل في نافذة أخرى. افتح أحدث بياناته قبل الحفظ',409);}
      if (p.action === 'update') {
        need(['admin', 'staff', 'accountant', 'sales', 'cashier'].includes(p.role) && typeof p.active === 'boolean', 'راجع الصلاحية والحالة');
        need(actor.id !== u.id || p.role === u.role && p.active === u.active, 'لا يمكنك تعطيل حسابك أو تغيير صلاحيتك من هنا');
        const username = p.username === undefined ? u.username : this.username(p.username);
        need(!next.users.some(x => x.id !== u.id && x.username === username), 'اسم الدخول مستخدم بالفعل');
        previousUsername = u.username;
        if (u.role !== p.role || u.active !== p.active || u.username !== username && actor.id !== u.id) u.stamp = crypto.randomUUID();
        u.username = username; u.name = this.name(p.name); u.role = p.role; u.active = p.active;
      } else if (p.action === 'reset') {
        need(actor.id !== u.id, 'استخدم تغيير كلمة المرور لحسابك'); Object.assign(u, this.credentials(p.password)); u.mustChangePassword = true; u.stamp = crypto.randomUUID();
      } else throw new ApiError(400, 'عملية مستخدم غير معروفة');
    }
    need(next.users.some(x => x.active && x.role === 'admin'), 'يجب الإبقاء على مدير نشط واحد على الأقل');
    this.event(next, actor, 'user-' + p.action, previousUsername && previousUsername !== u.username ? previousUsername + ' → ' + u.username : u.username); this.save(next); return this.list();
  }
  change(session, p) {
    const actor = this.user(session, true); need(this.verify(actor, p.currentPassword), 'كلمة المرور الحالية غير صحيحة');
    need(p.password !== p.currentPassword, 'اختر كلمة مرور جديدة');
    const next = structuredClone(this.data), u = next.users.find(x => x.id === actor.id);
    Object.assign(u, this.credentials(p.password)); u.mustChangePassword = false; u.stamp = crypto.randomUUID();
    this.event(next, u, 'passwordChange'); this.save(next);
    for (const [key, s] of this.sessions) if (s.userId === u.id) this.sessions.delete(key);
    return this.issue(u);
  }
}
module.exports = { AuthStore, ApiError, publicUser, need };
