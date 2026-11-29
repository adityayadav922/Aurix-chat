import 'dotenv/config';
import crypto from 'crypto';
import fs from 'fs';
import http from 'http';
import path from 'path';
import express from 'express';
import multer from 'multer';
import { WebSocket, WebSocketServer } from 'ws';
import { createServer as createViteServer } from 'vite';
import { ALL_COUNTRIES, COUNTRY_BY_CODE } from './src/data/countries';
import { db, initSchema } from './server/db';
import {
  AuthedRequest,
  clearSessionCookie,
  createSession,
  extractTokenFromRequest,
  generateBase32Secret,
  generateNumericOtp,
  getSessionUserId,
  hashPassword,
  parseCookies,
  requireAuth,
  revokeSession,
  SESSION_COOKIE_NAME,
  setSessionCookie,
  sha256,
  verifyPassword,
  verifyTotpCode,
} from './server/auth';
import { generateQuickRepliesWithGemini, translateWithGemini } from './server/gemini';
import {
  areFriends,
  getCallHistoryForUser,
  getConversationForUser,
  getCountryOnlineCounts,
  getMutualFriendsCount,
  getNotificationsForUser,
  getPostsForUser,
  getUserById,
  hydrateMessage,
  hydratePost,
  isBlockedBetween,
  parsePrivacy,
  toAuthUser,
  toPublicUser,
} from './server/queries';
import { seedCallLogsIfEmpty, seedIfEmpty, seedPostsIfEmpty } from './server/seed';

initSchema();
seedIfEmpty();
seedPostsIfEmpty();
seedCallLogsIfEmpty();

const app = express();
const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/ws' });

app.set('trust proxy', 1);
app.use(express.json({ limit: '2mb' }));

// Upload storage setup
const UPLOAD_DIR = path.resolve(process.cwd(), 'uploads');
if (!fs.existsSync(UPLOAD_DIR)) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

const ALLOWED_MIME_PREFIXES = ['image/', 'video/', 'audio/'];
const ALLOWED_DOC_MIMES = new Set([
  'application/pdf',
  'text/plain',
  'text/csv',
  'application/json',
  'application/zip',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
]);

const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, UPLOAD_DIR),
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname).replace(/[^a-zA-Z0-9.]/g, '').slice(0, 12);
      cb(null, `${Date.now()}_${crypto.randomBytes(6).toString('hex')}${ext}`);
    },
  }),
  limits: { fileSize: 25 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ok =
      ALLOWED_MIME_PREFIXES.some((p) => file.mimetype.startsWith(p)) ||
      ALLOWED_DOC_MIMES.has(file.mimetype);
    if (!ok) {
      cb(new Error('Unsupported file type'));
      return;
    }
    cb(null, true);
  },
});

app.use('/uploads', (_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  next();
}, express.static(UPLOAD_DIR));

// CSRF / Origin protection for state-changing API routes
app.use('/api', (req, res, next) => {
  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
    const origin = req.headers.origin;
    const rawForwarded = Array.isArray(req.headers['x-forwarded-host'])
      ? req.headers['x-forwarded-host'][0]
      : req.headers['x-forwarded-host'];
    const forwardedHost = rawForwarded ? rawForwarded.split(',')[0].trim() : undefined;
    const rawHost = req.headers.host;
    if (origin && (forwardedHost || rawHost)) {
      try {
        const originHost = new URL(origin).host;
        const matchesHost =
          originHost === forwardedHost ||
          originHost === rawHost ||
          origin.includes('localhost') ||
          origin.includes('127.0.0.1');
        if (!matchesHost) {
          res.status(403).json({ error: 'Cross-origin request blocked' });
          return;
        }
      } catch {
        res.status(403).json({ error: 'Invalid origin header' });
        return;
      }
    }
  }
  next();
});

// WebSocket connection registry
const userSockets = new Map<string, Set<WebSocket>>();
const socketSubscriptions = new Map<WebSocket, Set<string>>();

function sendToUser(userId: string, payload: Record<string, unknown>): void {
  const sockets = userSockets.get(userId);
  if (!sockets) return;
  const raw = JSON.stringify(payload);
  for (const ws of sockets) {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(raw);
    }
  }
}

function broadcastAll(payload: Record<string, unknown>): void {
  const raw = JSON.stringify(payload);
  for (const sockets of userSockets.values()) {
    for (const ws of sockets) {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(raw);
      }
    }
  }
}

function broadcastToConversation(convId: string, payload: Record<string, unknown>): void {
  const conv = db.prepare(`SELECT type FROM conversations WHERE id = ?`).get(convId) as
    | { type: string }
    | undefined;
  const members = db
    .prepare(`SELECT userId FROM conversation_members WHERE conversationId = ?`)
    .all(convId) as Array<{ userId: string }>;

  const sentUsers = new Set<string>();
  for (const m of members) {
    sendToUser(m.userId, payload);
    sentUsers.add(m.userId);
  }

  // Also deliver to users actively viewing a public country/community room
  if (conv && (conv.type === 'country' || conv.type === 'community' || conv.type === 'broadcast')) {
    const raw = JSON.stringify(payload);
    for (const [ws, subs] of socketSubscriptions.entries()) {
      if (subs.has(convId) && ws.readyState === WebSocket.OPEN) {
        const uid = (ws as any).userId as string | undefined;
        if (!uid || !sentUsers.has(uid)) {
          ws.send(raw);
        }
      }
    }
  }
}

function broadcastCountryOnlineCounts(): void {
  const counts = getCountryOnlineCounts();
  broadcastAll({ type: 'countries:online', counts });
}

function broadcastUserPresence(targetUserId: string): void {
  const target = getUserById(targetUserId);
  if (!target) return;
  const privacy = parsePrivacy(target.privacy);
  const online = Boolean(target.isOnline);
  const lastSeen = target.lastSeen || null;

  for (const [viewerId, sockets] of userSockets.entries()) {
    if (isBlockedBetween(viewerId, targetUserId)) continue;
    const isSelf = viewerId === targetUserId;
    const canSee =
      isSelf ||
      privacy.whoCanSeeOnline === 'everyone' ||
      (privacy.whoCanSeeOnline === 'friends' && areFriends(viewerId, targetUserId));

    const raw = JSON.stringify({
      type: 'presence:update',
      userId: targetUserId,
      isOnline: canSee ? online : false,
      lastSeen: canSee ? lastSeen : null,
    });
    for (const ws of sockets) {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(raw);
      }
    }
  }
}

// Spam / flood detector per user
const recentMessageTimestamps = new Map<string, number[]>();
function checkSpamAndSanitize(userId: string, content: string): string | null {
  const now = Date.now();
  const list = (recentMessageTimestamps.get(userId) || []).filter((t) => now - t < 10_000);
  if (list.length >= 12) {
    return 'Rate limit exceeded: please slow down sending messages.';
  }
  list.push(now);
  recentMessageTimestamps.set(userId, list);

  if (/javascript:|data:text\/html/i.test(content)) {
    return 'Message blocked by automated safety filter (unsafe URI scheme).';
  }
  return null;
}

