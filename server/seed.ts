import crypto from 'crypto';
import { db } from './db';
import { hashPassword } from './auth';

function uid(prefix: string): string {
  return `${prefix}_${crypto.randomUUID().slice(0, 12)}`;
}

export function seedIfEmpty(): void {
  const row = db.prepare(`SELECT COUNT(*) as count FROM users`).get() as { count: number };
  if (row.count > 0) return;

  const now = new Date();
  const minutesAgo = (m: number) => new Date(now.getTime() - m * 60_000).toISOString();
  const hoursFromNow = (h: number) => new Date(now.getTime() + h * 3_600_000).toISOString();

  // Demo password for seeded sample accounts: "AurixGlobal2026!"
  const demoHash = hashPassword('AurixGlobal2026!');

  const seedUsers = [
    {
      id: 'usr_aria',
      email: 'aria@aurix.chat',
      username: 'aria.chen',
      fullName: 'Aria Chen',
      bio: 'Product architect & polyglot exploring Tokyo & Singapore design culture.',
      avatarUrl: '/src/assets/images/avatar_aria_chen.jpg',
      coverUrl: '/src/assets/images/cover_global_horizon.jpg',
      countryCode: 'JP',
      nativeLanguage: 'en',
      learningLanguages: ['ja', 'es', 'fr'],
      interests: ['Design', 'Architecture', 'Language Exchange', 'Photography'],
      socialLinks: { website: 'https://ariachen.design', x: '@ariachen' },
      verified: 1,
      isOnline: 1,
      lastSeen: minutesAgo(0),
      privacy: {
        showCountry: true,
        allowDiscovery: true,
        whoCanMessage: 'everyone',
        whoCanSeeOnline: 'everyone',
        whoCanSendFriendRequests: 'everyone',
      },
    },
    {
      id: 'usr_mateo',
      email: 'mateo@aurix.chat',
      username: 'mateo.silva',
      fullName: 'Mateo Silva',
      bio: 'Creative technologist & bossa nova guitarist in São Paulo.',
      avatarUrl: '/src/assets/images/avatar_mateo_silva.jpg',
      coverUrl: '/src/assets/images/cover_global_horizon.jpg',
      countryCode: 'BR',
      nativeLanguage: 'pt',
      learningLanguages: ['en', 'ja'],
      interests: ['Music Production', 'Software Engineering', 'Travel & Culture', 'Culinary Arts'],
      socialLinks: { github: 'mateosilva', instagram: '@mateo.sp' },
      verified: 1,
      isOnline: 1,
      lastSeen: minutesAgo(0),
      privacy: {
        showCountry: true,
        allowDiscovery: true,
        whoCanMessage: 'everyone',
        whoCanSeeOnline: 'everyone',
        whoCanSendFriendRequests: 'everyone',
      },
    },
    {
      id: 'usr_haruto',
      email: 'haruto@aurix.chat',
      username: 'haruto.t',
      fullName: 'Haruto Takahashi',
      bio: 'Minimalist UI craftsman & street photographer in Shibuya.',
      avatarUrl: '',
      coverUrl: '',
      countryCode: 'JP',
      nativeLanguage: 'ja',
      learningLanguages: ['en', 'ko'],
      interests: ['Photography', 'Design', 'World Cinema'],
      socialLinks: { instagram: '@haruto_frame' },
      verified: 1,
      isOnline: 1,
      lastSeen: minutesAgo(1),
      privacy: {
        showCountry: true,
        allowDiscovery: true,
        whoCanMessage: 'everyone',
        whoCanSeeOnline: 'everyone',
        whoCanSendFriendRequests: 'everyone',
      },
    },
    {
      id: 'usr_camille',
      email: 'camille@aurix.chat',
      username: 'camille.laurent',
      fullName: 'Camille Laurent',
      bio: 'Editorial curator & cinema buff in Lyon. Always open for French-English practice.',
      avatarUrl: '',
      coverUrl: '',
      countryCode: 'FR',
      nativeLanguage: 'fr',
      learningLanguages: ['en', 'it', 'es'],
      interests: ['World Cinema', 'Literature', 'Language Exchange', 'Culinary Arts'],
      socialLinks: { website: 'https://camillelaurent.fr' },
      verified: 1,
      isOnline: 1,
      lastSeen: minutesAgo(2),
      privacy: {
        showCountry: true,
        allowDiscovery: true,
        whoCanMessage: 'everyone',
        whoCanSeeOnline: 'everyone',
        whoCanSendFriendRequests: 'everyone',
      },
    },
    {
      id: 'usr_amara',
      email: 'amara@aurix.chat',
      username: 'amara.okafor',
      fullName: 'Amara Okafor',
      bio: 'Fintech systems engineer in Lagos. Love startups, afrobeats & running.',
      avatarUrl: '',
      coverUrl: '',
      countryCode: 'NG',
      nativeLanguage: 'en',
      learningLanguages: ['fr', 'sw'],
      interests: ['Startups', 'Software Engineering', 'Fitness & Running', 'Music Production'],
      socialLinks: { github: 'amaraokafor' },
      verified: 1,
      isOnline: 1,
      lastSeen: minutesAgo(0),
      privacy: {
        showCountry: true,
        allowDiscovery: true,
        whoCanMessage: 'everyone',
        whoCanSeeOnline: 'everyone',
        whoCanSendFriendRequests: 'everyone',
      },
    },
    {
      id: 'usr_minjun',
      email: 'minjun@aurix.chat',
      username: 'minjun.park',
      fullName: 'Minjun Park',
      bio: 'Audio spatial designer in Seoul. Building soundscapes & learning Spanish.',
      avatarUrl: '',
      coverUrl: '',
      countryCode: 'KR',
      nativeLanguage: 'ko',
      learningLanguages: ['es', 'en'],
      interests: ['Music Production', 'Gaming', 'Language Exchange'],
      socialLinks: { x: '@minjun_audio' },
      verified: 0,
      isOnline: 1,
      lastSeen: minutesAgo(3),
      privacy: {
        showCountry: true,
        allowDiscovery: true,
        whoCanMessage: 'everyone',
        whoCanSeeOnline: 'everyone',
        whoCanSendFriendRequests: 'everyone',
      },
    },
    {
      id: 'usr_aarav',
      email: 'aarav@aurix.chat',
      username: 'aarav.mehta',
      fullName: 'Aarav Mehta',
      bio: 'Climate-tech founder in Bengaluru. Coffee enthusiast & science reader.',
      avatarUrl: '',
      coverUrl: '',
      countryCode: 'IN',
      nativeLanguage: 'hi',
      learningLanguages: ['en', 'de'],
      interests: ['Climate & Nature', 'Startups', 'Science & Space'],
      socialLinks: { website: 'https://aarav.earth' },
      verified: 1,
      isOnline: 1,
      lastSeen: minutesAgo(1),
      privacy: {
        showCountry: true,
        allowDiscovery: true,
        whoCanMessage: 'everyone',
        whoCanSeeOnline: 'everyone',
        whoCanSendFriendRequests: 'everyone',
      },
    },
    {
      id: 'usr_elena',
      email: 'elena@aurix.chat',
      username: 'elena.vargas',
      fullName: 'Elena Vargas',
      bio: 'Marine biologist & underwater photographer based in Sydney.',
      avatarUrl: '',
      coverUrl: '',
      countryCode: 'AU',
      nativeLanguage: 'en',
      learningLanguages: ['es', 'pt'],
      interests: ['Photography', 'Climate & Nature', 'Travel & Culture'],
      socialLinks: { instagram: '@elena_reef' },
      verified: 0,
      isOnline: 1,
      lastSeen: minutesAgo(4),
      privacy: {
        showCountry: true,
        allowDiscovery: true,
        whoCanMessage: 'everyone',
        whoCanSeeOnline: 'everyone',
        whoCanSendFriendRequests: 'everyone',
      },
    },
    {
      id: 'usr_lukas',
      email: 'lukas@aurix.chat',
      username: 'lukas.weber',
      fullName: 'Lukas Weber',
      bio: 'Industrial designer in Berlin. Obsessed with typography & acoustic hardware.',
      avatarUrl: '',
      coverUrl: '',
      countryCode: 'DE',
      nativeLanguage: 'de',
      learningLanguages: ['en', 'ja'],
      interests: ['Design', 'Architecture', 'Music Production'],
      socialLinks: { website: 'https://weber-studio.de' },
      verified: 1,
      isOnline: 1,
      lastSeen: minutesAgo(2),
      privacy: {
        showCountry: true,
        allowDiscovery: true,
        whoCanMessage: 'everyone',
        whoCanSeeOnline: 'everyone',
        whoCanSendFriendRequests: 'everyone',
      },
    },
    {
      id: 'usr_maya',
      email: 'maya@aurix.chat',
      username: 'maya.lin',
      fullName: 'Maya Lin-Torres',
      bio: 'Documentary producer in Toronto. Connecting storytellers worldwide.',
      avatarUrl: '',
      coverUrl: '',
      countryCode: 'CA',
      nativeLanguage: 'en',
      learningLanguages: ['fr', 'es'],
      interests: ['World Cinema', 'Travel & Culture', 'Literature'],
      socialLinks: { x: '@mayaltorres' },
      verified: 1,
      isOnline: 1,
      lastSeen: minutesAgo(0),
      privacy: {
        showCountry: true,
        allowDiscovery: true,
        whoCanMessage: 'everyone',
        whoCanSeeOnline: 'everyone',
        whoCanSendFriendRequests: 'everyone',
      },
    },
    {
      id: 'usr_zayd',
      email: 'zayd@aurix.chat',
      username: 'zayd.mansour',
      fullName: 'Zayd Mansour',
      bio: 'Architectural photographer in Cairo & Dubai.',
      avatarUrl: '',
      coverUrl: '',
      countryCode: 'EG',
      nativeLanguage: 'ar',
      learningLanguages: ['en', 'fr'],
      interests: ['Architecture', 'Photography', 'Travel & Culture'],
      socialLinks: { instagram: '@zayd.arch' },
      verified: 0,
      isOnline: 1,
      lastSeen: minutesAgo(5),
      privacy: {
        showCountry: true,
        allowDiscovery: true,
        whoCanMessage: 'everyone',
        whoCanSeeOnline: 'everyone',
        whoCanSendFriendRequests: 'everyone',
      },
    },
    {
      id: 'usr_sofia',
      email: 'sofia@aurix.chat',
      username: 'sofia.morales',
      fullName: 'Sofía Morales',
      bio: 'Culinary researcher & ceramics artist in Mexico City.',
      avatarUrl: '',
      coverUrl: '',
      countryCode: 'MX',
      nativeLanguage: 'es',
      learningLanguages: ['en', 'it'],
      interests: ['Culinary Arts', 'Design', 'Travel & Culture'],
      socialLinks: { instagram: '@sofiamorales.cdmx' },
      verified: 0,
      isOnline: 1,
      lastSeen: minutesAgo(6),
      privacy: {
        showCountry: true,
        allowDiscovery: true,
        whoCanMessage: 'everyone',
        whoCanSeeOnline: 'everyone',
        whoCanSendFriendRequests: 'everyone',
      },
    },
    {
      id: 'usr_liam',
      email: 'liam@aurix.chat',
      username: 'liam.oconnor',
      fullName: 'Liam O’Connor',
      bio: 'Distributed systems engineer in New York. Running & coffee roasting.',
      avatarUrl: '',
      coverUrl: '',
      countryCode: 'US',
      nativeLanguage: 'en',
      learningLanguages: ['es', 'ja'],
      interests: ['Software Engineering', 'Fitness & Running', 'Startups'],
      socialLinks: { github: 'liamoconnor' },
      verified: 1,
      isOnline: 1,
      lastSeen: minutesAgo(0),
      privacy: {
        showCountry: true,
        allowDiscovery: true,
        whoCanMessage: 'everyone',
        whoCanSeeOnline: 'everyone',
        whoCanSendFriendRequests: 'everyone',
      },
    },
    {
      id: 'usr_chloe',
      email: 'chloe@aurix.chat',
      username: 'chloe.bennett',
      fullName: 'Chloe Bennett',
      bio: 'Bookshop owner & translator in London.',
      avatarUrl: '',
      coverUrl: '',
      countryCode: 'GB',
      nativeLanguage: 'en',
      learningLanguages: ['fr', 'de'],
      interests: ['Literature', 'Language Exchange', 'Culinary Arts'],
      socialLinks: {},
      verified: 0,
      isOnline: 0,
      lastSeen: minutesAgo(28),
      privacy: {
        showCountry: true,
        allowDiscovery: true,
        whoCanMessage: 'everyone',
        whoCanSeeOnline: 'everyone',
        whoCanSendFriendRequests: 'everyone',
      },
    },
    {
      id: 'usr_kenji',
      email: 'kenji@aurix.chat',
      username: 'kenji.sato',
      fullName: 'Kenji Sato',
      bio: 'Indie game developer in Kyoto. Building pixel-art worlds.',
      avatarUrl: '',
      coverUrl: '',
      countryCode: 'JP',
      nativeLanguage: 'ja',
      learningLanguages: ['en'],
      interests: ['Gaming', 'Software Engineering', 'Music Production'],
      socialLinks: {},
      verified: 0,
      isOnline: 1,
      lastSeen: minutesAgo(2),
      privacy: {
        showCountry: true,
        allowDiscovery: true,
        whoCanMessage: 'everyone',
        whoCanSeeOnline: 'everyone',
        whoCanSendFriendRequests: 'everyone',
      },
    },
    {
      id: 'usr_noor',
      email: 'noor@aurix.chat',
      username: 'noor.almansoor',
      fullName: 'Noor Al-Mansoor',
      bio: 'Aerospace research fellow in Abu Dhabi.',
      avatarUrl: '',
      coverUrl: '',
      countryCode: 'AE',
      nativeLanguage: 'ar',
      learningLanguages: ['en', 'zh'],
      interests: ['Science & Space', 'Photography', 'Architecture'],
      socialLinks: {},
      verified: 1,
      isOnline: 1,
      lastSeen: minutesAgo(3),
      privacy: {
        showCountry: true,
        allowDiscovery: true,
        whoCanMessage: 'everyone',
        whoCanSeeOnline: 'everyone',
        whoCanSendFriendRequests: 'everyone',
      },
    },
  ];

  const insertUser = db.prepare(`
    INSERT INTO users (
      id, email, passwordHash, username, fullName, bio, avatarUrl, coverUrl,
      countryCode, nativeLanguage, learningLanguages, interests, socialLinks,
      verified, emailVerified, twoFactorEnabled, themePreference, preferredLanguage,
      autoTranslate, isOnline, lastSeen, privacy, createdAt
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 0, 'dark', ?, 0, ?, ?, ?, ?)
  `);

  for (const u of seedUsers) {
    insertUser.run(
      u.id,
      u.email,
      demoHash,
      u.username,
      u.fullName,
      u.bio,
      u.avatarUrl,
      u.coverUrl,
      u.countryCode,
      u.nativeLanguage,
      JSON.stringify(u.learningLanguages),
      JSON.stringify(u.interests),
      JSON.stringify(u.socialLinks),
      u.verified,
      u.nativeLanguage,
      u.isOnline,
      u.lastSeen,
      JSON.stringify(u.privacy),
      minutesAgo(60 * 24 * 14)
    );
  }

  // Friendships for Aria Chen & Mateo Silva so Online Friends / Mutual Friends are rich
  const addFriend = (a: string, b: string) => {
    const [u1, u2] = a < b ? [a, b] : [b, a];
    db.prepare(`INSERT OR IGNORE INTO friendships (userA, userB, createdAt) VALUES (?, ?, ?)`).run(
      u1,
      u2,
      minutesAgo(600)
    );
    db.prepare(`INSERT OR IGNORE INTO follows (followerId, followingId, createdAt) VALUES (?, ?, ?)`).run(
      a,
      b,
      minutesAgo(600)
    );
    db.prepare(`INSERT OR IGNORE INTO follows (followerId, followingId, createdAt) VALUES (?, ?, ?)`).run(
      b,
      a,
      minutesAgo(600)
    );
  };

  addFriend('usr_aria', 'usr_mateo');
  addFriend('usr_aria', 'usr_haruto');
  addFriend('usr_aria', 'usr_camille');
  addFriend('usr_aria', 'usr_amara');
  addFriend('usr_aria', 'usr_liam');
  addFriend('usr_mateo', 'usr_haruto');
  addFriend('usr_mateo', 'usr_camille');
  addFriend('usr_mateo', 'usr_sofia');
  addFriend('usr_haruto', 'usr_kenji');
  addFriend('usr_amara', 'usr_aarav');

  // Pending incoming friend request for Aria from Minjun Park
  db.prepare(
    `INSERT INTO friend_requests (id, fromUserId, toUserId, status, createdAt) VALUES (?, ?, ?, 'pending', ?)`
  ).run(uid('fr'), 'usr_minjun', 'usr_aria', minutesAgo(18));

  db.prepare(
    `INSERT INTO notifications (id, userId, type, actorId, referenceId, title, body, read, createdAt) VALUES (?, 'usr_aria', 'friend_request', 'usr_minjun', 'usr_minjun', 'New Friend Request', 'Minjun Park from South Korea wants to connect with you.', 0, ?)`
  ).run(uid('ntf'), minutesAgo(18));

  // Recent countries for Aria
  ['JP', 'BR', 'FR', 'NG', 'US', 'KR'].forEach((code, idx) => {
    db.prepare(
      `INSERT INTO recent_countries (userId, countryCode, selectedAt) VALUES ('usr_aria', ?, ?)`
    ).run(code, minutesAgo(idx * 20));
  });

  // Seed Instagram-style Notes
  const insertNote = db.prepare(`
    INSERT INTO notes (id, userId, text, emoji, musicTitle, musicArtist, audience, countryCode, expiresAt, createdAt)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insertNote.run(
    'note_aria',
    'usr_aria',
    'Sketching new interface grids over matcha in Shibuya',
    '✨',
    'Midnight in Shibuya',
    'Kaito Mori',
    'worldwide',
    'JP',
    hoursFromNow(20),
    minutesAgo(25)
  );
  insertNote.run(
    'note_mateo',
    'usr_mateo',
    'Recording acoustic stems tonight — anyone up for a jam?',
    '🎸',
    'Rio Horizon',
    'Clara Luz',
    'worldwide',
    'BR',
    hoursFromNow(22),
    minutesAgo(14)
  );
  insertNote.run(
    'note_camille',
    'usr_camille',
    'Rainy afternoon reading in Lyon. Happy to chat in FR/EN!',
    '☕',
    'Seine Reverie',
    'Lucie Laurent',
    'worldwide',
    'FR',
    hoursFromNow(18),
    minutesAgo(42)
  );
  insertNote.run(
    'note_amara',
    'usr_amara',
    'Just finished a 10K by the lagoon. Ready for sprint review!',
    '🏃🏾‍♀️',
    'Sahara Dusk',
    'Amara Diallo',
    'worldwide',
    'NG',
    hoursFromNow(19),
    minutesAgo(33)
  );
  insertNote.run(
    'note_minjun',
    'usr_minjun',
    'Testing spatial reverb patches in the studio',
    '🎧',
    'Seoul Neon',
    'Minjun Park',
    'worldwide',
    'KR',
    hoursFromNow(21),
    minutesAgo(9)
  );

  // Conversations
  const insertConv = db.prepare(`
    INSERT INTO conversations (id, type, title, description, avatarUrl, countryCode, disappearingSeconds, encrypted, createdBy, createdAt, updatedAt)
    VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?)
  `);
  const addMember = db.prepare(`
    INSERT OR IGNORE INTO conversation_members (conversationId, userId, role, unreadCount, muted, archived, lastReadAt)
    VALUES (?, ?, ?, ?, 0, 0, ?)
  `);
  const insertMsg = db.prepare(`
    INSERT INTO messages (id, conversationId, senderId, type, content, replyToId, pinned, createdAt)
    VALUES (?, ?, ?, 'text', ?, ?, ?, ?)
  `);

  // 1. Direct: Aria <-> Mateo
  insertConv.run('conv_dm_aria_mateo', 'direct', 'Mateo Silva', '', '', 'BR', 1, 'usr_aria', minutesAgo(200), minutesAgo(4));
  addMember.run('conv_dm_aria_mateo', 'usr_aria', 'member', 1, minutesAgo(30));
  addMember.run('conv_dm_aria_mateo', 'usr_mateo', 'member', 0, minutesAgo(4));
  insertMsg.run('msg_1', 'conv_dm_aria_mateo', 'usr_aria', 'Hey Mateo! How did the acoustic session go in São Paulo?', null, 0, minutesAgo(45));
  insertMsg.run('msg_2', 'conv_dm_aria_mateo', 'usr_mateo', 'Oi Aria! Ficou incrível — acabei de exportar a faixa nova e quero te mostrar!', null, 1, minutesAgo(4));

  // 2. Direct: Aria <-> Haruto (Japanese message to test Gemini translation!)
  insertConv.run('conv_dm_aria_haruto', 'direct', 'Haruto Takahashi', '', '', 'JP', 1, 'usr_aria', minutesAgo(400), minutesAgo(12));
  addMember.run('conv_dm_aria_haruto', 'usr_aria', 'member', 1, minutesAgo(60));
  addMember.run('conv_dm_aria_haruto', 'usr_haruto', 'member', 0, minutesAgo(12));
  insertMsg.run('msg_3', 'conv_dm_aria_haruto', 'usr_haruto', 'こんにちは！今週末、代々木公園でフォトウォークをしませんか？', null, 0, minutesAgo(12));

  // 3. Direct: Aria <-> Camille (French message)
  insertConv.run('conv_dm_aria_camille', 'direct', 'Camille Laurent', '', '', 'FR', 1, 'usr_aria', minutesAgo(500), minutesAgo(35));
  addMember.run('conv_dm_aria_camille', 'usr_aria', 'member', 0, minutesAgo(30));
  addMember.run('conv_dm_aria_camille', 'usr_camille', 'member', 0, minutesAgo(35));
  insertMsg.run('msg_4', 'conv_dm_aria_camille', 'usr_camille', 'Salut Aria ! Je prépare la sélection cinéma de la semaine à Lyon.', null, 0, minutesAgo(35));

  // 4. Group: Global Design & Tech Collective
  insertConv.run(
    'conv_grp_global_design',
    'group',
    'Global Design & Systems',
    'Cross-timezone designers, engineers, and builders sharing architecture and prototypes.',
    '',
    null,
    1,
    'usr_aria',
    minutesAgo(1200),
    minutesAgo(8)
  );
  ['usr_aria', 'usr_mateo', 'usr_amara', 'usr_lukas', 'usr_liam'].forEach((id, i) =>
    addMember.run('conv_grp_global_design', id, i === 0 ? 'admin' : 'member', id === 'usr_aria' ? 2 : 0, minutesAgo(40))
  );
  insertMsg.run('msg_5', 'conv_grp_global_design', 'usr_lukas', 'Guten Tag from Berlin! Just pushed the new typography grid spec.', null, 1, minutesAgo(22));
  insertMsg.run('msg_6', 'conv_grp_global_design', 'usr_amara', 'Looks super crisp Lukas. Testing the dark mode contrast across OLED displays now.', 'msg_5', 0, minutesAgo(8));

  // 5. Community Channel: Worldwide Polyglots Exchange
  insertConv.run(
    'conv_comm_polyglots',
    'community',
    'Worldwide Polyglots Exchange',
    'Practice 30+ languages together with native speakers and live translation.',
    '',
    null,
    0,
    'usr_camille',
    minutesAgo(2000),
    minutesAgo(15)
  );
  seedUsers.slice(0, 10).forEach((u, i) =>
    addMember.run('conv_comm_polyglots', u.id, i === 3 ? 'admin' : 'member', 0, minutesAgo(50))
  );
  insertMsg.run('msg_7', 'conv_comm_polyglots', 'usr_sofia', '¡Hola a todos! ¿Alguien practicando español hoy desde México o América Latina?', null, 0, minutesAgo(50));
  insertMsg.run('msg_8', 'conv_comm_polyglots', 'usr_minjun', '안녕하세요! 저는 오늘 스페인어를 연습하고 있어요.', 'msg_7', 0, minutesAgo(15));

  // 6. Broadcast Channel: AURIX Global Dispatch
  insertConv.run(
    'conv_bcast_aurix',
    'broadcast',
    'AURIX Global Dispatch',
    'Official worldwide platform updates, cultural spotlights, and community releases.',
    '/src/assets/images/aurix_brand_mark.jpg',
    null,
    0,
    'usr_aria',
    minutesAgo(5000),
    minutesAgo(60)
  );
  seedUsers.forEach((u, i) =>
    addMember.run('conv_bcast_aurix', u.id, i === 0 ? 'admin' : 'member', 0, minutesAgo(100))
  );
  insertMsg.run(
    'msg_9',
    'conv_bcast_aurix',
    'usr_aria',
    'Welcome to AURIX Chat! Real-time translation, 195 country discovery rooms, Notes, and encrypted calls are now live worldwide.',
    null,
    1,
    minutesAgo(60)
  );

  // 7. Country Public Chat Rooms for featured countries (all 195 countries auto-provision on first open!)
  const featuredRooms = [
    { code: 'JP', title: 'Japan Public Room', sender: 'usr_haruto', text: '東京・大阪・京都から参加している皆さん、こんばんは！今日はどんな一日でしたか？' },
    { code: 'BR', title: 'Brazil Public Room', sender: 'usr_mateo', text: 'Bem-vindos à sala pública do Brasil! Quem está online em São Paulo, Rio ou Recife?' },
    { code: 'FR', title: 'France Public Room', sender: 'usr_camille', text: 'Bonjour à tous ! Discutons culture, cinéma et cafés de quartier.' },
    { code: 'US', title: 'United States Public Room', sender: 'usr_liam', text: 'Good morning from NYC! Welcome international visitors and locals.' },
    { code: 'NG', title: 'Nigeria Public Room', sender: 'usr_amara', text: 'Hello everyone from Lagos! Share what you are building or listening to today.' },
    { code: 'KR', title: 'South Korea Public Room', sender: 'usr_minjun', text: '서울에서 인사드립니다! 음악, 디자인, 언어 교환 환영합니다.' },
    { code: 'IN', title: 'India Public Room', sender: 'usr_aarav', text: 'Namaste from Bengaluru! Excited to connect with builders and travelers.' },
    { code: 'AU', title: 'Australia Public Room', sender: 'usr_elena', text: 'G’day from Sydney Harbour! Anyone out shooting sunrise photos today?' },
    { code: 'DE', title: 'Germany Public Room', sender: 'usr_lukas', text: 'Hallo aus Berlin! Always happy to connect with designers & engineers.' },
  ];

  featuredRooms.forEach((room, idx) => {
    const convId = `room_country_${room.code}`;
    insertConv.run(
      convId,
      'country',
      room.title,
      `Public real-time community room for ${room.title.replace(' Public Room', '')}.`,
      '',
      room.code,
      0,
      room.sender,
      minutesAgo(1500),
      minutesAgo(10 + idx)
    );
    addMember.run(convId, room.sender, 'admin', 0, minutesAgo(10));
    addMember.run(convId, 'usr_aria', 'member', 0, minutesAgo(30));
    insertMsg.run(uid('msg'), convId, room.sender, room.text, null, 0, minutesAgo(10 + idx));
  });

  // Add initial emoji reaction
  db.prepare(
    `INSERT INTO message_reactions (messageId, userId, emoji, createdAt) VALUES ('msg_2', 'usr_aria', '🔥', ?)`
  ).run(minutesAgo(3));
  db.prepare(
    `INSERT INTO message_reactions (messageId, userId, emoji, createdAt) VALUES ('msg_9', 'usr_mateo', '🌍', ?)`
  ).run(minutesAgo(55));

  seedPostsIfEmpty();
  seedCallLogsIfEmpty();
}

export function seedPostsIfEmpty(): void {
  const hasAria = db.prepare(`SELECT 1 FROM users WHERE id = 'usr_aria'`).get();
  if (!hasAria) return;

  const now = new Date();
  const minutesAgo = (m: number) => new Date(now.getTime() - m * 60_000).toISOString();

  const existing = db.prepare(`SELECT COUNT(*) as c FROM posts`).get() as { c: number };
  if (existing.c === 0) {
    const insertPost = db.prepare(`
      INSERT OR IGNORE INTO posts (id, userId, mediaType, mediaUrl, mediaItems, caption, audience, locationLabel, countryCode, sharesCount, createdAt)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    insertPost.run(
      'post_seed_1',
      'usr_aria',
      'photo',
      '/src/assets/images/cover_global_horizon.jpg',
      JSON.stringify([{ type: 'photo', url: '/src/assets/images/cover_global_horizon.jpg' }]),
      'Golden hour skyline view while mapping out the new global design grid.',
      'public',
      'San Francisco, USA',
      'US',
      2,
      minutesAgo(140)
    );
    insertPost.run(
      'post_seed_2',
      'usr_mateo',
      'photo',
      '/src/assets/images/avatar_mateo_silva.jpg',
      JSON.stringify([{ type: 'photo', url: '/src/assets/images/avatar_mateo_silva.jpg' }]),
      'Studio session wrap-up before tonight’s live acoustic stream from São Paulo.',
      'public',
      'São Paulo, Brazil',
      'BR',
      1,
      minutesAgo(95)
    );
    insertPost.run(
      'post_seed_3',
      'usr_aria',
      'photo',
      '/assets/aistudio/globe_aurix_center_clean_7fe0e047.png',
      JSON.stringify([{ type: 'photo', url: '/assets/aistudio/globe_aurix_center_clean_7fe0e047.png' }]),
      'Connecting friends, creators, and communities across 195 countries on AURIX.',
      'public',
      'Worldwide',
      'US',
      4,
      minutesAgo(48)
    );

    db.prepare(
      `INSERT OR IGNORE INTO post_likes (postId, userId, createdAt) VALUES ('post_seed_1', 'usr_mateo', ?)`
    ).run(minutesAgo(120));
    db.prepare(
      `INSERT OR IGNORE INTO post_likes (postId, userId, createdAt) VALUES ('post_seed_1', 'usr_haruto', ?)`
    ).run(minutesAgo(110));
    db.prepare(
      `INSERT OR IGNORE INTO post_likes (postId, userId, createdAt) VALUES ('post_seed_3', 'usr_camille', ?)`
    ).run(minutesAgo(35));

    db.prepare(
      `INSERT OR IGNORE INTO post_comments (id, postId, userId, content, createdAt) VALUES (?, 'post_seed_1', 'usr_mateo', ?, ?)`
    ).run('pcmt_seed_1', 'Incredible colors on that horizon shot!', minutesAgo(115));
    db.prepare(
      `INSERT OR IGNORE INTO post_comments (id, postId, userId, content, createdAt) VALUES (?, 'post_seed_2', 'usr_aria', ?, ?)`
    ).run('pcmt_seed_2', 'Can’t wait to hear the new track Mateo!', minutesAgo(75));
  }

  // Ensure a multi-photo showcase post exists so the responsive grid is immediately testable
  const hasMulti = db.prepare(`SELECT 1 FROM posts WHERE id = 'post_seed_multi'`).get();
  if (!hasMulti) {
    const multiItems = [
      { type: 'photo', url: '/src/assets/images/cover_global_horizon.jpg' },
      { type: 'photo', url: '/src/assets/images/avatar_aria_chen.jpg' },
      { type: 'photo', url: '/src/assets/images/avatar_mateo_silva.jpg' },
      { type: 'photo', url: '/assets/aistudio/globe_aurix_center_clean_7fe0e047.png' },
    ];
    db.prepare(`
      INSERT OR IGNORE INTO posts (id, userId, mediaType, mediaUrl, mediaItems, caption, audience, locationLabel, countryCode, sharesCount, createdAt)
      VALUES ('post_seed_multi', 'usr_aria', 'photo', ?, ?, ?, 'public', 'Tokyo & São Paulo', 'JP', 3, ?)
    `).run(
      multiItems[0].url,
      JSON.stringify(multiItems),
      'Weekend highlights from our global creative meetup — click any photo to expand!',
      minutesAgo(22)
    );
  }
}

