import fs from 'fs';
import path from 'path';
import { DatabaseSync } from 'node:sqlite';

const DATA_DIR = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const DB_PATH = path.join(DATA_DIR, 'aurix.db');
export const db = new DatabaseSync(DB_PATH);

db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

export function initSchema(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS app_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT UNIQUE NOT NULL,
      passwordHash TEXT NOT NULL,
      username TEXT UNIQUE NOT NULL,
      fullName TEXT NOT NULL,
      bio TEXT NOT NULL DEFAULT '',
      avatarUrl TEXT NOT NULL DEFAULT '',
      coverUrl TEXT NOT NULL DEFAULT '',
      countryCode TEXT NOT NULL DEFAULT 'US',
      nativeLanguage TEXT NOT NULL DEFAULT 'en',
      learningLanguages TEXT NOT NULL DEFAULT '[]',
      interests TEXT NOT NULL DEFAULT '[]',
      socialLinks TEXT NOT NULL DEFAULT '{}',
      verified INTEGER NOT NULL DEFAULT 0,
      emailVerified INTEGER NOT NULL DEFAULT 0,
      twoFactorEnabled INTEGER NOT NULL DEFAULT 0,
      twoFactorSecret TEXT,
      recoveryCodeHash TEXT,
      themePreference TEXT NOT NULL DEFAULT 'dark',
      preferredLanguage TEXT NOT NULL DEFAULT 'en',
      autoTranslate INTEGER NOT NULL DEFAULT 0,
      isOnline INTEGER NOT NULL DEFAULT 0,
      lastSeen TEXT NOT NULL,
      privacy TEXT NOT NULL DEFAULT '{}',
      createdAt TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      tokenHash TEXT PRIMARY KEY,
      userId TEXT NOT NULL,
      expiresAt TEXT NOT NULL,
      createdAt TEXT NOT NULL,
      FOREIGN KEY (userId) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS otp_codes (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL,
      purpose TEXT NOT NULL,
      codeHash TEXT NOT NULL,
      expiresAt TEXT NOT NULL,
      attempts INTEGER NOT NULL DEFAULT 0,
      used INTEGER NOT NULL DEFAULT 0,
      createdAt TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS follows (
      followerId TEXT NOT NULL,
      followingId TEXT NOT NULL,
      createdAt TEXT NOT NULL,
      PRIMARY KEY (followerId, followingId),
      FOREIGN KEY (followerId) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (followingId) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS friendships (
      userA TEXT NOT NULL,
      userB TEXT NOT NULL,
      createdAt TEXT NOT NULL,
      PRIMARY KEY (userA, userB),
      FOREIGN KEY (userA) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (userB) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS friend_requests (
      id TEXT PRIMARY KEY,
      fromUserId TEXT NOT NULL,
      toUserId TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      createdAt TEXT NOT NULL,
      UNIQUE (fromUserId, toUserId),
      FOREIGN KEY (fromUserId) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (toUserId) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS blocks (
      blockerId TEXT NOT NULL,
      blockedId TEXT NOT NULL,
      createdAt TEXT NOT NULL,
      PRIMARY KEY (blockerId, blockedId),
      FOREIGN KEY (blockerId) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (blockedId) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS reports (
      id TEXT PRIMARY KEY,
      reporterId TEXT NOT NULL,
      targetUserId TEXT NOT NULL,
      targetMessageId TEXT,
      reason TEXT NOT NULL,
      details TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'open',
      createdAt TEXT NOT NULL,
      FOREIGN KEY (reporterId) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (targetUserId) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS recent_countries (
      userId TEXT NOT NULL,
      countryCode TEXT NOT NULL,
      selectedAt TEXT NOT NULL,
      PRIMARY KEY (userId, countryCode),
      FOREIGN KEY (userId) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS notes (
      id TEXT PRIMARY KEY,
      userId TEXT NOT NULL,
      text TEXT NOT NULL,
      emoji TEXT NOT NULL DEFAULT '',
      musicTitle TEXT,
      musicArtist TEXT,
      audience TEXT NOT NULL DEFAULT 'friends',
      countryCode TEXT,
      expiresAt TEXT NOT NULL,
      createdAt TEXT NOT NULL,
      FOREIGN KEY (userId) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS conversations (
      id TEXT PRIMARY KEY,
      type TEXT NOT NULL,
      title TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      avatarUrl TEXT NOT NULL DEFAULT '',
      countryCode TEXT,
      disappearingSeconds INTEGER NOT NULL DEFAULT 0,
      encrypted INTEGER NOT NULL DEFAULT 1,
      createdBy TEXT NOT NULL,
      createdAt TEXT NOT NULL,
      updatedAt TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS conversation_members (
      conversationId TEXT NOT NULL,
      userId TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'member',
      unreadCount INTEGER NOT NULL DEFAULT 0,
      muted INTEGER NOT NULL DEFAULT 0,
      archived INTEGER NOT NULL DEFAULT 0,
      lastReadAt TEXT,
      PRIMARY KEY (conversationId, userId),
      FOREIGN KEY (conversationId) REFERENCES conversations(id) ON DELETE CASCADE,
      FOREIGN KEY (userId) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS messages (
      id TEXT PRIMARY KEY,
      conversationId TEXT NOT NULL,
      senderId TEXT NOT NULL,
      type TEXT NOT NULL DEFAULT 'text',
      content TEXT NOT NULL DEFAULT '',
      mediaUrl TEXT,
      mediaName TEXT,
      mediaSize INTEGER,
      durationSec INTEGER,
      replyToId TEXT,
      forwardedFromId TEXT,
      editedAt TEXT,
      deletedForEveryone INTEGER NOT NULL DEFAULT 0,
      deletedBy TEXT NOT NULL DEFAULT '[]',
      pinned INTEGER NOT NULL DEFAULT 0,
      expiresAt TEXT,
      createdAt TEXT NOT NULL,
      FOREIGN KEY (conversationId) REFERENCES conversations(id) ON DELETE CASCADE,
      FOREIGN KEY (senderId) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS message_reactions (
      messageId TEXT NOT NULL,
      userId TEXT NOT NULL,
      emoji TEXT NOT NULL,
      createdAt TEXT NOT NULL,
      PRIMARY KEY (messageId, userId, emoji),
      FOREIGN KEY (messageId) REFERENCES messages(id) ON DELETE CASCADE,
      FOREIGN KEY (userId) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS message_translations (
      messageId TEXT NOT NULL,
      targetLang TEXT NOT NULL,
      translatedText TEXT NOT NULL,
      detectedLanguage TEXT,
      createdAt TEXT NOT NULL,
      PRIMARY KEY (messageId, targetLang),
      FOREIGN KEY (messageId) REFERENCES messages(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY,
      userId TEXT NOT NULL,
      type TEXT NOT NULL,
      actorId TEXT,
      referenceId TEXT,
      title TEXT NOT NULL,
      body TEXT NOT NULL,
      read INTEGER NOT NULL DEFAULT 0,
      createdAt TEXT NOT NULL,
      FOREIGN KEY (userId) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS posts (
      id TEXT PRIMARY KEY,
      userId TEXT NOT NULL,
      mediaType TEXT NOT NULL DEFAULT 'photo',
      mediaUrl TEXT NOT NULL DEFAULT '',
      mediaItems TEXT NOT NULL DEFAULT '[]',
      caption TEXT NOT NULL DEFAULT '',
      audience TEXT NOT NULL DEFAULT 'public',
      locationLabel TEXT NOT NULL DEFAULT '',
      countryCode TEXT,
      sharesCount INTEGER NOT NULL DEFAULT 0,
      createdAt TEXT NOT NULL,
      FOREIGN KEY (userId) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS post_likes (
      postId TEXT NOT NULL,
      userId TEXT NOT NULL,
      createdAt TEXT NOT NULL,
      PRIMARY KEY (postId, userId),
      FOREIGN KEY (postId) REFERENCES posts(id) ON DELETE CASCADE,
      FOREIGN KEY (userId) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS post_comments (
      id TEXT PRIMARY KEY,
      postId TEXT NOT NULL,
      userId TEXT NOT NULL,
      content TEXT NOT NULL,
      createdAt TEXT NOT NULL,
      FOREIGN KEY (postId) REFERENCES posts(id) ON DELETE CASCADE,
      FOREIGN KEY (userId) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS call_logs (
      id TEXT PRIMARY KEY,
      conversationId TEXT NOT NULL,
      initiatorId TEXT NOT NULL,
      mode TEXT NOT NULL DEFAULT 'voice',
      status TEXT NOT NULL DEFAULT 'completed',
      durationSec INTEGER NOT NULL DEFAULT 0,
      startedAt TEXT NOT NULL,
      endedAt TEXT,
      FOREIGN KEY (conversationId) REFERENCES conversations(id) ON DELETE CASCADE,
      FOREIGN KEY (initiatorId) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_messages_conv_created ON messages(conversationId, createdAt);
    CREATE INDEX IF NOT EXISTS idx_users_country ON users(countryCode);
    CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(userId, createdAt);
    CREATE INDEX IF NOT EXISTS idx_posts_created ON posts(createdAt DESC);
    CREATE INDEX IF NOT EXISTS idx_post_comments_post ON post_comments(postId, createdAt);
    CREATE INDEX IF NOT EXISTS idx_call_logs_started ON call_logs(startedAt DESC);
  `);

  // Safe schema migration for existing posts tables
  const postCols = db.prepare(`PRAGMA table_info(posts)`).all() as Array<{ name: string }>;
  const colNames = new Set(postCols.map((c) => c.name));
  if (!colNames.has('mediaItems')) {
    db.exec(`ALTER TABLE posts ADD COLUMN mediaItems TEXT NOT NULL DEFAULT '[]'`);
  }
  if (!colNames.has('audience')) {
    db.exec(`ALTER TABLE posts ADD COLUMN audience TEXT NOT NULL DEFAULT 'public'`);
  }
  if (!colNames.has('sharesCount')) {
    db.exec(`ALTER TABLE posts ADD COLUMN sharesCount INTEGER NOT NULL DEFAULT 0`);
  }
}