function ensureCountryRoom(countryCode: string, creatorId: string): string {
  const code = countryCode.toUpperCase();
  const convId = `room_country_${code}`;
  const existing = db.prepare(`SELECT id FROM conversations WHERE id = ?`).get(convId);
  if (!existing) {
    const c = COUNTRY_BY_CODE[code];
    const title = c ? `${c.name} Public Room` : `${code} Public Room`;
    const desc = c
      ? `Open real-time community room for ${c.name} (${c.continent}).`
      : `Public room for ${code}`;
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO conversations (id, type, title, description, avatarUrl, countryCode, disappearingSeconds, encrypted, createdBy, createdAt, updatedAt)
       VALUES (?, 'country', ?, ?, '', ?, 0, 0, ?, ?, ?)`
    ).run(convId, title, desc, code, creatorId, now, now);
  }
  db.prepare(
    `INSERT OR IGNORE INTO conversation_members (conversationId, userId, role, unreadCount, muted, archived, lastReadAt)
     VALUES (?, ?, 'member', 0, 0, 0, ?)`
  ).run(convId, creatorId, new Date().toISOString());
  return convId;
}

// ========================
// AUTH ROUTES
// ========================

app.post('/api/auth/register', (req, res) => {
  const { email, password, username, fullName, countryCode, nativeLanguage } = req.body || {};
  if (!email || !password || !username || !fullName) {
    res.status(400).json({ error: 'Email, password, username, and full name are required.' });
    return;
  }
  if (String(password).length < 8) {
    res.status(400).json({ error: 'Password must be at least 8 characters.' });
    return;
  }

  const cleanEmail = String(email).trim().toLowerCase();
  const cleanUsername = String(username)
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._]/g, '');
  if (cleanUsername.length < 3) {
    res.status(400).json({ error: 'Username must contain at least 3 valid characters.' });
    return;
  }

  const dup = db
    .prepare(`SELECT id FROM users WHERE email = ? OR username = ?`)
    .get(cleanEmail, cleanUsername);
  if (dup) {
    res.status(409).json({ error: 'Email or username is already registered.' });
    return;
  }

  const validCountry = COUNTRY_BY_CODE[String(countryCode || 'US').toUpperCase()]?.code || 'US';
  const id = `usr_${crypto.randomUUID().slice(0, 12)}`;
  const now = new Date().toISOString();
  const recoveryCode = crypto.randomBytes(6).toString('hex').toUpperCase();
  const defaultPrivacy = {
    showCountry: true,
    allowDiscovery: true,
    whoCanMessage: 'everyone',
    whoCanSeeOnline: 'everyone',
    whoCanSendFriendRequests: 'everyone',
  };

  db.prepare(
    `INSERT INTO users (
      id, email, passwordHash, username, fullName, bio, avatarUrl, coverUrl,
      countryCode, nativeLanguage, learningLanguages, interests, socialLinks,
      verified, emailVerified, twoFactorEnabled, recoveryCodeHash, themePreference,
      preferredLanguage, autoTranslate, isOnline, lastSeen, privacy, createdAt
    ) VALUES (?, ?, ?, ?, ?, '', '', '/src/assets/images/cover_global_horizon.jpg', ?, ?, '[]', '[]', '{}', 0, 0, 0, ?, 'dark', ?, 0, 1, ?, ?, ?)`
  ).run(
    id,
    cleanEmail,
    hashPassword(String(password)),
    cleanUsername,
    String(fullName).trim().slice(0, 64),
    validCountry,
    String(nativeLanguage || 'en'),
    sha256(recoveryCode),
    String(nativeLanguage || 'en'),
    now,
    JSON.stringify(defaultPrivacy),
    now
  );

  // Auto-join AURIX Global Dispatch & user's country room
  db.prepare(
    `INSERT OR IGNORE INTO conversation_members (conversationId, userId, role, unreadCount, muted, archived, lastReadAt)
     VALUES ('conv_bcast_aurix', ?, 'member', 1, 0, 0, ?)`
  ).run(id, now);
  ensureCountryRoom(validCountry, id);

  const session = createSession(id);
  setSessionCookie(res, session.token);
  const userRow = getUserById(id)!;

  broadcastCountryOnlineCounts();
  broadcastUserPresence(id);
  res.status(201).json({
    token: session.token,
    user: toAuthUser(userRow),
    recoveryCode,
  });
});

app.post('/api/auth/login', (req, res) => {
  const { email, password, twoFactorCode } = req.body || {};
  if (!email || !password) {
    res.status(400).json({ error: 'Email and password are required.' });
    return;
  }
  const cleanEmail = String(email).trim().toLowerCase();
  const userRow = db.prepare(`SELECT * FROM users WHERE email = ?`).get(cleanEmail) as any;
  if (!userRow || !verifyPassword(String(password), userRow.passwordHash)) {
    res.status(401).json({ error: 'Invalid email or password.' });
    return;
  }

  if (userRow.twoFactorEnabled) {
    if (!twoFactorCode) {
      res.json({ requiresTwoFactor: true });
      return;
    }
    if (!userRow.twoFactorSecret || !verifyTotpCode(userRow.twoFactorSecret, String(twoFactorCode))) {
      res.status(401).json({ error: 'Invalid 2FA authenticator code.' });
      return;
    }
  }

  db.prepare(`UPDATE users SET isOnline = 1, lastSeen = ? WHERE id = ?`).run(
    new Date().toISOString(),
    userRow.id
  );

  const session = createSession(userRow.id);
  setSessionCookie(res, session.token);
  broadcastCountryOnlineCounts();
  broadcastUserPresence(userRow.id);
  res.json({ token: session.token, user: toAuthUser(getUserById(userRow.id)!) });
});

app.post('/api/auth/demo', (req, res) => {
  const { account } = req.body || {};
  const targetId = account === 'mateo' ? 'usr_mateo' : 'usr_aria';
  const userRow = getUserById(targetId);
  if (!userRow) {
    res.status(404).json({ error: 'Demo profile not found.' });
    return;
  }
  db.prepare(`UPDATE users SET isOnline = 1, lastSeen = ? WHERE id = ?`).run(
    new Date().toISOString(),
    userRow.id
  );
  const session = createSession(userRow.id);
  setSessionCookie(res, session.token);
  broadcastCountryOnlineCounts();
  broadcastUserPresence(userRow.id);
  res.json({ token: session.token, user: toAuthUser(getUserById(userRow.id)!) });
});

app.post('/api/auth/logout', (req, res) => {
  const token = extractTokenFromRequest(req);
  if (token) {
    const uid = getSessionUserId(token);
    revokeSession(token);
    if (uid && !userSockets.has(uid)) {
      db.prepare(`UPDATE users SET isOnline = 0, lastSeen = ? WHERE id = ?`).run(
        new Date().toISOString(),
        uid
      );
      broadcastCountryOnlineCounts();
      broadcastUserPresence(uid);
    }
  }
  clearSessionCookie(res);
  res.json({ ok: true });
});

app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res) => {
  const row = getUserById(req.userId!);
  if (!row) {
    res.status(404).json({ error: 'User not found' });
    return;
  }
  res.json({ user: toAuthUser(row) });
});

app.post('/api/auth/otp/send', requireAuth, (req: AuthedRequest, res) => {
  const row = getUserById(req.userId!);
  if (!row) {
    res.status(404).json({ error: 'User not found' });
    return;
  }
  const code = generateNumericOtp();
  const id = `otp_${crypto.randomUUID().slice(0, 12)}`;
  const now = new Date();
  const expiresAt = new Date(now.getTime() + 10 * 60_000).toISOString();
  db.prepare(
    `INSERT INTO otp_codes (id, email, purpose, codeHash, expiresAt, attempts, used, createdAt)
     VALUES (?, ?, 'email_verify', ?, ?, 0, 0, ?)`
  ).run(id, row.email, sha256(code), expiresAt, now.toISOString());

  // Deliver verification notification inside authenticated security notifications
  const ntfId = `ntf_${crypto.randomUUID().slice(0, 12)}`;
  db.prepare(
    `INSERT INTO notifications (id, userId, type, title, body, read, createdAt)
     VALUES (?, ?, 'security', 'Email Verification OTP', ?, 0, ?)`
  ).run(ntfId, row.id, `Your 6-digit verification code is ${code} (expires in 10 minutes).`, now.toISOString());

  sendToUser(row.id, { type: 'notification:new' });
  res.json({
    ok: true,
    message: 'Verification OTP sent to your AURIX Security Notifications.',
  });
});

app.post('/api/auth/otp/verify', requireAuth, (req: AuthedRequest, res) => {
  const { code } = req.body || {};
  const row = getUserById(req.userId!);
  if (!row || !code) {
    res.status(400).json({ error: 'Verification code is required.' });
    return;
  }
  const otpRow = db
    .prepare(
      `SELECT * FROM otp_codes WHERE email = ? AND purpose = 'email_verify' AND used = 0 ORDER BY createdAt DESC LIMIT 1`
    )
    .get(row.email) as any;

  if (!otpRow || new Date(otpRow.expiresAt).getTime() < Date.now()) {
    res.status(400).json({ error: 'OTP expired or not found. Request a new code.' });
    return;
  }
  if (otpRow.attempts >= 5) {
    res.status(429).json({ error: 'Too many failed attempts. Request a new OTP.' });
    return;
  }
  if (otpRow.codeHash !== sha256(String(code).trim())) {
    db.prepare(`UPDATE otp_codes SET attempts = attempts + 1 WHERE id = ?`).run(otpRow.id);
    res.status(400).json({ error: 'Incorrect OTP code.' });
    return;
  }

  db.prepare(`UPDATE otp_codes SET used = 1 WHERE id = ?`).run(otpRow.id);
  db.prepare(`UPDATE users SET emailVerified = 1, verified = 1 WHERE id = ?`).run(row.id);
  res.json({ ok: true, user: toAuthUser(getUserById(row.id)!) });
});

app.post('/api/auth/recover', (req, res) => {
  const { email, recoveryCode, newPassword } = req.body || {};
  if (!email || !recoveryCode || !newPassword || String(newPassword).length < 8) {
    res.status(400).json({
      error: 'Email, recovery code, and a new password (min 8 characters) are required.',
    });
    return;
  }
  const row = db
    .prepare(`SELECT * FROM users WHERE email = ?`)
    .get(String(email).trim().toLowerCase()) as any;

  if (!row || !row.recoveryCodeHash || row.recoveryCodeHash !== sha256(String(recoveryCode).trim().toUpperCase())) {
    res.status(401).json({ error: 'Invalid email or recovery code.' });
    return;
  }

  const nextRecovery = crypto.randomBytes(6).toString('hex').toUpperCase();
  db.prepare(`UPDATE users SET passwordHash = ?, recoveryCodeHash = ? WHERE id = ?`).run(
    hashPassword(String(newPassword)),
    sha256(nextRecovery),
    row.id
  );
  res.json({ ok: true, newRecoveryCode: nextRecovery });
});

app.post('/api/auth/recovery-code/regenerate', requireAuth, (req: AuthedRequest, res) => {
  const recoveryCode = crypto.randomBytes(6).toString('hex').toUpperCase();
  db.prepare(`UPDATE users SET recoveryCodeHash = ? WHERE id = ?`).run(
    sha256(recoveryCode),
    req.userId!
  );
  res.json({ recoveryCode });
});

app.post('/api/auth/2fa/setup', requireAuth, (req: AuthedRequest, res) => {
  const row = getUserById(req.userId!);
  if (!row) {
    res.status(404).json({ error: 'User not found' });
    return;
  }
  const secret = generateBase32Secret();
  db.prepare(`UPDATE users SET twoFactorSecret = ? WHERE id = ?`).run(secret, row.id);
  const otpauthUri = `otpauth://totp/AURIX%20Chat:${encodeURIComponent(
    row.email
  )}?secret=${secret}&issuer=AURIX%20Chat`;
  res.json({ secret, otpauthUri });
});

app.post('/api/auth/2fa/verify', requireAuth, (req: AuthedRequest, res) => {
  const { code } = req.body || {};
  const row = getUserById(req.userId!) as any;
  if (!row?.twoFactorSecret || !code || !verifyTotpCode(row.twoFactorSecret, String(code))) {
    res.status(400).json({ error: 'Invalid 6-digit authenticator code.' });
    return;
  }
  db.prepare(`UPDATE users SET twoFactorEnabled = 1 WHERE id = ?`).run(row.id);
  res.json({ ok: true, user: toAuthUser(getUserById(row.id)!) });
});

app.post('/api/auth/2fa/disable', requireAuth, (req: AuthedRequest, res) => {
  db.prepare(`UPDATE users SET twoFactorEnabled = 0, twoFactorSecret = NULL WHERE id = ?`).run(
    req.userId!
  );
  res.json({ ok: true, user: toAuthUser(getUserById(req.userId!)!) });
});

// ========================
// PROFILE & PRIVACY
// ========================

app.put('/api/profile', requireAuth, (req: AuthedRequest, res) => {
  const userRow = getUserById(req.userId!);
  if (!userRow) {
    res.status(404).json({ error: 'User not found' });
    return;
  }
  const body = req.body || {};
  const username = body.username
    ? String(body.username)
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9._]/g, '')
    : userRow.username;

  if (username !== userRow.username) {
    const clash = db
      .prepare(`SELECT id FROM users WHERE username = ? AND id != ?`)
      .get(username, userRow.id);
    if (clash) {
      res.status(409).json({ error: 'That username is already taken.' });
      return;
    }
  }

  const nextCountry =
    body.countryCode && COUNTRY_BY_CODE[String(body.countryCode).toUpperCase()]
      ? String(body.countryCode).toUpperCase()
      : userRow.countryCode;

  const privacy = body.privacy
    ? { ...parsePrivacy(userRow.privacy), ...body.privacy }
    : parsePrivacy(userRow.privacy);

  db.prepare(
    `UPDATE users SET
      username = ?,
      fullName = ?,
      bio = ?,
      avatarUrl = ?,
      coverUrl = ?,
      countryCode = ?,
      nativeLanguage = ?,
      learningLanguages = ?,
      interests = ?,
      socialLinks = ?,
      themePreference = ?,
      preferredLanguage = ?,
      autoTranslate = ?,
      privacy = ?
     WHERE id = ?`
  ).run(
    username,
    String(body.fullName ?? userRow.fullName).slice(0, 64),
    String(body.bio ?? userRow.bio).slice(0, 280),
    String(body.avatarUrl ?? userRow.avatarUrl),
    String(body.coverUrl ?? userRow.coverUrl),
    nextCountry,
    String(body.nativeLanguage ?? userRow.nativeLanguage),
    JSON.stringify(Array.isArray(body.learningLanguages) ? body.learningLanguages : JSON.parse(userRow.learningLanguages)),
    JSON.stringify(Array.isArray(body.interests) ? body.interests : JSON.parse(userRow.interests)),
    JSON.stringify(body.socialLinks ?? JSON.parse(userRow.socialLinks)),
    body.themePreference === 'light' ? 'light' : body.themePreference === 'dark' ? 'dark' : userRow.themePreference,
    String(body.preferredLanguage ?? userRow.preferredLanguage),
    body.autoTranslate !== undefined ? (body.autoTranslate ? 1 : 0) : userRow.autoTranslate,
    JSON.stringify(privacy),
    userRow.id
  );

  broadcastCountryOnlineCounts();
  broadcastUserPresence(userRow.id);
  res.json({ user: toAuthUser(getUserById(userRow.id)!) });
});

app.get('/api/users/:id', requireAuth, (req: AuthedRequest, res) => {
  const target = getUserById(req.params.id);
  if (!target || isBlockedBetween(req.userId!, target.id)) {
    res.status(404).json({ error: 'User not found' });
    return;
  }
  res.json({ user: toPublicUser(target, req.userId!) });
});

// ========================
// COUNTRIES & DISCOVERY
// ========================

app.get('/api/countries/online', requireAuth, (req: AuthedRequest, res) => {
  const counts = getCountryOnlineCounts(req.userId!);
  const recentRows = db
    .prepare(
      `SELECT countryCode FROM recent_countries WHERE userId = ? ORDER BY selectedAt DESC LIMIT 12`
    )
    .all(req.userId!) as Array<{ countryCode: string }>;
  res.json({
    counts,
    recentCountries: recentRows.map((r) => r.countryCode),
  });
});

app.post('/api/countries/:code/select', requireAuth, (req: AuthedRequest, res) => {
  const code = String(req.params.code).toUpperCase();
  const country = COUNTRY_BY_CODE[code];
  if (!country) {
    res.status(404).json({ error: 'Unknown country code' });
    return;
  }

  db.prepare(
    `INSERT OR REPLACE INTO recent_countries (userId, countryCode, selectedAt) VALUES (?, ?, ?)`
  ).run(req.userId!, code, new Date().toISOString());

  const roomId = ensureCountryRoom(code, req.userId!);
  const room = getConversationForUser(roomId, req.userId!);
  res.json({ country, room });
});

app.get('/api/countries/:code/users', requireAuth, (req: AuthedRequest, res) => {
  const code = String(req.params.code).toUpperCase();
  const rows = db
    .prepare(`SELECT * FROM users WHERE countryCode = ? AND isOnline = 1`)
    .all(code) as any[];

  const users = rows
    .filter((r) => {
      if (r.id === req.userId) return false;
      if (isBlockedBetween(req.userId!, r.id)) return false;
      const p = parsePrivacy(r.privacy);
      return p.allowDiscovery && p.showCountry;
    })
    .map((r) => toPublicUser(r, req.userId!));

  res.json({ users, onlineCount: users.length });
});

app.get('/api/discovery/worldwide', requireAuth, (req: AuthedRequest, res) => {
  const q = String(req.query.q || '').trim().toLowerCase();
  const continent = String(req.query.continent || 'all');
  const language = String(req.query.language || 'all');
  const interest = String(req.query.interest || 'all');
  const onlineOnly = req.query.onlineOnly === 'true';

  const me = getUserById(req.userId!)!;
  const myInterests: string[] = JSON.parse(me.interests || '[]');
  const allRows = db.prepare(`SELECT * FROM users WHERE id != ?`).all(req.userId!) as any[];

  const visible = allRows.filter((r) => {
    if (isBlockedBetween(req.userId!, r.id)) return false;
    const p = parsePrivacy(r.privacy);
    return p.allowDiscovery;
  });

  const filtered = visible
    .filter((r) => {
      if (onlineOnly && !r.isOnline) return false;
      if (continent !== 'all') {
        const c = COUNTRY_BY_CODE[r.countryCode];
        if (!c || c.continent !== continent) return false;
      }
      if (language !== 'all') {
        const learning: string[] = JSON.parse(r.learningLanguages || '[]');
        if (r.nativeLanguage !== language && !learning.includes(language)) return false;
      }
      if (interest !== 'all') {
        const ints: string[] = JSON.parse(r.interests || '[]');
        if (!ints.includes(interest)) return false;
      }
      if (q) {
        const hay = `${r.fullName} ${r.username} ${r.bio} ${r.interests}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    })
    .map((r) => toPublicUser(r, req.userId!));

  const publicAll = visible.map((r) => toPublicUser(r, req.userId!));

  const onlineFriends = publicAll.filter((u) => u.isFriend && u.isOnline);
  const recentlyActive = [...publicAll]
    .sort((a, b) => (b.lastSeen || '').localeCompare(a.lastSeen || ''))
    .slice(0, 8);
  const suggestedFriends = publicAll
    .filter((u) => !u.isFriend)
    .sort((a, b) => {
      const aShared = a.interests.filter((i) => myInterests.includes(i)).length + (a.mutualFriendsCount || 0);
      const bShared = b.interests.filter((i) => myInterests.includes(i)).length + (b.mutualFriendsCount || 0);
      return bShared - aShared;
    })
    .slice(0, 8);
  const newPeople = [...publicAll]
    .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
    .slice(0, 8);
  const internationalFriends = publicAll.filter(
    (u) => u.countryCode && u.countryCode !== me.countryCode
  );

  const communityRows = db
    .prepare(`SELECT id FROM conversations WHERE type IN ('community', 'broadcast') ORDER BY updatedAt DESC`)
    .all() as Array<{ id: string }>;
  const communities = communityRows
    .map((c) => getConversationForUser(c.id, req.userId!))
    .filter(Boolean);

  res.json({
    users: filtered,
    onlineFriends,
    recentlyActive,
    suggestedFriends,
    newPeople,
    internationalFriends,
    communities,
  });
});