export function seedCallLogsIfEmpty(): void {
  const hasAria = db.prepare(`SELECT 1 FROM users WHERE id = 'usr_aria'`).get();
  if (!hasAria) return;
  const existing = db.prepare(`SELECT COUNT(*) as c FROM call_logs`).get() as { c: number };
  if (existing.c > 0) return;

  const now = new Date();
  const minutesAgo = (m: number) => new Date(now.getTime() - m * 60_000).toISOString();

  const insertCall = db.prepare(`
    INSERT OR IGNORE INTO call_logs (id, conversationId, initiatorId, mode, status, durationSec, startedAt, endedAt)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const convAriaMateo = db.prepare(`SELECT 1 FROM conversations WHERE id = 'conv_dm_aria_mateo'`).get();
  if (convAriaMateo) {
    insertCall.run(
      'call_seed_1',
      'conv_dm_aria_mateo',
      'usr_mateo',
      'video',
      'completed',
      845,
      minutesAgo(195),
      minutesAgo(181)
    );
    insertCall.run(
      'call_seed_2',
      'conv_dm_aria_mateo',
      'usr_aria',
      'voice',
      'completed',
      214,
      minutesAgo(1440),
      minutesAgo(1436)
    );
  }

  const convAriaHaruto = db.prepare(`SELECT 1 FROM conversations WHERE id = 'conv_dm_aria_haruto'`).get();
  if (convAriaHaruto) {
    insertCall.run(
      'call_seed_3',
      'conv_dm_aria_haruto',
      'usr_haruto',
      'voice',
      'missed',
      0,
      minutesAgo(320),
      minutesAgo(320)
    );
  }

  const convGlobalDesign = db
    .prepare(`SELECT 1 FROM conversations WHERE id = 'conv_grp_global_design'`)
    .get();
  if (convGlobalDesign) {
    insertCall.run(
      'call_seed_4',
      'conv_grp_global_design',
      'usr_aria',
      'group_video',
      'completed',
      1620,
      minutesAgo(2880),
      minutesAgo(2853)
    );
  }
}