// ========================
// SOCIAL GRAPH & SAFETY
// ========================

app.post('/api/users/:id/follow', requireAuth, (req: AuthedRequest, res) => {
  const targetId = req.params.id;
  if (targetId === req.userId || !getUserById(targetId)) {
    res.status(400).json({ error: 'Invalid target user' });
    return;
  }
  const existing = db
    .prepare(`SELECT 1 FROM follows WHERE followerId = ? AND followingId = ?`)
    .get(req.userId!, targetId);

  if (existing) {
    db.prepare(`DELETE FROM follows WHERE followerId = ? AND followingId = ?`).run(
      req.userId!,
      targetId
    );
    res.json({ following: false });
  } else {
    const now = new Date().toISOString();
    db.prepare(`INSERT INTO follows (followerId, followingId, createdAt) VALUES (?, ?, ?)`).run(
      req.userId!,
      targetId,
      now
    );
    const me = getUserById(req.userId!)!;
    db.prepare(
      `INSERT INTO notifications (id, userId, type, actorId, referenceId, title, body, read, createdAt)
       VALUES (?, ?, 'follow', ?, ?, 'New Follower', ?, 0, ?)`
    ).run(
      `ntf_${crypto.randomUUID().slice(0, 12)}`,
      targetId,
      req.userId!,
      req.userId!,
      `${me.fullName} started following you.`,
      now
    );
    sendToUser(targetId, { type: 'notification:new' });
    res.json({ following: true });
  }
});

app.post('/api/users/:id/friend-request', requireAuth, (req: AuthedRequest, res) => {
  const targetId = req.params.id;
  const target = getUserById(targetId);
  if (!target || targetId === req.userId) {
    res.status(400).json({ error: 'Invalid user' });
    return;
  }
  if (isBlockedBetween(req.userId!, targetId)) {
    res.status(403).json({ error: 'Action unavailable' });
    return;
  }
  if (areFriends(req.userId!, targetId)) {
    res.json({ status: 'friends' });
    return;
  }

  const targetPrivacy = parsePrivacy(target.privacy);
  if (targetPrivacy.whoCanSendFriendRequests === 'nobody') {
    res.status(403).json({ error: 'This user does not accept friend requests.' });
    return;
  }
  if (
    targetPrivacy.whoCanSendFriendRequests === 'friends_of_friends' &&
    getMutualFriendsCount(req.userId!, targetId) === 0
  ) {
    res.status(403).json({ error: 'This user only accepts friend requests from friends of friends.' });
    return;
  }

  const now = new Date().toISOString();
  db.prepare(
    `INSERT OR IGNORE INTO friend_requests (id, fromUserId, toUserId, status, createdAt)
     VALUES (?, ?, ?, 'pending', ?)`
  ).run(`fr_${crypto.randomUUID().slice(0, 12)}`, req.userId!, targetId, now);

  const me = getUserById(req.userId!)!;
  db.prepare(
    `INSERT INTO notifications (id, userId, type, actorId, referenceId, title, body, read, createdAt)
     VALUES (?, ?, 'friend_request', ?, ?, 'New Friend Request', ?, 0, ?)`
  ).run(
    `ntf_${crypto.randomUUID().slice(0, 12)}`,
    targetId,
    req.userId!,
    req.userId!,
    `${me.fullName} sent you a friend request.`,
    now
  );
  sendToUser(targetId, { type: 'notification:new' });
  res.json({ status: 'sent' });
});

app.post('/api/friend-requests/:fromId/respond', requireAuth, (req: AuthedRequest, res) => {
  const { fromId } = req.params;
  const { action } = req.body || {};
  const reqRow = db
    .prepare(
      `SELECT * FROM friend_requests WHERE fromUserId = ? AND toUserId = ? AND status = 'pending'`
    )
    .get(fromId, req.userId!) as any;

  if (!reqRow) {
    res.status(404).json({ error: 'Friend request not found' });
    return;
  }

  const now = new Date().toISOString();
  if (action === 'accept') {
    db.prepare(`UPDATE friend_requests SET status = 'accepted' WHERE id = ?`).run(reqRow.id);
    const [u1, u2] = fromId < req.userId! ? [fromId, req.userId!] : [req.userId!, fromId];
    db.prepare(`INSERT OR IGNORE INTO friendships (userA, userB, createdAt) VALUES (?, ?, ?)`).run(
      u1,
      u2,
      now
    );
    const me = getUserById(req.userId!)!;
    db.prepare(
      `INSERT INTO notifications (id, userId, type, actorId, referenceId, title, body, read, createdAt)
       VALUES (?, ?, 'friend_accepted', ?, ?, 'Friend Request Accepted', ?, 0, ?)`
    ).run(
      `ntf_${crypto.randomUUID().slice(0, 12)}`,
      fromId,
      req.userId!,
      req.userId!,
      `${me.fullName} accepted your friend request.`,
      now
    );
    sendToUser(fromId, { type: 'notification:new' });
    res.json({ status: 'friends' });
  } else {
    db.prepare(`UPDATE friend_requests SET status = 'declined' WHERE id = ?`).run(reqRow.id);
    res.json({ status: 'none' });
  }
});

app.get('/api/blocks', requireAuth, (req: AuthedRequest, res) => {
  const rows = db
    .prepare(`SELECT blockedId, createdAt FROM blocks WHERE blockerId = ?`)
    .all(req.userId!) as Array<{ blockedId: string; createdAt: string }>;
  const users = rows
    .map((r) => {
      const u = getUserById(r.blockedId);
      return u ? toPublicUser(u, req.userId!) : null;
    })
    .filter(Boolean);
  res.json({ users });
});

app.post('/api/users/:id/block', requireAuth, (req: AuthedRequest, res) => {
  const targetId = req.params.id;
  if (targetId === req.userId || !getUserById(targetId)) {
    res.status(400).json({ error: 'Invalid user' });
    return;
  }
  db.prepare(`INSERT OR IGNORE INTO blocks (blockerId, blockedId, createdAt) VALUES (?, ?, ?)`).run(
    req.userId!,
    targetId,
    new Date().toISOString()
  );
  broadcastCountryOnlineCounts();
  res.json({ blocked: true });
});

app.delete('/api/users/:id/block', requireAuth, (req: AuthedRequest, res) => {
  db.prepare(`DELETE FROM blocks WHERE blockerId = ? AND blockedId = ?`).run(
    req.userId!,
    req.params.id
  );
  broadcastCountryOnlineCounts();
  res.json({ blocked: false });
});

app.get('/api/reports', requireAuth, (req: AuthedRequest, res) => {
  const rows = db
    .prepare(`SELECT * FROM reports WHERE reporterId = ? ORDER BY createdAt DESC LIMIT 25`)
    .all(req.userId!) as any[];
  const reports = rows.map((r) => {
    const target = getUserById(r.targetUserId);
    return {
      ...r,
      targetUsername: target?.username,
    };
  });
  res.json({ reports });
});

app.post('/api/reports', requireAuth, (req: AuthedRequest, res) => {
  const { targetUserId, targetMessageId, reason, details } = req.body || {};
  if (!targetUserId || !reason) {
    res.status(400).json({ error: 'Target user and reason are required.' });
    return;
  }
  const id = `rpt_${crypto.randomUUID().slice(0, 12)}`;
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO reports (id, reporterId, targetUserId, targetMessageId, reason, details, status, createdAt)
     VALUES (?, ?, ?, ?, ?, ?, 'open', ?)`
  ).run(
    id,
    req.userId!,
    String(targetUserId),
    targetMessageId ? String(targetMessageId) : null,
    String(reason).slice(0, 80),
    String(details || '').slice(0, 500),
    now
  );
  res.status(201).json({ ok: true, id });
});

// ========================
// INSTAGRAM-STYLE NOTES
// ========================

app.get('/api/notes', requireAuth, (req: AuthedRequest, res) => {
  const now = new Date().toISOString();
  const rows = db
    .prepare(`SELECT * FROM notes WHERE expiresAt > ? ORDER BY createdAt DESC`)
    .all(now) as any[];

  const me = getUserById(req.userId!)!;
  const notes = rows
    .filter((n) => {
      if (n.userId === req.userId) return true;
      if (isBlockedBetween(req.userId!, n.userId)) return false;
      if (n.audience === 'worldwide') return true;
      if (n.audience === 'country') return n.countryCode === me.countryCode;
      if (n.audience === 'friends') return areFriends(req.userId!, n.userId);
      if (n.audience === 'followers') {
        return Boolean(
          db
            .prepare(`SELECT 1 FROM follows WHERE followerId = ? AND followingId = ?`)
            .get(req.userId!, n.userId)
        );
      }
      return false;
    })
    .map((n) => {
      const u = getUserById(n.userId)!;
      return {
        id: n.id,
        userId: n.userId,
        user: toPublicUser(u, req.userId!),
        text: n.text,
        emoji: n.emoji,
        musicTitle: n.musicTitle || undefined,
        musicArtist: n.musicArtist || undefined,
        audience: n.audience,
        countryCode: n.countryCode || undefined,
        createdAt: n.createdAt,
        expiresAt: n.expiresAt,
      };
    });

  res.json({ notes });
});

app.post('/api/notes', requireAuth, (req: AuthedRequest, res) => {
  const { text, emoji, musicTitle, musicArtist, audience } = req.body || {};
  const cleanText = String(text || '').trim().slice(0, 80);
  if (!cleanText) {
    res.status(400).json({ error: 'Note text cannot be empty.' });
    return;
  }
  const me = getUserById(req.userId!)!;
  const now = new Date();
  const expiresAt = new Date(now.getTime() + 24 * 3_600_000).toISOString();

  // Replace user's existing active note
  db.prepare(`DELETE FROM notes WHERE userId = ?`).run(req.userId!);
  const id = `note_${crypto.randomUUID().slice(0, 12)}`;
  db.prepare(
    `INSERT INTO notes (id, userId, text, emoji, musicTitle, musicArtist, audience, countryCode, expiresAt, createdAt)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    req.userId!,
    cleanText,
    String(emoji || '').slice(0, 8),
    musicTitle ? String(musicTitle).slice(0, 80) : null,
    musicArtist ? String(musicArtist).slice(0, 80) : null,
    ['friends', 'followers', 'country', 'worldwide'].includes(audience) ? audience : 'worldwide',
    me.countryCode,
    expiresAt,
    now.toISOString()
  );

  broadcastAll({ type: 'notes:updated' });
  res.status(201).json({ ok: true, id });
});

app.delete('/api/notes/:id', requireAuth, (req: AuthedRequest, res) => {
  db.prepare(`DELETE FROM notes WHERE id = ? AND userId = ?`).run(req.params.id, req.userId!);
  broadcastAll({ type: 'notes:updated' });
  res.json({ ok: true });
});

app.post('/api/notes/:id/reply', requireAuth, (req: AuthedRequest, res) => {
  const { text } = req.body || {};
  const note = db.prepare(`SELECT * FROM notes WHERE id = ?`).get(req.params.id) as any;
  if (!note) {
    res.status(404).json({ error: 'Note not found' });
    return;
  }
  const clean = String(text || '').trim();
  if (!clean) {
    res.status(400).json({ error: 'Reply text is required.' });
    return;
  }
  if (note.userId === req.userId) {
    res.status(400).json({ error: 'Cannot reply to your own note.' });
    return;
  }

  // Create or find DM conversation
  const convId = getOrCreateDirectConversation(req.userId!, note.userId);
  const now = new Date().toISOString();
  const msgId = `msg_${crypto.randomUUID().slice(0, 12)}`;
  const replyContent = `Replied to your Note "${note.text}": ${clean}`;

  db.prepare(
    `INSERT INTO messages (id, conversationId, senderId, type, content, createdAt)
     VALUES (?, ?, ?, 'text', ?, ?)`
  ).run(msgId, convId, req.userId!, replyContent, now);
  db.prepare(`UPDATE conversations SET updatedAt = ? WHERE id = ?`).run(now, convId);
  db.prepare(
    `UPDATE conversation_members SET unreadCount = unreadCount + 1 WHERE conversationId = ? AND userId != ?`
  ).run(convId, req.userId!);

  const hydrated = hydrateMessage(
    db.prepare(`SELECT * FROM messages WHERE id = ?`).get(msgId),
    req.userId!
  );
  broadcastToConversation(convId, { type: 'message:new', conversationId: convId, message: hydrated });
  res.status(201).json({ conversationId: convId, message: hydrated });
});

// ========================
// CONVERSATIONS & MESSAGES
// ========================

function getOrCreateDirectConversation(userA: string, userB: string): string {
  const existing = db
    .prepare(
      `
      SELECT c.id FROM conversations c
      INNER JOIN conversation_members m1 ON m1.conversationId = c.id AND m1.userId = ?
      INNER JOIN conversation_members m2 ON m2.conversationId = c.id AND m2.userId = ?
      WHERE c.type = 'direct'
      LIMIT 1
    `
    )
    .get(userA, userB) as { id: string } | undefined;

  if (existing) return existing.id;

  const convId = `conv_dm_${crypto.randomUUID().slice(0, 10)}`;
  const now = new Date().toISOString();
  const other = getUserById(userB);

  db.prepare(
    `INSERT INTO conversations (id, type, title, description, avatarUrl, countryCode, disappearingSeconds, encrypted, createdBy, createdAt, updatedAt)
     VALUES (?, 'direct', ?, '', '', ?, 0, 1, ?, ?, ?)`
  ).run(convId, other?.fullName || 'Direct Chat', other?.countryCode || null, userA, now, now);

  db.prepare(
    `INSERT INTO conversation_members (conversationId, userId, role, unreadCount, muted, archived, lastReadAt)
     VALUES (?, ?, 'member', 0, 0, 0, ?)`
  ).run(convId, userA, now);
  db.prepare(
    `INSERT INTO conversation_members (conversationId, userId, role, unreadCount, muted, archived, lastReadAt)
     VALUES (?, ?, 'member', 0, 0, 0, ?)`
  ).run(convId, userB, now);

  return convId;
}

app.get('/api/conversations', requireAuth, (req: AuthedRequest, res) => {
  const rows = db
    .prepare(
      `
      SELECT c.id FROM conversations c
      INNER JOIN conversation_members cm ON cm.conversationId = c.id
      WHERE cm.userId = ?
      ORDER BY c.updatedAt DESC
    `
    )
    .all(req.userId!) as Array<{ id: string }>;

  const conversations = rows
    .map((r) => getConversationForUser(r.id, req.userId!))
    .filter(Boolean);

  res.json({ conversations });
});

app.post('/api/conversations/direct', requireAuth, (req: AuthedRequest, res) => {
  const { targetUserId } = req.body || {};
  const target = getUserById(String(targetUserId || ''));
  if (!target || target.id === req.userId) {
    res.status(400).json({ error: 'Invalid recipient user.' });
    return;
  }
  if (isBlockedBetween(req.userId!, target.id)) {
    res.status(403).json({ error: 'Cannot message this user.' });
    return;
  }
  const privacy = parsePrivacy(target.privacy);
  if (privacy.whoCanMessage === 'nobody') {
    res.status(403).json({ error: 'This user has disabled incoming direct messages.' });
    return;
  }
  if (privacy.whoCanMessage === 'friends' && !areFriends(req.userId!, target.id)) {
    res.status(403).json({ error: 'This user only accepts direct messages from friends.' });
    return;
  }

  const convId = getOrCreateDirectConversation(req.userId!, target.id);
  const conv = getConversationForUser(convId, req.userId!);
  res.json({ conversation: conv });
});

app.post('/api/conversations/group', requireAuth, (req: AuthedRequest, res) => {
  const { type, title, description, memberIds } = req.body || {};
  const convType = ['group', 'community', 'broadcast'].includes(type) ? type : 'group';
  const cleanTitle = String(title || '').trim().slice(0, 80);
  if (!cleanTitle) {
    res.status(400).json({ error: 'Name is required.' });
    return;
  }

  const convId = `conv_${convType}_${crypto.randomUUID().slice(0, 10)}`;
  const now = new Date().toISOString();

  db.prepare(
    `INSERT INTO conversations (id, type, title, description, avatarUrl, countryCode, disappearingSeconds, encrypted, createdBy, createdAt, updatedAt)
     VALUES (?, ?, ?, ?, '', NULL, 0, ?, ?, ?, ?)`
  ).run(
    convId,
    convType,
    cleanTitle,
    String(description || '').slice(0, 240),
    convType === 'group' ? 1 : 0,
    req.userId!,
    now,
    now
  );

  db.prepare(
    `INSERT INTO conversation_members (conversationId, userId, role, unreadCount, muted, archived, lastReadAt)
     VALUES (?, ?, 'admin', 0, 0, 0, ?)`
  ).run(convId, req.userId!, now);

  if (Array.isArray(memberIds)) {
    for (const mid of memberIds) {
      if (typeof mid === 'string' && mid !== req.userId && getUserById(mid)) {
        db.prepare(
          `INSERT OR IGNORE INTO conversation_members (conversationId, userId, role, unreadCount, muted, archived, lastReadAt)
           VALUES (?, ?, 'member', 1, 0, 0, ?)`
        ).run(convId, mid, now);
      }
    }
  }

  const conv = getConversationForUser(convId, req.userId!);
  broadcastToConversation(convId, { type: 'conversation:updated', conversationId: convId });
  res.status(201).json({ conversation: conv });
});

app.post('/api/conversations/:id/join', requireAuth, (req: AuthedRequest, res) => {
  const conv = db.prepare(`SELECT * FROM conversations WHERE id = ?`).get(req.params.id) as any;
  if (!conv || !['country', 'community', 'broadcast'].includes(conv.type)) {
    res.status(404).json({ error: 'Public conversation not found.' });
    return;
  }
  db.prepare(
    `INSERT OR IGNORE INTO conversation_members (conversationId, userId, role, unreadCount, muted, archived, lastReadAt)
     VALUES (?, ?, 'member', 0, 0, 0, ?)`
  ).run(conv.id, req.userId!, new Date().toISOString());

  res.json({ conversation: getConversationForUser(conv.id, req.userId!) });
});

app.patch('/api/conversations/:id', requireAuth, (req: AuthedRequest, res) => {
  const convId = req.params.id;
  const { disappearingSeconds, archived, muted, markRead } = req.body || {};

  if (typeof disappearingSeconds === 'number') {
    db.prepare(`UPDATE conversations SET disappearingSeconds = ? WHERE id = ?`).run(
      Math.max(0, Math.floor(disappearingSeconds)),
      convId
    );
    broadcastToConversation(convId, {
      type: 'conversation:updated',
      conversationId: convId,
    });
  }

  if (typeof archived === 'boolean') {
    db.prepare(
      `UPDATE conversation_members SET archived = ? WHERE conversationId = ? AND userId = ?`
    ).run(archived ? 1 : 0, convId, req.userId!);
  }

  if (typeof muted === 'boolean') {
    db.prepare(
      `UPDATE conversation_members SET muted = ? WHERE conversationId = ? AND userId = ?`
    ).run(muted ? 1 : 0, convId, req.userId!);
  }

  if (markRead) {
    const readAt = new Date().toISOString();
    db.prepare(
      `UPDATE conversation_members SET unreadCount = 0, lastReadAt = ? WHERE conversationId = ? AND userId = ?`
    ).run(readAt, convId, req.userId!);
    broadcastToConversation(convId, {
      type: 'conversation:read',
      conversationId: convId,
      userId: req.userId!,
      readAt,
    });
  }

  res.json({ conversation: getConversationForUser(convId, req.userId!) });
});

app.get('/api/conversations/:id/messages', requireAuth, (req: AuthedRequest, res) => {
  const convId = req.params.id;
  const conv = db.prepare(`SELECT * FROM conversations WHERE id = ?`).get(convId) as any;
  if (!conv) {
    res.status(404).json({ error: 'Conversation not found' });
    return;
  }

  const isMember = db
    .prepare(`SELECT 1 FROM conversation_members WHERE conversationId = ? AND userId = ?`)
    .get(convId, req.userId!);

  if (!isMember && !['country', 'community', 'broadcast'].includes(conv.type)) {
    res.status(403).json({ error: 'Access denied' });
    return;
  }

  const now = new Date().toISOString();
  const q = String(req.query.q || '').trim().toLowerCase();
  const pinnedOnly = req.query.pinnedOnly === 'true';

  let rows = db
    .prepare(
      `SELECT * FROM messages WHERE conversationId = ? AND (expiresAt IS NULL OR expiresAt > ?) ORDER BY createdAt ASC`
    )
    .all(convId, now) as any[];

  rows = rows.filter((r) => {
    const deletedBy: string[] = JSON.parse(r.deletedBy || '[]');
    if (deletedBy.includes(req.userId!)) return false;
    if (isBlockedBetween(req.userId!, r.senderId)) return false;
    if (pinnedOnly && !r.pinned) return false;
    if (q && !String(r.content || '').toLowerCase().includes(q)) return false;
    return true;
  });

  // Clear unread counter on fetch and broadcast read receipt to conversation participants
  if (isMember) {
    db.prepare(
      `UPDATE conversation_members SET unreadCount = 0, lastReadAt = ? WHERE conversationId = ? AND userId = ?`
    ).run(now, convId, req.userId!);
    broadcastToConversation(convId, {
      type: 'conversation:read',
      conversationId: convId,
      userId: req.userId!,
      readAt: now,
    });
  }

  res.json({ messages: rows.map((r) => hydrateMessage(r, req.userId!)) });
});

function formatUtcTimestamp(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toISOString().replace('T', ' ').slice(0, 19) + ' UTC';
}

function formatExportMessageContent(
  m: ReturnType<typeof hydrateMessage>,
  includeMedia: boolean
): string {
  if (m.deletedForEveryone) return '[Message deleted]';
  switch (m.type) {
    case 'sticker':
      return `[Sticker: ${m.content}${m.mediaName ? ` — ${m.mediaName}` : ''}]`;
    case 'voice':
      return `[Voice note · ${m.durationSec || 5}s${
        includeMedia && m.mediaUrl ? ` (${m.mediaUrl})` : ''
      }]`;
    case 'image': {
      const caption = m.content ? ` — ${m.content}` : '';
      const info = includeMedia && m.mediaName ? ` (${m.mediaName})` : '';
      return `[Image${info}]${caption}`;
    }
    case 'video': {
      const caption = m.content ? ` — ${m.content}` : '';
      const info = includeMedia && m.mediaName ? ` (${m.mediaName})` : '';
      return `[Video${info}]${caption}`;
    }
    case 'document': {
      const sizeKb = m.mediaSize ? ` · ${(m.mediaSize / 1024).toFixed(1)} KB` : '';
      const name = includeMedia ? m.mediaName || 'Attachment' : 'Document';
      return `[Document: ${name}${sizeKb}]${m.content ? ` — ${m.content}` : ''}`;
    }
    case 'call_event':
      return `[Call event: ${m.content}]`;
    default:
      return m.content || '';
  }
}

app.get('/api/conversations/:id/export', requireAuth, (req: AuthedRequest, res) => {
  const convId = req.params.id;
  const conv = getConversationForUser(convId, req.userId!);
  if (!conv) {
    const exists = db.prepare(`SELECT 1 FROM conversations WHERE id = ?`).get(convId);
    res.status(exists ? 403 : 404).json({ error: exists ? 'Access denied' : 'Conversation not found' });
    return;
  }

  const format = String(req.query.format || 'json').toLowerCase() === 'txt' ? 'txt' : 'json';
  const includeReactions = req.query.includeReactions !== 'false';
  const includeMedia = req.query.includeMedia !== 'false';

  const now = new Date().toISOString();
  const rawRows = db
    .prepare(
      `SELECT * FROM messages WHERE conversationId = ? AND (expiresAt IS NULL OR expiresAt > ?) ORDER BY createdAt ASC`
    )
    .all(convId, now) as any[];

  const messages = rawRows
    .filter((r) => {
      const deletedBy: string[] = JSON.parse(r.deletedBy || '[]');
      if (deletedBy.includes(req.userId!)) return false;
      if (isBlockedBetween(req.userId!, r.senderId)) return false;
      return true;
    })
    .map((r) => hydrateMessage(r, req.userId!));

  const viewerRow = getUserById(req.userId!);
  const slug =
    conv.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48) || 'conversation';
  const dateStamp = now.slice(0, 10);
  const filename = `aurix-chat-${slug}-${dateStamp}.${format}`;

  if (format === 'txt') {
    const lines: string[] = [
      '======================================================================',
      'AURIX CHAT — CONVERSATION HISTORY EXPORT',
      '======================================================================',
      `Conversation : ${conv.title} (${conv.type})`,
      `Exported At  : ${formatUtcTimestamp(now)}`,
      `Exported By  : ${viewerRow?.fullName || 'AURIX User'} (@${viewerRow?.username || 'user'})`,
      `Participants : ${
        conv.members.length > 0
          ? conv.members.map((m) => `${m.user.fullName} (@${m.user.username})`).join(', ')
          : 'Public room'
      }`,
      `Messages     : ${messages.length}`,
      '======================================================================',
      '',
    ];

    if (messages.length === 0) {
      lines.push('(No messages in this conversation)');
    } else {
      for (const m of messages) {
        const senderLabel = m.sender
          ? `${m.sender.fullName} (@${m.sender.username})`
          : 'AURIX User';
        const tags: string[] = [];
        if (m.forwardedFromId) tags.push('Forwarded');
        if (m.pinned) tags.push('Pinned');
        if (m.editedAt) tags.push(`Edited ${formatUtcTimestamp(m.editedAt)}`);
        const tagSuffix = tags.length > 0 ? ` [${tags.join(' · ')}]` : '';

        lines.push(`[${formatUtcTimestamp(m.createdAt)}] ${senderLabel}:${tagSuffix}`);
        if (m.replyTo) {
          lines.push(`  ↳ Replying to ${m.replyTo.senderName}: "${m.replyTo.content || m.replyTo.type}"`);
        }

        const formatted = formatExportMessageContent(m, includeMedia);
        for (const contentLine of formatted.split('\n')) {
          lines.push(`  ${contentLine}`);
        }

        if (includeMedia && m.mediaUrl && !m.deletedForEveryone) {
          lines.push(`  Attachment URL: ${m.mediaUrl}`);
        }
        if (includeReactions && m.reactions.length > 0 && !m.deletedForEveryone) {
          lines.push(
            `  Reactions: ${m.reactions.map((r) => `${r.emoji} (${r.userIds.length})`).join(', ')}`
          );
        }
        lines.push('');
      }
    }

    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(lines.join('\n'));
    return;
  }

  const jsonPayload = {
    exportedAt: now,
    exportedAtFormatted: formatUtcTimestamp(now),
    exportedBy: viewerRow
      ? {
          id: viewerRow.id,
          username: viewerRow.username,
          fullName: viewerRow.fullName,
        }
      : null,
    conversation: {
      id: conv.id,
      title: conv.title,
      type: conv.type,
      description: conv.description,
      countryCode: conv.countryCode,
      encrypted: conv.encrypted,
      disappearingSeconds: conv.disappearingSeconds,
      participantCount: conv.members.length,
      participants: conv.members.map((m) => ({
        id: m.userId,
        fullName: m.user.fullName,
        username: m.user.username,
        role: m.role,
        countryCode: m.user.countryCode,
      })),
    },
    messageCount: messages.length,
    messages: messages.map((m) => ({
      id: m.id,
      timestamp: m.createdAt,
      formattedTimestamp: formatUtcTimestamp(m.createdAt),
      sender: m.sender
        ? {
            id: m.sender.id,
            fullName: m.sender.fullName,
            username: m.sender.username,
          }
        : { id: m.senderId, fullName: 'AURIX User', username: 'user' },
      type: m.type,
      content: m.deletedForEveryone ? '[Message deleted]' : m.content,
      formattedContent: formatExportMessageContent(m, includeMedia),
      replyTo: m.replyTo || null,
      forwarded: Boolean(m.forwardedFromId),
      pinned: m.pinned,
      editedAt: m.editedAt,
      deleted: m.deletedForEveryone,
      ...(includeMedia && !m.deletedForEveryone && m.mediaUrl
        ? {
            media: {
              url: m.mediaUrl,
              name: m.mediaName || null,
              sizeBytes: m.mediaSize || null,
              durationSec: m.durationSec || null,
            },
          }
        : {}),
      ...(includeReactions && !m.deletedForEveryone
        ? {
            reactions: m.reactions.map((r) => ({
              emoji: r.emoji,
              count: r.userIds.length,
              userIds: r.userIds,
            })),
          }
        : {}),
    })),
  };

  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.send(JSON.stringify(jsonPayload, null, 2));
});

app.get('/api/messages/search', requireAuth, (req: AuthedRequest, res) => {
  const q = String(req.query.q || '').trim();
  if (!q) {
    res.json({ results: [] });
    return;
  }
  const rows = db
    .prepare(
      `
      SELECT m.* FROM messages m
      INNER JOIN conversation_members cm ON cm.conversationId = m.conversationId
      WHERE cm.userId = ? AND m.deletedForEveryone = 0 AND m.content LIKE ?
      ORDER BY m.createdAt DESC LIMIT 40
    `
    )
    .all(req.userId!, `%${q}%`) as any[];

  res.json({ results: rows.map((r) => hydrateMessage(r, req.userId!)) });
});

app.get('/api/search', requireAuth, (req: AuthedRequest, res) => {
  const rawQ = String(req.query.q || '').trim();
  const q = rawQ.toLowerCase();
  if (!q) {
    res.json({ users: [], conversations: [], countries: [] });
    return;
  }

  const pattern = `%${q}%`;

  // 1. Search non-blocked users by fullName or username
  const userRows = db
    .prepare(
      `
      SELECT * FROM users
      WHERE id != ?
        AND (LOWER(fullName) LIKE ? OR LOWER(username) LIKE ?)
      ORDER BY isOnline DESC, fullName ASC
      LIMIT 40
    `
    )
    .all(req.userId!, pattern, pattern) as any[];

  const users = userRows
    .filter((r) => {
      if (isBlockedBetween(req.userId!, r.id)) return false;
      const p = parsePrivacy(r.privacy);
      return p.allowDiscovery || areFriends(req.userId!, r.id);
    })
    .slice(0, 8)
    .map((r) => toPublicUser(r, req.userId!));

  // 2. Search user's conversations and public communities/broadcasts
  const convRows = db
    .prepare(
      `
      SELECT DISTINCT c.id FROM conversations c
      LEFT JOIN conversation_members cm ON cm.conversationId = c.id AND cm.userId = ?
      WHERE cm.userId IS NOT NULL OR c.type IN ('community', 'broadcast')
      ORDER BY c.updatedAt DESC
    `
    )
    .all(req.userId!) as Array<{ id: string }>;

  const conversations = convRows
    .map((c) => getConversationForUser(c.id, req.userId!))
    .filter((conv): conv is NonNullable<typeof conv> => {
      if (!conv) return false;
      const matchTitle = conv.title.toLowerCase().includes(q);
      const matchDesc = (conv.description || '').toLowerCase().includes(q);
      const matchMember = conv.members.some(
        (m) =>
          m.user.fullName.toLowerCase().includes(q) ||
          m.user.username.toLowerCase().includes(q)
      );
      return matchTitle || matchDesc || matchMember;
    })
    .slice(0, 8);

  // 3. Search 195 countries
  const counts = getCountryOnlineCounts(req.userId!);
  const countries = ALL_COUNTRIES.filter(
    (c) =>
      c.name.toLowerCase().includes(q) ||
      c.code.toLowerCase().includes(q) ||
      c.continent.toLowerCase().includes(q) ||
      c.primaryLanguage.toLowerCase().includes(q)
  )
    .slice(0, 8)
    .map((c) => ({ ...c, onlineCount: counts[c.code] || 0 }));

  res.json({ users, conversations, countries });
});

app.post('/api/conversations/:id/messages', requireAuth, (req: AuthedRequest, res) => {
  const convId = req.params.id;
  const conv = db.prepare(`SELECT * FROM conversations WHERE id = ?`).get(convId) as any;
  if (!conv) {
    res.status(404).json({ error: 'Conversation not found' });
    return;
  }

  // Broadcast channel check: only admins can post
  const member = db
    .prepare(`SELECT role FROM conversation_members WHERE conversationId = ? AND userId = ?`)
    .get(convId, req.userId!) as { role: string } | undefined;

  if (!member) {
    if (conv.type === 'country' || conv.type === 'community') {
      db.prepare(
        `INSERT OR IGNORE INTO conversation_members (conversationId, userId, role, unreadCount, muted, archived, lastReadAt)
         VALUES (?, ?, 'member', 0, 0, 0, ?)`
      ).run(convId, req.userId!, new Date().toISOString());
    } else {
      res.status(403).json({ error: 'You are not a member of this conversation.' });
      return;
    }
  } else if (conv.type === 'broadcast' && member.role !== 'admin') {
    res.status(403).json({ error: 'Only channel admins can post in broadcast channels.' });
    return;
  }

  const {
    type = 'text',
    content = '',
    mediaUrl,
    mediaName,
    mediaSize,
    durationSec,
    replyToId,
    forwardedFromId,
  } = req.body || {};

  const cleanContent = String(content || '').trim();
  if (!cleanContent && !mediaUrl) {
    res.status(400).json({ error: 'Message content or media is required.' });
    return;
  }

  const spamError = checkSpamAndSanitize(req.userId!, cleanContent);
  if (spamError) {
    res.status(429).json({ error: spamError });
    return;
  }

  const now = new Date();
  const expiresAt =
    conv.disappearingSeconds > 0
      ? new Date(now.getTime() + conv.disappearingSeconds * 1000).toISOString()
      : null;

  const msgId = `msg_${crypto.randomUUID().slice(0, 12)}`;
  db.prepare(
    `INSERT INTO messages (
      id, conversationId, senderId, type, content, mediaUrl, mediaName, mediaSize, durationSec,
      replyToId, forwardedFromId, expiresAt, createdAt
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    msgId,
    convId,
    req.userId!,
    ['text', 'image', 'video', 'document', 'voice', 'sticker', 'call_event'].includes(type)
      ? type
      : 'text',
    cleanContent,
    mediaUrl || null,
    mediaName || null,
    mediaSize || null,
    durationSec || null,
    replyToId || null,
    forwardedFromId || null,
    expiresAt,
    now.toISOString()
  );

  db.prepare(`UPDATE conversations SET updatedAt = ? WHERE id = ?`).run(now.toISOString(), convId);
  db.prepare(
    `UPDATE conversation_members SET unreadCount = unreadCount + 1 WHERE conversationId = ? AND userId != ?`
  ).run(convId, req.userId!);

  const hydrated = hydrateMessage(
    db.prepare(`SELECT * FROM messages WHERE id = ?`).get(msgId),
    req.userId!
  );

  broadcastToConversation(convId, {
    type: 'message:new',
    conversationId: convId,
    message: hydrated,
  });

  res.status(201).json({ message: hydrated });
});

app.patch('/api/messages/:id', requireAuth, (req: AuthedRequest, res) => {
  const msg = db.prepare(`SELECT * FROM messages WHERE id = ?`).get(req.params.id) as any;
  if (!msg) {
    res.status(404).json({ error: 'Message not found' });
    return;
  }

  const { content, pinned } = req.body || {};

  if (typeof content === 'string') {
    if (msg.senderId !== req.userId) {
      res.status(403).json({ error: 'You can only edit your own messages.' });
      return;
    }
    const clean = content.trim();
    if (!clean) {
      res.status(400).json({ error: 'Message cannot be empty.' });
      return;
    }
    db.prepare(`UPDATE messages SET content = ?, editedAt = ? WHERE id = ?`).run(
      clean,
      new Date().toISOString(),
      msg.id
    );
  }

  if (typeof pinned === 'boolean') {
    db.prepare(`UPDATE messages SET pinned = ? WHERE id = ?`).run(pinned ? 1 : 0, msg.id);
  }

  const updated = hydrateMessage(
    db.prepare(`SELECT * FROM messages WHERE id = ?`).get(msg.id),
    req.userId!
  );
  broadcastToConversation(msg.conversationId, {
    type: 'message:updated',
    conversationId: msg.conversationId,
    message: updated,
  });
  res.json({ message: updated });
});

app.delete('/api/messages/:id', requireAuth, (req: AuthedRequest, res) => {
  const msg = db.prepare(`SELECT * FROM messages WHERE id = ?`).get(req.params.id) as any;
  if (!msg) {
    res.status(404).json({ error: 'Message not found' });
    return;
  }
  const forEveryone = req.query.forEveryone === 'true';
  if (forEveryone) {
    if (msg.senderId !== req.userId) {
      res.status(403).json({ error: 'Only the sender can delete for everyone.' });
      return;
    }
    db.prepare(`UPDATE messages SET deletedForEveryone = 1, content = '' WHERE id = ?`).run(msg.id);
    const updated = hydrateMessage(
      db.prepare(`SELECT * FROM messages WHERE id = ?`).get(msg.id),
      req.userId!
    );
    broadcastToConversation(msg.conversationId, {
      type: 'message:updated',
      conversationId: msg.conversationId,
      message: updated,
    });
  } else {
    const deletedBy: string[] = JSON.parse(msg.deletedBy || '[]');
    if (!deletedBy.includes(req.userId!)) {
      deletedBy.push(req.userId!);
      db.prepare(`UPDATE messages SET deletedBy = ? WHERE id = ?`).run(
        JSON.stringify(deletedBy),
        msg.id
      );
    }
  }
  res.json({ ok: true });
});

app.post('/api/messages/:id/react', requireAuth, (req: AuthedRequest, res) => {
  const msg = db.prepare(`SELECT * FROM messages WHERE id = ?`).get(req.params.id) as any;
  if (!msg || msg.deletedForEveryone) {
    res.status(404).json({ error: 'Message not found' });
    return;
  }
  const conv = db.prepare(`SELECT type FROM conversations WHERE id = ?`).get(msg.conversationId) as
    | { type: string }
    | undefined;
  const member = db
    .prepare(`SELECT 1 FROM conversation_members WHERE conversationId = ? AND userId = ?`)
    .get(msg.conversationId, req.userId!);
  if (!member && (!conv || !['country', 'community', 'broadcast'].includes(conv.type))) {
    res.status(403).json({ error: 'You are not a member of this conversation.' });
    return;
  }

  const emoji = String(req.body?.emoji || '').trim().slice(0, 16);
  if (!emoji) {
    res.status(400).json({ error: 'Emoji is required' });
    return;
  }

  const existing = db
    .prepare(`SELECT 1 FROM message_reactions WHERE messageId = ? AND userId = ? AND emoji = ?`)
    .get(msg.id, req.userId!, emoji);

  if (existing) {
    db.prepare(`DELETE FROM message_reactions WHERE messageId = ? AND userId = ? AND emoji = ?`).run(
      msg.id,
      req.userId!,
      emoji
    );
  } else {
    db.prepare(
      `INSERT INTO message_reactions (messageId, userId, emoji, createdAt) VALUES (?, ?, ?, ?)`
    ).run(msg.id, req.userId!, emoji, new Date().toISOString());
  }

  const updated = hydrateMessage(
    db.prepare(`SELECT * FROM messages WHERE id = ?`).get(msg.id),
    req.userId!
  );
  broadcastToConversation(msg.conversationId, {
    type: 'message:updated',
    conversationId: msg.conversationId,
    message: updated,
  });
  res.json({ message: updated });
});

// ========================
// TRANSLATION (GEMINI API)
// ========================

app.post('/api/translate', requireAuth, async (req: AuthedRequest, res) => {
  try {
    const { text, targetLanguage, messageId } = req.body || {};
    if (!text || !targetLanguage) {
      res.status(400).json({ error: 'Text and targetLanguage are required.' });
      return;
    }
    const result = await translateWithGemini(String(text), String(targetLanguage), messageId);
    res.json(result);
  } catch (err: any) {
    res.status(502).json({ error: err?.message || 'Translation failed.' });
  }
});

app.post('/api/conversations/:id/quick-replies', requireAuth, async (req: AuthedRequest, res) => {
  try {
    const convId = req.params.id;
    const conv = getConversationForUser(convId, req.userId!);
    if (!conv) {
      res.status(404).json({ error: 'Conversation not found.' });
      return;
    }

    const now = new Date().toISOString();
    const rawRows = db
      .prepare(
        `SELECT * FROM messages WHERE conversationId = ? AND deletedForEveryone = 0 AND (expiresAt IS NULL OR expiresAt > ?) ORDER BY createdAt DESC LIMIT 10`
      )
      .all(convId, now) as any[];

    const visibleRows = rawRows
      .filter((r) => {
        const deletedBy: string[] = JSON.parse(r.deletedBy || '[]');
        if (deletedBy.includes(req.userId!)) return false;
        if (isBlockedBetween(req.userId!, r.senderId)) return false;
        return true;
      })
      .reverse()
      .map((r) => hydrateMessage(r, req.userId!));

    if (visibleRows.length === 0) {
      res.status(400).json({ error: 'No messages yet to suggest quick replies for.' });
      return;
    }

    const latestMsg = visibleRows[visibleRows.length - 1];
    const viewer = getUserById(req.userId!);

    const result = await generateQuickRepliesWithGemini({
      conversationTitle: conv.title,
      conversationType: conv.type,
      preferredLanguage: viewer?.preferredLanguage || 'en',
      recentMessages: visibleRows.map((m) => ({
        senderName: m.sender?.fullName || 'Participant',
        isSelf: m.senderId === req.userId!,
        content: m.content,
        type: m.type,
      })),
    });

    res.json({
      replies: result.replies,
      sentiment: result.sentiment,
      basedOnMessageId: latestMsg.id,
    });
  } catch (err: any) {
    res.status(502).json({ error: err?.message || 'Could not generate quick replies.' });
  }
});

// ========================
// CALL HISTORY
// ========================

app.get('/api/calls/history', requireAuth, (req: AuthedRequest, res) => {
  const calls = getCallHistoryForUser(req.userId!);
  res.json({ calls });
});

app.post('/api/calls/log', requireAuth, (req: AuthedRequest, res) => {
  const {
    callId,
    conversationId,
    initiatorId,
    mode = 'voice',
    status = 'completed',
    durationSec = 0,
    startedAt,
    endedAt,
  } = req.body || {};

  if (!conversationId || typeof conversationId !== 'string') {
    res.status(400).json({ error: 'conversationId is required.' });
    return;
  }
  const conv = getConversationForUser(conversationId, req.userId!);
  if (!conv) {
    res.status(403).json({ error: 'Conversation not accessible.' });
    return;
  }

  const logId =
    typeof callId === 'string' && callId.trim()
      ? callId.trim().slice(0, 64)
      : `call_${crypto.randomUUID().slice(0, 12)}`;
  const cleanInitiator =
    typeof initiatorId === 'string' && initiatorId.trim() ? initiatorId.trim() : req.userId!;
  const cleanMode = ['voice', 'video', 'group_video'].includes(mode) ? mode : 'voice';
  const cleanStatus = ['completed', 'missed', 'declined', 'ongoing'].includes(status)
    ? status
    : 'completed';
  const cleanDuration = Math.max(0, Math.round(Number(durationSec) || 0));
  const cleanStarted =
    typeof startedAt === 'string' && !Number.isNaN(Date.parse(startedAt))
      ? startedAt
      : new Date().toISOString();
  const cleanEnded =
    typeof endedAt === 'string' && !Number.isNaN(Date.parse(endedAt))
      ? endedAt
      : new Date().toISOString();

  db.prepare(
    `INSERT INTO call_logs (id, conversationId, initiatorId, mode, status, durationSec, startedAt, endedAt)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       status = excluded.status,
       durationSec = MAX(call_logs.durationSec, excluded.durationSec),
       endedAt = excluded.endedAt`
  ).run(logId, conversationId, cleanInitiator, cleanMode, cleanStatus, cleanDuration, cleanStarted, cleanEnded);

  broadcastToConversation(conversationId, { type: 'calls:updated', callId: logId });
  res.status(201).json({ ok: true, id: logId });
});

// ========================
// FILE UPLOADS
// ========================

app.post('/api/upload', requireAuth, upload.single('file'), (req: AuthedRequest, res) => {
  if (!req.file) {
    res.status(400).json({ error: 'No file uploaded' });
    return;
  }
  res.json({
    url: `/uploads/${req.file.filename}`,
    name: req.file.originalname,
    size: req.file.size,
    mimetype: req.file.mimetype,
  });
});

// ========================
// POSTS (PHOTOS & VIDEOS)
// ========================

app.get('/api/posts', requireAuth, (req: AuthedRequest, res) => {
  const filter = typeof req.query.filter === 'string' ? req.query.filter : 'all';
  const q = typeof req.query.q === 'string' ? req.query.q : '';
  const authorId = typeof req.query.userId === 'string' ? req.query.userId : '';
  const posts = getPostsForUser(req.userId!, { filter, q, authorId });
  res.json({ posts });
});

function isValidPostMediaUrl(url: string): boolean {
  return (
    /^(\/uploads\/|\/assets\/|\/src\/assets\/|https?:\/\/)/i.test(url) &&
    !/javascript:|data:text\/html/i.test(url)
  );
}

function canViewerAccessPost(postRow: any, viewerId: string): boolean {
  if (postRow.userId === viewerId) return true;
  if (isBlockedBetween(viewerId, postRow.userId)) return false;
  const audience = postRow.audience || 'public';
  if (audience === 'private') return false;
  if (audience === 'friends' && !areFriends(viewerId, postRow.userId)) return false;
  if (audience === 'country') {
    const viewer = getUserById(viewerId);
    if (viewer?.countryCode !== postRow.countryCode) return false;
  }
  return true;
}

app.post('/api/posts', requireAuth, (req: AuthedRequest, res) => {
  const {
    mediaType,
    mediaUrl,
    mediaItems,
    caption = '',
    audience = 'public',
    locationLabel = '',
    countryCode,
  } = req.body || {};

  const cleanCaption = String(caption || '').trim().slice(0, 1200);
  const cleanLocation = String(locationLabel || '').trim().slice(0, 120);
  const cleanAudience = ['public', 'friends', 'country', 'private'].includes(audience)
    ? audience
    : 'public';

  const normalizedItems: Array<{ type: 'photo' | 'video'; url: string }> = [];
  if (Array.isArray(mediaItems) && mediaItems.length > 0) {
    for (const rawItem of mediaItems.slice(0, 6)) {
      if (!rawItem || typeof rawItem.url !== 'string') continue;
      const itemUrl = rawItem.url.trim();
      if (!itemUrl || !isValidPostMediaUrl(itemUrl)) {
        res.status(400).json({ error: 'Invalid media URL.' });
        return;
      }
      normalizedItems.push({
        type: rawItem.type === 'video' ? 'video' : 'photo',
        url: itemUrl,
      });
    }
  } else if (mediaUrl && String(mediaUrl).trim()) {
    const singleUrl = String(mediaUrl).trim();
    if (!isValidPostMediaUrl(singleUrl)) {
      res.status(400).json({ error: 'Invalid media URL.' });
      return;
    }
    normalizedItems.push({
      type: mediaType === 'video' ? 'video' : 'photo',
      url: singleUrl,
    });
  }

  if (normalizedItems.length === 0 && !cleanCaption) {
    res.status(400).json({ error: 'Write a message or attach a photo/video.' });
    return;
  }

  const spamError = checkSpamAndSanitize(req.userId!, cleanCaption);
  if (spamError) {
    res.status(429).json({ error: spamError });
    return;
  }

  const author = getUserById(req.userId!);
  const validCountry =
    countryCode && COUNTRY_BY_CODE[String(countryCode).toUpperCase()]
      ? String(countryCode).toUpperCase()
      : author?.countryCode || null;

  const resolvedMediaType = normalizedItems.some((m) => m.type === 'video')
    ? 'video'
    : normalizedItems.length > 0
    ? 'photo'
    : 'text';
  const resolvedMediaUrl = normalizedItems[0]?.url || '';

  const postId = `post_${crypto.randomUUID().slice(0, 12)}`;
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO posts (
      id, userId, mediaType, mediaUrl, mediaItems, caption, audience,
      locationLabel, countryCode, sharesCount, createdAt
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`
  ).run(
    postId,
    req.userId!,
    resolvedMediaType,
    resolvedMediaUrl,
    JSON.stringify(normalizedItems),
    cleanCaption,
    cleanAudience,
    cleanLocation,
    validCountry,
    now
  );

  const post = hydratePost(db.prepare(`SELECT * FROM posts WHERE id = ?`).get(postId), req.userId!);
  broadcastAll({ type: 'posts:updated', postId });
  res.status(201).json({ post });
});

app.post('/api/posts/:id/like', requireAuth, (req: AuthedRequest, res) => {
  const postRow = db.prepare(`SELECT * FROM posts WHERE id = ?`).get(req.params.id) as any;
  if (!postRow) {
    res.status(404).json({ error: 'Post not found.' });
    return;
  }
  if (!canViewerAccessPost(postRow, req.userId!)) {
    res.status(403).json({ error: 'Cannot interact with this post.' });
    return;
  }

  const existing = db
    .prepare(`SELECT 1 FROM post_likes WHERE postId = ? AND userId = ?`)
    .get(postRow.id, req.userId!);
  if (existing) {
    db.prepare(`DELETE FROM post_likes WHERE postId = ? AND userId = ?`).run(
      postRow.id,
      req.userId!
    );
  } else {
    db.prepare(`INSERT INTO post_likes (postId, userId, createdAt) VALUES (?, ?, ?)`).run(
      postRow.id,
      req.userId!,
      new Date().toISOString()
    );
  }

  const post = hydratePost(postRow, req.userId!);
  broadcastAll({ type: 'posts:updated', postId: postRow.id });
  res.json({ post });
});

app.post('/api/posts/:id/comments', requireAuth, (req: AuthedRequest, res) => {
  const postRow = db.prepare(`SELECT * FROM posts WHERE id = ?`).get(req.params.id) as any;
  if (!postRow) {
    res.status(404).json({ error: 'Post not found.' });
    return;
  }
  if (!canViewerAccessPost(postRow, req.userId!)) {
    res.status(403).json({ error: 'Cannot comment on this post.' });
    return;
  }

  const content = String(req.body?.content || '').trim().slice(0, 500);
  if (!content) {
    res.status(400).json({ error: 'Comment text is required.' });
    return;
  }

  const spamError = checkSpamAndSanitize(req.userId!, content);
  if (spamError) {
    res.status(429).json({ error: spamError });
    return;
  }

  const commentId = `pcmt_${crypto.randomUUID().slice(0, 12)}`;
  db.prepare(
    `INSERT INTO post_comments (id, postId, userId, content, createdAt) VALUES (?, ?, ?, ?, ?)`
  ).run(commentId, postRow.id, req.userId!, content, new Date().toISOString());

  const post = hydratePost(postRow, req.userId!);
  broadcastAll({ type: 'posts:updated', postId: postRow.id });
  res.status(201).json({ post });
});

app.post('/api/posts/:id/share', requireAuth, (req: AuthedRequest, res) => {
  const postRow = db.prepare(`SELECT * FROM posts WHERE id = ?`).get(req.params.id) as any;
  if (!postRow) {
    res.status(404).json({ error: 'Post not found.' });
    return;
  }
  if (!canViewerAccessPost(postRow, req.userId!)) {
    res.status(403).json({ error: 'Cannot share this post.' });
    return;
  }

  const conversationId =
    typeof req.body?.conversationId === 'string' ? req.body.conversationId.trim() : '';

  let sharedMessage: any = null;
  if (conversationId) {
    const conv = db.prepare(`SELECT * FROM conversations WHERE id = ?`).get(conversationId) as any;
    if (!conv) {
      res.status(404).json({ error: 'Destination conversation not found.' });
      return;
    }
    const member = db
      .prepare(`SELECT role FROM conversation_members WHERE conversationId = ? AND userId = ?`)
      .get(conversationId, req.userId!) as { role: string } | undefined;

    if (!member) {
      if (conv.type === 'country' || conv.type === 'community') {
        db.prepare(
          `INSERT OR IGNORE INTO conversation_members (conversationId, userId, role, unreadCount, muted, archived, lastReadAt)
           VALUES (?, ?, 'member', 0, 0, 0, ?)`
        ).run(conversationId, req.userId!, new Date().toISOString());
      } else {
        res.status(403).json({ error: 'You are not a member of that conversation.' });
        return;
      }
    } else if (conv.type === 'broadcast' && member.role !== 'admin') {
      res.status(403).json({ error: 'Only channel admins can post in broadcast channels.' });
      return;
    }

    const hydratedBefore = hydratePost(postRow, req.userId!);
    const authorName = hydratedBefore?.author.fullName || 'AURIX member';
    const snippet = hydratedBefore?.caption
      ? hydratedBefore.caption.slice(0, 180)
      : 'Shared a post on AURIX';
    const firstPhoto = hydratedBefore?.mediaItems.find((m) => m.type === 'photo');
    const firstVideo = hydratedBefore?.mediaItems.find((m) => m.type === 'video');
    const msgType = firstPhoto ? 'image' : firstVideo ? 'video' : 'text';
    const msgMediaUrl = firstPhoto?.url || firstVideo?.url || null;
    const msgContent = `Shared post from ${authorName}: ${snippet}`;

    const now = new Date();
    const expiresAt =
      conv.disappearingSeconds > 0
        ? new Date(now.getTime() + conv.disappearingSeconds * 1000).toISOString()
        : null;
    const msgId = `msg_${crypto.randomUUID().slice(0, 12)}`;
    db.prepare(
      `INSERT INTO messages (
        id, conversationId, senderId, type, content, mediaUrl, expiresAt, createdAt
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      msgId,
      conversationId,
      req.userId!,
      msgType,
      msgContent,
      msgMediaUrl,
      expiresAt,
      now.toISOString()
    );
    db.prepare(`UPDATE conversations SET updatedAt = ? WHERE id = ?`).run(
      now.toISOString(),
      conversationId
    );
    db.prepare(
      `UPDATE conversation_members SET unreadCount = unreadCount + 1 WHERE conversationId = ? AND userId != ?`
    ).run(conversationId, req.userId!);

    sharedMessage = hydrateMessage(
      db.prepare(`SELECT * FROM messages WHERE id = ?`).get(msgId),
      req.userId!
    );
    broadcastToConversation(conversationId, {
      type: 'message:new',
      conversationId,
      message: sharedMessage,
    });
  }

  db.prepare(`UPDATE posts SET sharesCount = COALESCE(sharesCount, 0) + 1 WHERE id = ?`).run(
    postRow.id
  );
  const updatedRow = db.prepare(`SELECT * FROM posts WHERE id = ?`).get(postRow.id) as any;
  const post = hydratePost(updatedRow, req.userId!);
  broadcastAll({ type: 'posts:updated', postId: postRow.id });
  res.json({ post, message: sharedMessage });
});

app.delete('/api/posts/:id', requireAuth, (req: AuthedRequest, res) => {
  const postRow = db.prepare(`SELECT * FROM posts WHERE id = ?`).get(req.params.id) as any;
  if (!postRow) {
    res.status(404).json({ error: 'Post not found.' });
    return;
  }
  if (postRow.userId !== req.userId) {
    res.status(403).json({ error: 'You can only delete your own posts.' });
    return;
  }
  db.prepare(`DELETE FROM posts WHERE id = ?`).run(postRow.id);
  broadcastAll({ type: 'posts:updated', postId: postRow.id });
  res.json({ ok: true });
});

// ========================
// NOTIFICATIONS
// ========================

app.get('/api/notifications', requireAuth, (req: AuthedRequest, res) => {
  res.json({ notifications: getNotificationsForUser(req.userId!) });
});

app.post('/api/notifications/read-all', requireAuth, (req: AuthedRequest, res) => {
  db.prepare(`UPDATE notifications SET read = 1 WHERE userId = ?`).run(req.userId!);
  res.json({ ok: true });
});

// ========================
// WEBSOCKET REAL-TIME HUB
// ========================

wss.on('connection', (ws, req) => {
  const url = new URL(req.url || '/ws', 'http://localhost');
  const queryToken = url.searchParams.get('token');
  const cookies = parseCookies(req.headers.cookie);
  const token = queryToken || cookies[SESSION_COOKIE_NAME];
  const userId = getSessionUserId(token);

  if (!userId) {
    ws.close(4001, 'Unauthorized');
    return;
  }

  (ws as any).userId = userId;
  if (!userSockets.has(userId)) {
    userSockets.set(userId, new Set());
  }
  userSockets.get(userId)!.add(ws);
  socketSubscriptions.set(ws, new Set());

  db.prepare(`UPDATE users SET isOnline = 1, lastSeen = ? WHERE id = ?`).run(
    new Date().toISOString(),
    userId
  );
  broadcastCountryOnlineCounts();
  broadcastUserPresence(userId);

  ws.on('message', (raw) => {
    try {
      const event = JSON.parse(raw.toString());
      if (event.type === 'room:subscribe' && typeof event.conversationId === 'string') {
        socketSubscriptions.get(ws)?.add(event.conversationId);
      } else if (event.type === 'room:unsubscribe' && typeof event.conversationId === 'string') {
        socketSubscriptions.get(ws)?.delete(event.conversationId);
      } else if (event.type === 'typing' && typeof event.conversationId === 'string') {
        const conv = db
          .prepare(`SELECT type FROM conversations WHERE id = ?`)
          .get(event.conversationId) as { type: string } | undefined;
        const isMember = db
          .prepare(`SELECT 1 FROM conversation_members WHERE conversationId = ? AND userId = ?`)
          .get(event.conversationId, userId);
        if (isMember || (conv && ['country', 'community', 'broadcast'].includes(conv.type))) {
          const u = getUserById(userId);
          broadcastToConversation(event.conversationId, {
            type: 'typing',
            conversationId: event.conversationId,
            userId,
            fullName: u?.fullName || 'Someone',
            isTyping: Boolean(event.isTyping),
          });
        }
      } else if (event.type === 'conversation:read' && typeof event.conversationId === 'string') {
        const isMember = db
          .prepare(`SELECT 1 FROM conversation_members WHERE conversationId = ? AND userId = ?`)
          .get(event.conversationId, userId);
        if (isMember) {
          const readAt = new Date().toISOString();
          db.prepare(
            `UPDATE conversation_members SET unreadCount = 0, lastReadAt = ? WHERE conversationId = ? AND userId = ?`
          ).run(readAt, event.conversationId, userId);
          broadcastToConversation(event.conversationId, {
            type: 'conversation:read',
            conversationId: event.conversationId,
            userId,
            readAt,
          });
        }
      } else if (event.type?.startsWith('call:')) {
        // Relay WebRTC / Call signaling events to target participants
        if (event.targetUserId) {
          sendToUser(event.targetUserId, { ...event, fromUserId: userId });
        } else if (event.conversationId) {
          broadcastToConversation(event.conversationId, { ...event, fromUserId: userId });
        }
      }
    } catch {
      // Ignore malformed WS packets
    }
  });

  ws.on('close', () => {
    const set = userSockets.get(userId);
    if (set) {
      set.delete(ws);
      if (set.size === 0) {
        userSockets.delete(userId);
        // Keep seeded showcase users online only if they didn't log out, or mark offline for real users
        if (!['usr_haruto', 'usr_camille', 'usr_amara', 'usr_minjun', 'usr_aarav', 'usr_elena', 'usr_lukas', 'usr_maya', 'usr_zayd', 'usr_sofia', 'usr_liam', 'usr_kenji', 'usr_noor'].includes(userId)) {
          db.prepare(`UPDATE users SET isOnline = 0, lastSeen = ? WHERE id = ?`).run(
            new Date().toISOString(),
            userId
          );
          broadcastCountryOnlineCounts();
          broadcastUserPresence(userId);
        }
      }
    }
    socketSubscriptions.delete(ws);
  });
});

// Disappearing message sweep every 10 seconds
setInterval(() => {
  const now = new Date().toISOString();
  const expired = db
    .prepare(`SELECT id, conversationId FROM messages WHERE expiresAt IS NOT NULL AND expiresAt <= ?`)
    .all(now) as Array<{ id: string; conversationId: string }>;
  if (expired.length > 0) {
    db.prepare(`DELETE FROM messages WHERE expiresAt IS NOT NULL AND expiresAt <= ?`).run(now);
    for (const m of expired) {
      broadcastToConversation(m.conversationId, {
        type: 'message:expired',
        conversationId: m.conversationId,
        messageId: m.id,
      });
    }
  }
}, 10_000);

// API error handler (e.g. multer file size/type rejections)
app.use('/api', (err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  const status = err?.status || (err?.code === 'LIMIT_FILE_SIZE' ? 413 : 400);
  res.status(status).json({ error: err?.message || 'Request error' });
});

// ========================
// VITE / STATIC SERVING
// ========================

function resolveServerPort(): number {
  const portArgIdx = process.argv.indexOf('--port');
  if (portArgIdx !== -1 && process.argv[portArgIdx + 1]) {
    const parsed = Number(process.argv[portArgIdx + 1]);
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  if (process.env.NODE_ENV !== 'production') {
    if (process.env.NGINX_PORT && process.env.PORT === process.env.NGINX_PORT) {
      return Number(process.env.DEFAULT_APP_PORT || 3000);
    }
    return Number(process.env.PORT || process.env.DEFAULT_APP_PORT || 3000);
  }
  return Number(process.env.PORT || 3000);
}

async function start() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const PORT = resolveServerPort();
  server.listen(PORT, '0.0.0.0', () => {
    console.log(`AURIX Chat server listening on http://0.0.0.0:${PORT}`);
  });
}

start();
