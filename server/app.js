import express from 'express';
import crypto from 'node:crypto';
import {
  loadDB,
  saveDB,
  isSupabaseConfigured,
  createDefaultData,
  createDefaultOneHourPricing,
  hashPassword,
  verifyPassword,
  createId,
} from './store.js';
import {
  computePlanMetrics,
  computeOneHourMetrics,
  enrichMember,
  computeShuttleInventory,
  computeFinancialSummary,
  getNearestWednesday,
} from './calculations.js';

const app = express();
app.use(express.json({ limit: '5mb' }));

const TOKEN_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

function getTokenSecret(db) {
  return (
    process.env.TOKEN_SECRET ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    `ccpk_local_${db.auth?.salt || 'secret'}`
  );
}

function signToken(payload, db) {
  const fullPayload = {
    ...payload,
    exp: Date.now() + TOKEN_TTL_MS,
  };
  const body = Buffer.from(JSON.stringify(fullPayload), 'utf-8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getTokenSecret(db))
    .update(body)
    .digest('base64url');
  return `${body}.${sig}`;
}

function verifyToken(token, db) {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', getTokenSecret(db))
    .update(body)
    .digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const decoded = JSON.parse(Buffer.from(body, 'base64url').toString('utf-8'));
    if (!decoded.exp || decoded.exp < Date.now()) return null;
    return decoded;
  } catch {
    return null;
  }
}

function extractToken(req) {
  const authHeader = req.headers.authorization || '';
  return authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
}

function getAuthContext(req, db) {
  const token = extractToken(req);
  const decoded = verifyToken(token, db);
  if (!decoded) return { isAdmin: false, currentMember: null };

  if (decoded.role === 'admin') {
    const currentPwv = String(db.auth?.passwordHash || '').slice(0, 12);
    if (decoded.pwv && decoded.pwv !== currentPwv) {
      return { isAdmin: false, currentMember: null };
    }
    return { isAdmin: true, currentMember: null };
  }

  if (decoded.role === 'member' && decoded.memberId) {
    const member = db.members.find((m) => m.id === decoded.memberId) || null;
    if (member) {
      const currentPwv = String(member.passwordHash || '').slice(0, 12);
      if (decoded.pwv && decoded.pwv !== currentPwv) {
        return { isAdmin: false, currentMember: null };
      }
      return { isAdmin: false, currentMember: member };
    }
  }
  return { isAdmin: false, currentMember: null };
}

function asyncHandler(fn) {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch((err) => {
      console.error('API Error:', err);
      res.status(500).json({ error: err?.message || '伺服器發生錯誤' });
    });
  };
}

async function requireAdminContext(req, res) {
  const db = await loadDB();
  const auth = getAuthContext(req, db);
  if (!auth.isAdmin) {
    res.status(401).json({ error: '需要管理者權限，請先登入管理者帳號' });
    return null;
  }
  return { db, auth };
}

function getOrCreateSession(db, date) {
  let session = db.sessions.find((s) => s.date === date);
  if (!session) {
    const { court } = db.settings;
    const courtCount = Number(court.defaultCourts) || 1;
    const courtHourlyRate = Number(court.hourlyRate) || 400;
    const courtHours = Number(court.hoursPerSession) || 2;
    const [, mm, dd] = date.split('-');

    const activeRegulars = db.members.filter(
      (m) => m.active && (m.planType === 'quarterly' || m.planType === 'monthly')
    );

    session = {
      id: `sess_${date}`,
      date,
      title: `${Number(mm)}/${Number(dd)} 週三例行羽球`,
      courtCount,
      courtHourlyRate,
      courtHours,
      courtFee: courtCount * courtHourlyRate * courtHours,
      courtPaid: false,
      courtNote: db.settings.location || '',
      notes: '',
      registrations: activeRegulars.map((m) => ({
        id: createId('reg'),
        memberId: m.id,
        name: m.name,
        planType: m.planType,
        status: 'attending',
        dropinFee: 0,
        dropinPaid: false,
        leaveId: null,
        note: '',
      })),
      shuttleUsage: [],
    };
    db.sessions.push(session);
    db.sessions.sort((a, b) => a.date.localeCompare(b.date));
  }
  return session;
}

function removeLeaveInternal(db, leaveId) {
  const idx = db.leaves.findIndex((l) => l.id === leaveId);
  if (idx === -1) return null;
  const [removed] = db.leaves.splice(idx, 1);
  const session = db.sessions.find((s) => s.date === removed.sessionDate);
  if (session) {
    const reg = session.registrations.find(
      (r) => r.leaveId === leaveId || (r.memberId && r.memberId === removed.memberId)
    );
    if (reg && reg.status === 'leave') {
      reg.status = 'attending';
      reg.leaveId = null;
      reg.note = '';
    }
  }
  return removed;
}

function createLeaveInternal(db, { memberId, sessionDate, reason = '', forceExtend }) {
  const member = db.members.find((m) => m.id === memberId);
  if (!member) {
    throw new Error('找不到該名團員');
  }
  if (member.planType === 'dropin') {
    throw new Error('零打球友不適用請假展延制度');
  }
  const duplicate = db.leaves.find(
    (l) => l.memberId === memberId && l.sessionDate === sessionDate
  );
  if (duplicate) {
    throw new Error(`該團員在 ${sessionDate} 已經有請假紀錄`);
  }

  const enriched = enrichMember(member, db.leaves, db.settings);
  const withinQuota = enriched.extendedWeeks < enriched.cycleMaxLeaves;
  const extendsCycle = typeof forceExtend === 'boolean' ? forceExtend : withinQuota;

  const leave = {
    id: createId('lv'),
    memberId: member.id,
    memberName: member.name,
    planType: member.planType,
    sessionDate,
    cycleStartDate: member.cycleStartDate,
    reason,
    extendsCycle,
    createdAt: new Date().toISOString(),
  };
  db.leaves.push(leave);
  db.leaves.sort((a, b) => b.sessionDate.localeCompare(a.sessionDate));

  const session = getOrCreateSession(db, sessionDate);
  let reg = session.registrations.find((r) => r.memberId === member.id);
  if (!reg) {
    reg = {
      id: createId('reg'),
      memberId: member.id,
      name: member.name,
      planType: member.planType,
      status: 'leave',
      dropinFee: 0,
      dropinPaid: false,
      leaveId: leave.id,
      note: reason || '請假',
    };
    session.registrations.push(reg);
  } else {
    reg.status = 'leave';
    reg.leaveId = leave.id;
    if (reason) reg.note = reason;
  }

  return leave;
}

function buildStatePayload(db, authCtx) {
  const { isAdmin, currentMember } = authCtx;
  const planMetrics = computePlanMetrics(db.settings);
  const oneHourMetrics = computeOneHourMetrics(db.settings);
  const enrichedMembers = db.members.map((m) => enrichMember(m, db.leaves, db.settings));
  const shuttleInventory = computeShuttleInventory(db);

  const enrichedCurrentMember = currentMember
    ? enrichedMembers.find((m) => m.id === currentMember.id) || null
    : null;

  // Privacy guard: 公費帳本、個人流水帳、他人請假額度與展延資訊僅本人或管理者可見
  const safeMembers = isAdmin
    ? enrichedMembers
    : enrichedMembers.map((m) => {
      if (currentMember && m.id === currentMember.id) {
        return m;
      }
      return {
        ...m,
        cycleStartDate: null,
        cycleSessions: 0,
        cycleMaxLeaves: 0,
        cycleLeavesCount: 0,
        extendedWeeks: 0,
        originalNextPaymentDate: null,
        nextPaymentDate: null,
        remainingLeavesQuota: 0,
        paidCurrentCycle: true,
        lastPaidDate: null,
      };
    });

  const visibleLeaves = isAdmin
    ? db.leaves
    : currentMember
      ? db.leaves.filter((l) => l.memberId === currentMember.id)
      : [];

  const safeSessions = [...db.sessions]
    .sort((a, b) => b.date.localeCompare(a.date))
    .map((s) => {
      if (isAdmin) return s;
      return {
        ...s,
        courtPaid: false,
        registrations: s.registrations
          .filter((r) => r.status !== 'cancelled')
          .map((r) => ({
            ...r,
            dropinPaid: false,
          })),
      };
    });

  const safeShuttleTypes = isAdmin
    ? shuttleInventory
    : shuttleInventory.map((st) => ({
      ...st,
      purchasedCost: 0,
      usedCost: 0,
      stockValue: 0,
    }));

  const allMessages = Array.isArray(db.messages) ? db.messages : [];
  const visibleMessages = (
    isAdmin
      ? allMessages
      : allMessages.filter(
        (msg) =>
          !msg.adminOnly ||
          Boolean(currentMember && msg.memberId && msg.memberId === currentMember.id)
      )
  ).map((msg) => {
    if (msg.isAnonymous && !(currentMember && msg.memberId === currentMember.id)) {
      return { ...msg, memberId: null };
    }
    return msg;
  });

  return {
    isAdmin,
    currentMember: enrichedCurrentMember,
    nearestWednesday: getNearestWednesday(),
    settings: db.settings,
    planMetrics,
    oneHourMetrics,
    members: safeMembers,
    leaves: visibleLeaves,
    shuttleTypes: safeShuttleTypes,
    shuttlePurchases: isAdmin ? db.shuttlePurchases : [],
    feePayments: isAdmin ? db.feePayments : [],
    sessions: safeSessions,
    extraTransactions: isAdmin ? db.extraTransactions : [],
    messages: visibleMessages,
    financials: isAdmin ? computeFinancialSummary(db) : null,
  };
}

// --- HEALTH CHECK ---
app.get('/api/health', (req, res) => {
  res.json({
    ok: true,
    storage: isSupabaseConfigured() ? 'supabase' : 'local-json',
  });
});

// --- AUTH ROUTES (ADMIN & MEMBER - STATELESS HMAC TOKENS) ---
app.post(
  '/api/auth/login',
  asyncHandler(async (req, res) => {
    const { password } = req.body || {};
    const db = await loadDB();
    if (!password || !verifyPassword(String(password), db.auth.passwordHash, db.auth.salt)) {
      return res.status(401).json({ error: '管理者密碼錯誤' });
    }
    const token = signToken(
      { role: 'admin', pwv: String(db.auth.passwordHash).slice(0, 12) },
      db
    );
    res.json({ token, isAdmin: true, role: 'admin' });
  })
);

app.post(
  '/api/auth/member/register',
  asyncHandler(async (req, res) => {
    const { username, name, password, planType = 'dropin' } = req.body || {};
    const trimmedUsername = String(username || '').trim();
    const trimmedName = String(name || '').trim();

    if (!trimmedUsername) {
      return res.status(400).json({ error: '請輸入帳號' });
    }
    if (!/^[A-Za-z0-9]{1,10}$/.test(trimmedUsername)) {
      return res.status(400).json({ error: '帳號僅限英文或數字（大小寫皆可），最多 10 碼' });
    }
    if (!trimmedName) {
      return res.status(400).json({ error: '請輸入姓名' });
    }
    const finalPassword = String(password || '').trim();
    if (!/^\d{4}$/.test(finalPassword)) {
      return res.status(400).json({ error: '請輸入 4 碼數字作為個人密碼' });
    }
    const validPlans = ['quarterly', 'monthly', 'dropin'];
    const finalPlan = validPlans.includes(planType) ? planType : 'dropin';

    const db = await loadDB();
    const duplicateAccount = db.members.find(
      (m) => m.username && m.username.toLowerCase() === trimmedUsername.toLowerCase()
    );
    if (duplicateAccount) {
      return res.status(400).json({ error: '已有相同帳號請另外輸入' });
    }

    const metrics = computePlanMetrics(db.settings);
    const startDate = finalPlan === 'dropin' ? null : getNearestWednesday();
    const cycleSessions =
      finalPlan === 'quarterly'
        ? metrics.quarterly.totalSessions
        : finalPlan === 'monthly'
          ? metrics.monthly.totalSessions
          : 0;
    const cycleMaxLeaves =
      finalPlan === 'quarterly'
        ? db.settings.plans.quarterly.maxLeaves
        : finalPlan === 'monthly'
          ? db.settings.plans.monthly.maxLeaves
          : 0;

    const { hash, salt } = hashPassword(finalPassword);
    const member = {
      id: createId('mem'),
      username: trimmedUsername,
      name: trimmedName,
      planType: finalPlan,
      phoneOrNote: '自行註冊團員',
      active: true,
      cycleStartDate: startDate,
      cycleSessions,
      cycleMaxLeaves,
      paidCurrentCycle: finalPlan === 'dropin',
      lastPaidDate: null,
      passwordHash: hash,
      salt,
      createdAt: new Date().toISOString(),
    };
    db.members.push(member);
    await saveDB(db);

    const token = signToken(
      { role: 'member', memberId: member.id, pwv: String(hash).slice(0, 12) },
      db
    );
    res.json({
      token,
      role: 'member',
      memberId: member.id,
      memberName: member.name,
      username: member.username,
    });
  })
);

app.post(
  '/api/auth/member/login',
  asyncHandler(async (req, res) => {
    const { username, name, password } = req.body || {};
    const identifier = String(username || name || '').trim();
    if (!identifier || !password) {
      return res.status(400).json({ error: '請輸入帳號與密碼' });
    }

    const db = await loadDB();
    const member =
      db.members.find(
        (m) => m.username && m.username.toLowerCase() === identifier.toLowerCase()
      ) || db.members.find((m) => m.name === identifier);

    if (!member || !verifyPassword(String(password), member.passwordHash, member.salt)) {
      return res.status(401).json({ error: '帳號或密碼錯誤' });
    }

    const token = signToken(
      { role: 'member', memberId: member.id, pwv: String(member.passwordHash).slice(0, 12) },
      db
    );
    res.json({
      token,
      role: 'member',
      memberId: member.id,
      memberName: member.name,
      username: member.username || '',
    });
  })
);

app.post(
  '/api/auth/member/change-password',
  asyncHandler(async (req, res) => {
    const db = await loadDB();
    const auth = getAuthContext(req, db);
    if (!auth.currentMember) {
      return res.status(401).json({ error: '請先登入團員帳號' });
    }
    const { currentPassword, newPassword } = req.body || {};
    if (
      !currentPassword ||
      !verifyPassword(
        String(currentPassword),
        auth.currentMember.passwordHash,
        auth.currentMember.salt
      )
    ) {
      return res.status(400).json({ error: '目前密碼不正確' });
    }
    if (!newPassword || !/^\d{4}$/.test(String(newPassword).trim())) {
      return res.status(400).json({ error: '新密碼需為 4 碼數字' });
    }
    const { hash, salt } = hashPassword(String(newPassword).trim());
    auth.currentMember.passwordHash = hash;
    auth.currentMember.salt = salt;
    await saveDB(db);

    // Return refreshed token so member stays signed in cleanly
    const token = signToken(
      { role: 'member', memberId: auth.currentMember.id, pwv: String(hash).slice(0, 12) },
      db
    );
    res.json({ ok: true, token });
  })
);

app.post('/api/auth/logout', (req, res) => {
  res.json({ ok: true });
});

app.post(
  '/api/auth/change-password',
  asyncHandler(async (req, res) => {
    const ctx = await requireAdminContext(req, res);
    if (!ctx) return;
    const { db } = ctx;
    const { currentPassword, newPassword } = req.body || {};
    if (
      !currentPassword ||
      !verifyPassword(String(currentPassword), db.auth.passwordHash, db.auth.salt)
    ) {
      return res.status(400).json({ error: '目前密碼不正確' });
    }
    if (!newPassword || String(newPassword).length < 4) {
      return res.status(400).json({ error: '新密碼長度至少需 4 個字元' });
    }
    const { hash, salt } = hashPassword(String(newPassword));
    db.auth = { passwordHash: hash, salt };
    await saveDB(db);
    const token = signToken({ role: 'admin', pwv: String(hash).slice(0, 12) }, db);
    res.json({ ok: true, token });
  })
);

// --- BOOTSTRAP STATE ---
app.get(
  '/api/state',
  asyncHandler(async (req, res) => {
    const db = await loadDB();
    const auth = getAuthContext(req, db);
    res.json(buildStatePayload(db, auth));
  })
);

// --- ADMIN ONLY LOCATION & PLAY TIME UPDATES ---
app.put(
  '/api/location',
  asyncHandler(async (req, res) => {
    const ctx = await requireAdminContext(req, res);
    if (!ctx) return;
    const { db, auth } = ctx;
    const location = String(req.body?.location || '').trim();
    if (!location) {
      return res.status(400).json({ error: '請輸入打球地點' });
    }
    db.settings.location = location;
    await saveDB(db);
    res.json(buildStatePayload(db, auth));
  })
);

app.put(
  '/api/play-time',
  asyncHandler(async (req, res) => {
    const ctx = await requireAdminContext(req, res);
    if (!ctx) return;
    const { db, auth } = ctx;
    const playTime = String(req.body?.playTime || '').trim();
    if (!playTime) {
      return res.status(400).json({ error: '請輸入打球時間' });
    }
    db.settings.playTime = playTime;
    await saveDB(db);
    res.json(buildStatePayload(db, auth));
  })
);

app.put(
  '/api/sessions/:date/location',
  asyncHandler(async (req, res) => {
    const ctx = await requireAdminContext(req, res);
    if (!ctx) return;
    const { db, auth } = ctx;
    const location = String(req.body?.location || '').trim();
    if (!location) {
      return res.status(400).json({ error: '請輸入場地地點' });
    }
    const session = getOrCreateSession(db, req.params.date);
    session.courtNote = location;
    await saveDB(db);
    res.json(buildStatePayload(db, auth));
  })
);

// --- MESSAGE BOARD ---
app.put(
  '/api/messages/settings',
  asyncHandler(async (req, res) => {
    const ctx = await requireAdminContext(req, res);
    if (!ctx) return;
    const { db } = ctx;
    db.settings.messageBoardEnabled = Boolean(req.body?.enabled);
    await saveDB(db);
    res.json(buildStatePayload(db, { isAdmin: true, currentMember: null }));
  })
);

app.post(
  '/api/messages',
  asyncHandler(async (req, res) => {
    const db = await loadDB();
    const auth = getAuthContext(req, db);
    if (db.settings.messageBoardEnabled === false && !auth.isAdmin) {
      return res.status(403).json({ error: '留言板目前已關閉，暫時無法留言' });
    }
    const { content, isAnonymous = false, authorName = '', adminOnly = false } = req.body || {};
    const isPrivateToAdmin = Boolean(adminOnly);
    if (isPrivateToAdmin && !auth.isAdmin && !auth.currentMember) {
      return res
        .status(401)
        .json({ error: '「只讓管理員看得到」的留言需先登入團員帳號，這樣您才能回來查看管理員回覆' });
    }
    const trimmedContent = String(content || '').trim();
    if (!trimmedContent) {
      return res.status(400).json({ error: '請輸入留言內容' });
    }
    if (trimmedContent.length > 1000) {
      return res.status(400).json({ error: '留言內容請勿超過 1000 字' });
    }

    const anon = Boolean(isAnonymous);
    let resolvedAuthor = '匿名球友';
    if (!anon) {
      if (auth.isAdmin && !String(authorName || '').trim()) {
        resolvedAuthor = '管理者';
      } else if (auth.currentMember && !String(authorName || '').trim()) {
        resolvedAuthor = auth.currentMember.name;
      } else {
        resolvedAuthor = String(authorName || '').trim();
      }
      if (!resolvedAuthor) {
        return res.status(400).json({ error: '實名留言請填寫姓名，或改選匿名留言' });
      }
    }

    if (!Array.isArray(db.messages)) db.messages = [];
    db.messages.unshift({
      id: createId('msg'),
      authorName: resolvedAuthor,
      isAnonymous: anon,
      adminOnly: isPrivateToAdmin,
      content: trimmedContent,
      // Always store memberId when logged in so the author can still view their own admin-only message & replies (even if anonymous)
      memberId: auth.currentMember ? auth.currentMember.id : null,
      adminReply: '',
      repliedAt: null,
      createdAt: new Date().toISOString(),
    });

    await saveDB(db);
    res.json(buildStatePayload(db, auth));
  })
);

app.put(
  '/api/messages/:id/reply',
  asyncHandler(async (req, res) => {
    const ctx = await requireAdminContext(req, res);
    if (!ctx) return;
    const { db } = ctx;
    if (!Array.isArray(db.messages)) db.messages = [];
    const msg = db.messages.find((m) => m.id === req.params.id);
    if (!msg) return res.status(404).json({ error: '找不到該則留言' });

    const reply = String(req.body?.adminReply || '').trim();
    msg.adminReply = reply;
    msg.repliedAt = reply ? new Date().toISOString() : null;
    await saveDB(db);
    res.json(buildStatePayload(db, { isAdmin: true, currentMember: null }));
  })
);

app.delete(
  '/api/messages',
  asyncHandler(async (req, res) => {
    const ctx = await requireAdminContext(req, res);
    if (!ctx) return;
    const { db } = ctx;
    db.messages = [];
    await saveDB(db);
    res.json(buildStatePayload(db, { isAdmin: true, currentMember: null }));
  })
);

app.delete(
  '/api/messages/:id',
  asyncHandler(async (req, res) => {
    const db = await loadDB();
    const auth = getAuthContext(req, db);
    if (!Array.isArray(db.messages)) db.messages = [];
    const msg = db.messages.find((m) => m.id === req.params.id);
    if (!msg) return res.status(404).json({ error: '找不到該則留言' });

    const isOwner = Boolean(auth.currentMember && msg.memberId && msg.memberId === auth.currentMember.id);
    if (!auth.isAdmin && !isOwner) {
      return res.status(403).json({ error: '只有管理者或留言本人可以刪除此則留言' });
    }

    db.messages = db.messages.filter((m) => m.id !== req.params.id);
    await saveDB(db);
    res.json(buildStatePayload(db, auth));
  })
);

// --- SETTINGS (ADMIN ONLY) ---
app.put(
  '/api/settings',
  asyncHandler(async (req, res) => {
    const ctx = await requireAdminContext(req, res);
    if (!ctx) return;
    const { db } = ctx;
    const incoming = req.body || {};
    const prevOneHour = db.settings.oneHourPricing || createDefaultOneHourPricing();
    const incOneHour = incoming.oneHourPricing || {};

    db.settings = {
      ...db.settings,
      clubName: incoming.clubName ?? db.settings.clubName,
      location: incoming.location ?? db.settings.location,
      playTime: incoming.playTime ?? db.settings.playTime,
      messageBoardEnabled:
        incoming.messageBoardEnabled !== undefined
          ? Boolean(incoming.messageBoardEnabled)
          : db.settings.messageBoardEnabled ?? true,
      court: {
        hourlyRate: Math.max(0, Number(incoming.court?.hourlyRate ?? db.settings.court.hourlyRate)),
        hoursPerSession: Math.max(
          0.5,
          Number(incoming.court?.hoursPerSession ?? db.settings.court.hoursPerSession)
        ),
        defaultCourts: Math.max(
          1,
          Math.min(2, Number(incoming.court?.defaultCourts ?? db.settings.court.defaultCourts))
        ),
        playersPerCourt: Math.max(
          1,
          Number(incoming.court?.playersPerCourt ?? db.settings.court.playersPerCourt)
        ),
      },
      plans: {
        quarterly: {
          label: incoming.plans?.quarterly?.label || '季打',
          months: Math.max(
            1,
            Number(incoming.plans?.quarterly?.months ?? db.settings.plans.quarterly.months)
          ),
          sessionsPerMonth: Math.max(
            1,
            Number(
              incoming.plans?.quarterly?.sessionsPerMonth ??
              db.settings.plans.quarterly.sessionsPerMonth
            )
          ),
          price: Math.max(
            0,
            Number(incoming.plans?.quarterly?.price ?? db.settings.plans.quarterly.price)
          ),
          maxLeaves: Math.max(
            0,
            Number(incoming.plans?.quarterly?.maxLeaves ?? db.settings.plans.quarterly.maxLeaves)
          ),
        },
        monthly: {
          label: incoming.plans?.monthly?.label || '月打',
          months: Math.max(
            1,
            Number(incoming.plans?.monthly?.months ?? db.settings.plans.monthly.months)
          ),
          sessionsPerMonth: Math.max(
            1,
            Number(
              incoming.plans?.monthly?.sessionsPerMonth ??
              db.settings.plans.monthly.sessionsPerMonth
            )
          ),
          price: Math.max(
            0,
            Number(incoming.plans?.monthly?.price ?? db.settings.plans.monthly.price)
          ),
          maxLeaves: Math.max(
            0,
            Number(incoming.plans?.monthly?.maxLeaves ?? db.settings.plans.monthly.maxLeaves)
          ),
        },
        dropin: {
          label: incoming.plans?.dropin?.label || '零打',
          price: Math.max(
            0,
            Number(incoming.plans?.dropin?.price ?? db.settings.plans.dropin.price)
          ),
        },
      },
      oneHourPricing: {
        enabled: Boolean(incOneHour.enabled ?? prevOneHour.enabled),
        court: {
          hourlyRate: Math.max(
            0,
            Number(incOneHour.court?.hourlyRate ?? prevOneHour.court.hourlyRate)
          ),
          hoursPerSession: Math.max(
            0.5,
            Number(incOneHour.court?.hoursPerSession ?? prevOneHour.court.hoursPerSession)
          ),
          defaultCourts: Math.max(
            1,
            Math.min(2, Number(incOneHour.court?.defaultCourts ?? prevOneHour.court.defaultCourts))
          ),
          playersPerCourt: Math.max(
            1,
            Number(incOneHour.court?.playersPerCourt ?? prevOneHour.court.playersPerCourt)
          ),
        },
        plans: {
          quarterly: {
            label: incOneHour.plans?.quarterly?.label || '季打 (1小時)',
            months: Math.max(
              1,
              Number(incOneHour.plans?.quarterly?.months ?? prevOneHour.plans.quarterly.months)
            ),
            sessionsPerMonth: Math.max(
              1,
              Number(
                incOneHour.plans?.quarterly?.sessionsPerMonth ??
                prevOneHour.plans.quarterly.sessionsPerMonth
              )
            ),
            price: Math.max(
              0,
              Number(incOneHour.plans?.quarterly?.price ?? prevOneHour.plans.quarterly.price)
            ),
            maxLeaves: Math.max(
              0,
              Number(
                incOneHour.plans?.quarterly?.maxLeaves ?? prevOneHour.plans.quarterly.maxLeaves
              )
            ),
          },
          monthly: {
            label: incOneHour.plans?.monthly?.label || '月打 (1小時)',
            months: Math.max(
              1,
              Number(incOneHour.plans?.monthly?.months ?? prevOneHour.plans.monthly.months)
            ),
            sessionsPerMonth: Math.max(
              1,
              Number(
                incOneHour.plans?.monthly?.sessionsPerMonth ??
                prevOneHour.plans.monthly.sessionsPerMonth
              )
            ),
            price: Math.max(
              0,
              Number(incOneHour.plans?.monthly?.price ?? prevOneHour.plans.monthly.price)
            ),
            maxLeaves: Math.max(
              0,
              Number(incOneHour.plans?.monthly?.maxLeaves ?? prevOneHour.plans.monthly.maxLeaves)
            ),
          },
          dropin: {
            label: incOneHour.plans?.dropin?.label || '零打 (1小時)',
            price: Math.max(
              0,
              Number(incOneHour.plans?.dropin?.price ?? prevOneHour.plans.dropin.price)
            ),
          },
        },
      },
    };

    if (incoming.applyMaxLeavesToExisting) {
      for (const m of db.members) {
        if (m.planType === 'quarterly') {
          m.cycleMaxLeaves = db.settings.plans.quarterly.maxLeaves;
          m.cycleSessions =
            db.settings.plans.quarterly.months * db.settings.plans.quarterly.sessionsPerMonth;
        } else if (m.planType === 'monthly') {
          m.cycleMaxLeaves = db.settings.plans.monthly.maxLeaves;
          m.cycleSessions =
            db.settings.plans.monthly.months * db.settings.plans.monthly.sessionsPerMonth;
        }
      }
    }

    await saveDB(db);
    res.json(buildStatePayload(db, { isAdmin: true, currentMember: null }));
  })
);

// --- MEMBERS & FEES ---
app.post(
  '/api/members',
  asyncHandler(async (req, res) => {
    const ctx = await requireAdminContext(req, res);
    if (!ctx) return;
    const { db } = ctx;
    const {
      username = '',
      name,
      planType = 'quarterly',
      phoneOrNote = '',
      cycleStartDate,
      paidCurrentCycle = false,
      recordPaymentNow = false,
      paymentNote = '',
      password,
    } = req.body || {};
    const trimmedUsername = String(username || '').trim();
    if (trimmedUsername) {
      if (!/^[A-Za-z0-9]{1,10}$/.test(trimmedUsername)) {
        return res.status(400).json({ error: '帳號僅限英文或數字（大小寫皆可），最多 10 碼' });
      }
      const duplicate = db.members.find(
        (m) => m.username && m.username.toLowerCase() === trimmedUsername.toLowerCase()
      );
      if (duplicate) {
        return res.status(400).json({ error: '已有相同帳號請另外輸入' });
      }
    }
    if (!name || !String(name).trim()) {
      return res.status(400).json({ error: '請輸入團員姓名' });
    }
    const pin = String(password || '').trim();
    if (!/^\d{4}$/.test(pin)) {
      return res.status(400).json({ error: '請為團員設定 4 碼數字密碼' });
    }
    const metrics = computePlanMetrics(db.settings);
    const startDate = planType === 'dropin' ? null : cycleStartDate || getNearestWednesday();
    const cycleSessions =
      planType === 'quarterly'
        ? metrics.quarterly.totalSessions
        : planType === 'monthly'
          ? metrics.monthly.totalSessions
          : 0;
    const cycleMaxLeaves =
      planType === 'quarterly'
        ? db.settings.plans.quarterly.maxLeaves
        : planType === 'monthly'
          ? db.settings.plans.monthly.maxLeaves
          : 0;

    const { hash, salt } = hashPassword(pin);
    const member = {
      id: createId('mem'),
      username: trimmedUsername,
      name: String(name).trim(),
      planType,
      phoneOrNote: String(phoneOrNote || '').trim(),
      active: true,
      cycleStartDate: startDate,
      cycleSessions,
      cycleMaxLeaves,
      paidCurrentCycle: Boolean(paidCurrentCycle || recordPaymentNow),
      lastPaidDate: recordPaymentNow ? new Date().toISOString().slice(0, 10) : null,
      passwordHash: hash,
      salt,
      createdAt: new Date().toISOString(),
    };
    db.members.push(member);

    if (recordPaymentNow && planType !== 'dropin') {
      const amount =
        planType === 'quarterly'
          ? db.settings.plans.quarterly.price
          : db.settings.plans.monthly.price;
      db.feePayments.unshift({
        id: createId('fp'),
        memberId: member.id,
        memberName: member.name,
        planType,
        amount,
        date: new Date().toISOString().slice(0, 10),
        cycleStartDate: startDate,
        sessionsCount: cycleSessions,
        note: paymentNote || `新加入${planType === 'quarterly' ? '季打' : '月打'}預收`,
      });
    }

    await saveDB(db);
    res.json(buildStatePayload(db, { isAdmin: true, currentMember: null }));
  })
);

app.put(
  '/api/members/:id',
  asyncHandler(async (req, res) => {
    const ctx = await requireAdminContext(req, res);
    if (!ctx) return;
    const { db } = ctx;
    const member = db.members.find((m) => m.id === req.params.id);
    if (!member) return res.status(404).json({ error: '找不到該名團員' });

    const {
      username,
      name,
      planType,
      phoneOrNote,
      active,
      cycleStartDate,
      cycleSessions,
      cycleMaxLeaves,
      paidCurrentCycle,
      newPassword,
    } = req.body || {};
    if (username !== undefined) {
      const trimmedUsername = String(username || '').trim();
      if (trimmedUsername) {
        if (!/^[A-Za-z0-9]{1,10}$/.test(trimmedUsername)) {
          return res.status(400).json({ error: '帳號僅限英文或數字（大小寫皆可），最多 10 碼' });
        }
        const duplicate = db.members.find(
          (m) =>
            m.id !== member.id &&
            m.username &&
            m.username.toLowerCase() === trimmedUsername.toLowerCase()
        );
        if (duplicate) {
          return res.status(400).json({ error: '已有相同帳號請另外輸入' });
        }
      }
      member.username = trimmedUsername;
    }
    if (name !== undefined && String(name).trim()) member.name = String(name).trim();
    if (phoneOrNote !== undefined) member.phoneOrNote = String(phoneOrNote);
    if (active !== undefined) member.active = Boolean(active);
    if (paidCurrentCycle !== undefined) member.paidCurrentCycle = Boolean(paidCurrentCycle);
    if (newPassword !== undefined && String(newPassword).trim() !== '') {
      const pin = String(newPassword).trim();
      if (!/^\d{4}$/.test(pin)) {
        return res.status(400).json({ error: '團員新密碼需為 4 碼數字' });
      }
      const { hash, salt } = hashPassword(pin);
      member.passwordHash = hash;
      member.salt = salt;
    }

    if (planType !== undefined && planType !== member.planType) {
      const metrics = computePlanMetrics(db.settings);
      member.planType = planType;
      if (planType === 'quarterly') {
        member.cycleSessions = metrics.quarterly.totalSessions;
        member.cycleMaxLeaves = db.settings.plans.quarterly.maxLeaves;
        if (!member.cycleStartDate) member.cycleStartDate = getNearestWednesday();
      } else if (planType === 'monthly') {
        member.cycleSessions = metrics.monthly.totalSessions;
        member.cycleMaxLeaves = db.settings.plans.monthly.maxLeaves;
        if (!member.cycleStartDate) member.cycleStartDate = getNearestWednesday();
      } else {
        member.cycleSessions = 0;
        member.cycleMaxLeaves = 0;
        member.cycleStartDate = null;
      }
    }
    if (cycleStartDate !== undefined) member.cycleStartDate = cycleStartDate || null;
    if (cycleSessions !== undefined) member.cycleSessions = Number(cycleSessions);
    if (cycleMaxLeaves !== undefined) member.cycleMaxLeaves = Number(cycleMaxLeaves);

    await saveDB(db);
    res.json(buildStatePayload(db, { isAdmin: true, currentMember: null }));
  })
);

app.delete(
  '/api/members/:id',
  asyncHandler(async (req, res) => {
    const ctx = await requireAdminContext(req, res);
    if (!ctx) return;
    const { db } = ctx;
    db.members = db.members.filter((m) => m.id !== req.params.id);
    await saveDB(db);
    res.json(buildStatePayload(db, { isAdmin: true, currentMember: null }));
  })
);

app.post(
  '/api/members/:id/pay',
  asyncHandler(async (req, res) => {
    const ctx = await requireAdminContext(req, res);
    if (!ctx) return;
    const { db } = ctx;
    const member = db.members.find((m) => m.id === req.params.id);
    if (!member) return res.status(404).json({ error: '找不到該名團員' });

    const metrics = computePlanMetrics(db.settings);
    const enriched = enrichMember(member, db.leaves, db.settings);
    const {
      amount,
      date = new Date().toISOString().slice(0, 10),
      isRenewal = false,
      newCycleStartDate,
      note = '',
    } = req.body || {};

    const defaultAmount =
      member.planType === 'quarterly'
        ? db.settings.plans.quarterly.price
        : member.planType === 'monthly'
          ? db.settings.plans.monthly.price
          : db.settings.plans.dropin.price;

    const finalAmount = amount !== undefined ? Number(amount) : defaultAmount;

    let cycleStart = member.cycleStartDate;
    let sessionsCount = member.cycleSessions;

    if (member.planType !== 'dropin' && isRenewal) {
      cycleStart = newCycleStartDate || enriched.nextPaymentDate || getNearestWednesday();
      sessionsCount =
        member.planType === 'quarterly'
          ? metrics.quarterly.totalSessions
          : metrics.monthly.totalSessions;
      member.cycleStartDate = cycleStart;
      member.cycleSessions = sessionsCount;
      member.cycleMaxLeaves =
        member.planType === 'quarterly'
          ? db.settings.plans.quarterly.maxLeaves
          : db.settings.plans.monthly.maxLeaves;
    }

    member.paidCurrentCycle = true;
    member.lastPaidDate = date;

    db.feePayments.unshift({
      id: createId('fp'),
      memberId: member.id,
      memberName: member.name,
      planType: member.planType,
      amount: finalAmount,
      date,
      cycleStartDate: cycleStart,
      sessionsCount,
      note: note || (isRenewal ? '續期繳費（已銜接請假展延）' : '本期團費收款'),
    });

    await saveDB(db);
    res.json(buildStatePayload(db, { isAdmin: true, currentMember: null }));
  })
);

app.delete(
  '/api/fee-payments/:id',
  asyncHandler(async (req, res) => {
    const ctx = await requireAdminContext(req, res);
    if (!ctx) return;
    const { db } = ctx;
    db.feePayments = db.feePayments.filter((p) => p.id !== req.params.id);
    await saveDB(db);
    res.json(buildStatePayload(db, { isAdmin: true, currentMember: null }));
  })
);

// --- WEDNESDAY SESSIONS ---
app.post(
  '/api/sessions/ensure',
  asyncHandler(async (req, res) => {
    const db = await loadDB();
    const auth = getAuthContext(req, db);
    const { date } = req.body || {};
    if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      return res.status(400).json({ error: '日期格式錯誤（需 YYYY-MM-DD）' });
    }
    getOrCreateSession(db, date);
    await saveDB(db);
    res.json(buildStatePayload(db, auth));
  })
);

app.post(
  '/api/sessions/:date/register',
  asyncHandler(async (req, res) => {
    const db = await loadDB();
    const auth = getAuthContext(req, db);
    const { date } = req.params;
    const {
      name,
      memberId = null,
      planType = 'dropin',
      timeSlot = 'full',
      note = '',
      dropinPaid = false,
    } = req.body || {};
    const session = getOrCreateSession(db, date);

    const oneHourEnabled = Boolean(db.settings.oneHourPricing?.enabled);
    const validSlots = ['full', 'first_hour', 'second_hour'];
    const resolvedSlot =
      oneHourEnabled && validSlots.includes(timeSlot) ? timeSlot : 'full';

    const computeDropinFeeForSlot = (slot) => {
      if (oneHourEnabled && (slot === 'first_hour' || slot === 'second_hour')) {
        return Number(db.settings.oneHourPricing?.plans?.dropin?.price ?? 100);
      }
      return Number(db.settings.plans.dropin.price ?? 200);
    };

    let resolvedMember = memberId ? db.members.find((m) => m.id === memberId) : null;
    if (!resolvedMember && name) {
      resolvedMember = db.members.find((m) => m.name === String(name).trim());
    }

    const finalName = resolvedMember ? resolvedMember.name : String(name || '').trim();
    if (!finalName) {
      return res.status(400).json({ error: '請輸入報名者姓名' });
    }

    const existing = session.registrations.find(
      (r) => (resolvedMember && r.memberId === resolvedMember.id) || r.name === finalName
    );
    if (existing) {
      existing.status = 'attending';
      existing.timeSlot = resolvedSlot;
      if (existing.planType === 'dropin') {
        existing.dropinFee = computeDropinFeeForSlot(resolvedSlot);
      }
      if (existing.leaveId) {
        removeLeaveInternal(db, existing.leaveId);
        existing.leaveId = null;
      }
      if (note) existing.note = note;
      await saveDB(db);
      return res.json(buildStatePayload(db, auth));
    }

    const finalPlan = resolvedMember ? resolvedMember.planType : planType;
    const dropinFee = finalPlan === 'dropin' ? computeDropinFeeForSlot(resolvedSlot) : 0;

    session.registrations.push({
      id: createId('reg'),
      memberId: resolvedMember ? resolvedMember.id : null,
      name: finalName,
      planType: finalPlan,
      status: 'attending',
      timeSlot: resolvedSlot,
      dropinFee,
      dropinPaid: auth.isAdmin ? Boolean(dropinPaid) : false,
      leaveId: null,
      note: String(note || '').trim(),
    });

    await saveDB(db);
    res.json(buildStatePayload(db, auth));
  })
);

app.put(
  '/api/sessions/:date/registrations/:regId',
  asyncHandler(async (req, res) => {
    const db = await loadDB();
    const auth = getAuthContext(req, db);
    const session = db.sessions.find((s) => s.date === req.params.date);
    if (!session) return res.status(404).json({ error: '找不到該場次' });
    const reg = session.registrations.find((r) => r.id === req.params.regId);
    if (!reg) return res.status(404).json({ error: '找不到該筆報名資料' });

    const isSelf = Boolean(
      auth.currentMember && reg.memberId && auth.currentMember.id === reg.memberId
    );
    if (!auth.isAdmin && !isSelf) {
      return res
        .status(403)
        .json({ error: '請先登入本人團員帳號或管理者帳號才能更改出席／請假狀態' });
    }

    const { status, timeSlot, dropinPaid, dropinFee, note, leaveReason } = req.body || {};

    if (timeSlot !== undefined) {
      const oneHourEnabled = Boolean(db.settings.oneHourPricing?.enabled);
      const validSlots = ['full', 'first_hour', 'second_hour'];
      const resolvedSlot =
        oneHourEnabled && validSlots.includes(timeSlot) ? timeSlot : 'full';
      reg.timeSlot = resolvedSlot;
      if (reg.planType === 'dropin' && dropinFee === undefined) {
        reg.dropinFee =
          oneHourEnabled && (resolvedSlot === 'first_hour' || resolvedSlot === 'second_hour')
            ? Number(db.settings.oneHourPricing?.plans?.dropin?.price ?? 100)
            : Number(db.settings.plans.dropin.price ?? 200);
      }
    }

    if (status !== undefined && status !== reg.status) {
      if (status === 'leave') {
        if (reg.memberId && reg.planType !== 'dropin') {
          try {
            const leave = createLeaveInternal(db, {
              memberId: reg.memberId,
              sessionDate: session.date,
              reason: leaveReason || note || '週三活動請假',
            });
            reg.leaveId = leave.id;
            reg.status = 'leave';
          } catch (err) {
            return res.status(400).json({ error: err.message });
          }
        } else {
          reg.status = 'leave';
        }
      } else {
        if (reg.leaveId) {
          removeLeaveInternal(db, reg.leaveId);
          reg.leaveId = null;
        }
        reg.status = status;
      }
    }

    if (note !== undefined) reg.note = String(note);
    if (auth.isAdmin) {
      if (dropinPaid !== undefined) reg.dropinPaid = Boolean(dropinPaid);
      if (dropinFee !== undefined) reg.dropinFee = Math.max(0, Number(dropinFee));
    }

    await saveDB(db);
    res.json(buildStatePayload(db, auth));
  })
);

app.delete(
  '/api/sessions/:date/registrations/:regId',
  asyncHandler(async (req, res) => {
    const ctx = await requireAdminContext(req, res);
    if (!ctx) return;
    const { db } = ctx;
    const session = db.sessions.find((s) => s.date === req.params.date);
    if (!session) return res.status(404).json({ error: '找不到該場次' });
    const reg = session.registrations.find((r) => r.id === req.params.regId);
    if (reg?.leaveId) {
      removeLeaveInternal(db, reg.leaveId);
    }
    session.registrations = session.registrations.filter((r) => r.id !== req.params.regId);
    await saveDB(db);
    res.json(buildStatePayload(db, { isAdmin: true, currentMember: null }));
  })
);

app.put(
  '/api/sessions/:date',
  asyncHandler(async (req, res) => {
    const ctx = await requireAdminContext(req, res);
    if (!ctx) return;
    const { db } = ctx;
    const session = getOrCreateSession(db, req.params.date);
    const {
      title,
      courtCount,
      courtHourlyRate,
      courtHours,
      courtFee,
      courtPaid,
      courtNote,
      notes,
    } = req.body || {};

    if (title !== undefined) session.title = String(title);
    if (courtCount !== undefined) session.courtCount = Math.max(1, Number(courtCount));
    if (courtHourlyRate !== undefined) session.courtHourlyRate = Math.max(0, Number(courtHourlyRate));
    if (courtHours !== undefined) session.courtHours = Math.max(0.5, Number(courtHours));
    if (courtFee !== undefined) {
      session.courtFee = Math.max(0, Number(courtFee));
    } else if (
      courtCount !== undefined ||
      courtHourlyRate !== undefined ||
      courtHours !== undefined
    ) {
      session.courtFee = session.courtCount * session.courtHourlyRate * session.courtHours;
    }
    if (courtPaid !== undefined) session.courtPaid = Boolean(courtPaid);
    if (courtNote !== undefined) session.courtNote = String(courtNote);
    if (notes !== undefined) session.notes = String(notes);

    await saveDB(db);
    res.json(buildStatePayload(db, { isAdmin: true, currentMember: null }));
  })
);

app.post(
  '/api/sessions/:date/sync-members',
  asyncHandler(async (req, res) => {
    const ctx = await requireAdminContext(req, res);
    if (!ctx) return;
    const { db } = ctx;
    const session = getOrCreateSession(db, req.params.date);
    const regulars = db.members.filter(
      (m) => m.active && (m.planType === 'quarterly' || m.planType === 'monthly')
    );
    for (const m of regulars) {
      const exists = session.registrations.some((r) => r.memberId === m.id);
      if (!exists) {
        session.registrations.push({
          id: createId('reg'),
          memberId: m.id,
          name: m.name,
          planType: m.planType,
          status: 'attending',
          dropinFee: 0,
          dropinPaid: false,
          leaveId: null,
          note: '',
        });
      }
    }
    await saveDB(db);
    res.json(buildStatePayload(db, { isAdmin: true, currentMember: null }));
  })
);

app.post(
  '/api/sessions/:date/shuttle-usage',
  asyncHandler(async (req, res) => {
    const ctx = await requireAdminContext(req, res);
    if (!ctx) return;
    const { db } = ctx;
    const session = getOrCreateSession(db, req.params.date);
    const { shuttleTypeId, quantity, note = '' } = req.body || {};
    const shuttleType = db.shuttleTypes.find((s) => s.id === shuttleTypeId);
    if (!shuttleType) return res.status(400).json({ error: '請選擇羽球種類' });
    const qty = Number(quantity);
    if (!qty || qty <= 0) return res.status(400).json({ error: '請輸入有效的使用顆數' });

    const unitPriceSnapshot = Number(
      (shuttleType.tubePrice / (shuttleType.perTube || 12)).toFixed(1)
    );
    session.shuttleUsage.push({
      id: createId('u'),
      shuttleTypeId,
      quantity: qty,
      unitPriceSnapshot,
      note: String(note || '').trim(),
    });

    await saveDB(db);
    res.json(buildStatePayload(db, { isAdmin: true, currentMember: null }));
  })
);

app.delete(
  '/api/sessions/:date/shuttle-usage/:usageId',
  asyncHandler(async (req, res) => {
    const ctx = await requireAdminContext(req, res);
    if (!ctx) return;
    const { db } = ctx;
    const session = db.sessions.find((s) => s.date === req.params.date);
    if (!session) return res.status(404).json({ error: '找不到該場次' });
    session.shuttleUsage = session.shuttleUsage.filter((u) => u.id !== req.params.usageId);
    await saveDB(db);
    res.json(buildStatePayload(db, { isAdmin: true, currentMember: null }));
  })
);

app.delete(
  '/api/sessions/:date',
  asyncHandler(async (req, res) => {
    const ctx = await requireAdminContext(req, res);
    if (!ctx) return;
    const { db } = ctx;
    const session = db.sessions.find((s) => s.date === req.params.date);
    if (session) {
      for (const reg of session.registrations) {
        if (reg.leaveId) removeLeaveInternal(db, reg.leaveId);
      }
    }
    db.sessions = db.sessions.filter((s) => s.date !== req.params.date);
    await saveDB(db);
    res.json(buildStatePayload(db, { isAdmin: true, currentMember: null }));
  })
);

// --- LEAVES ---
app.post(
  '/api/leaves',
  asyncHandler(async (req, res) => {
    const db = await loadDB();
    const auth = getAuthContext(req, db);
    if (!auth.isAdmin && !auth.currentMember) {
      return res.status(401).json({ error: '請先登入團員帳號才能申請請假' });
    }

    const { memberId, sessionDate, reason = '', forceExtend } = req.body || {};
    const targetMemberId = auth.isAdmin ? memberId : auth.currentMember.id;

    if (!targetMemberId || !sessionDate) {
      return res.status(400).json({ error: '請選擇團員與請假日期' });
    }
    try {
      createLeaveInternal(db, {
        memberId: targetMemberId,
        sessionDate,
        reason: String(reason || '').trim(),
        forceExtend: auth.isAdmin ? forceExtend : undefined,
      });
      await saveDB(db);
      res.json(buildStatePayload(db, auth));
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  })
);

app.delete(
  '/api/leaves/:id',
  asyncHandler(async (req, res) => {
    const db = await loadDB();
    const auth = getAuthContext(req, db);
    const leave = db.leaves.find((l) => l.id === req.params.id);
    if (!leave) return res.status(404).json({ error: '找不到該筆請假紀錄' });

    const isOwnLeave = Boolean(auth.currentMember && leave.memberId === auth.currentMember.id);
    if (!auth.isAdmin && !isOwnLeave) {
      return res.status(403).json({ error: '您只能取消自己的請假紀錄' });
    }

    removeLeaveInternal(db, req.params.id);
    await saveDB(db);
    res.json(buildStatePayload(db, auth));
  })
);

// --- SHUTTLECOCK TYPES & PURCHASES ---
app.post(
  '/api/shuttle-types',
  asyncHandler(async (req, res) => {
    const ctx = await requireAdminContext(req, res);
    if (!ctx) return;
    const { db } = ctx;
    const { name, brand = '', perTube = 12, tubePrice, lowStockAlert = 12, note = '' } =
      req.body || {};
    if (!name || !String(name).trim()) {
      return res.status(400).json({ error: '請輸入羽球品名' });
    }
    const tp = Math.max(0, Number(tubePrice));
    const pt = Math.max(1, Number(perTube) || 12);
    db.shuttleTypes.push({
      id: createId('st'),
      name: String(name).trim(),
      brand: String(brand || '').trim(),
      perTube: pt,
      tubePrice: tp,
      unitPrice: Number((tp / pt).toFixed(1)),
      lowStockAlert: Math.max(0, Number(lowStockAlert) || 12),
      note: String(note || '').trim(),
    });
    await saveDB(db);
    res.json(buildStatePayload(db, { isAdmin: true, currentMember: null }));
  })
);

app.put(
  '/api/shuttle-types/:id',
  asyncHandler(async (req, res) => {
    const ctx = await requireAdminContext(req, res);
    if (!ctx) return;
    const { db } = ctx;
    const st = db.shuttleTypes.find((s) => s.id === req.params.id);
    if (!st) return res.status(404).json({ error: '找不到該羽球品項' });

    const { name, brand, perTube, tubePrice, lowStockAlert, note } = req.body || {};
    if (name !== undefined && String(name).trim()) st.name = String(name).trim();
    if (brand !== undefined) st.brand = String(brand);
    if (perTube !== undefined) st.perTube = Math.max(1, Number(perTube));
    if (tubePrice !== undefined) st.tubePrice = Math.max(0, Number(tubePrice));
    st.unitPrice = Number((st.tubePrice / st.perTube).toFixed(1));
    if (lowStockAlert !== undefined) st.lowStockAlert = Math.max(0, Number(lowStockAlert));
    if (note !== undefined) st.note = String(note);

    await saveDB(db);
    res.json(buildStatePayload(db, { isAdmin: true, currentMember: null }));
  })
);

app.delete(
  '/api/shuttle-types/:id',
  asyncHandler(async (req, res) => {
    const ctx = await requireAdminContext(req, res);
    if (!ctx) return;
    const { db } = ctx;
    db.shuttleTypes = db.shuttleTypes.filter((s) => s.id !== req.params.id);
    await saveDB(db);
    res.json(buildStatePayload(db, { isAdmin: true, currentMember: null }));
  })
);

app.post(
  '/api/shuttle-purchases',
  asyncHandler(async (req, res) => {
    const ctx = await requireAdminContext(req, res);
    if (!ctx) return;
    const { db } = ctx;
    const {
      date = new Date().toISOString().slice(0, 10),
      shuttleTypeId,
      tubes = 1,
      shuttleCount,
      tubePrice,
      totalCost,
      buyer = '',
      note = '',
    } = req.body || {};

    const st = db.shuttleTypes.find((s) => s.id === shuttleTypeId);
    if (!st) return res.status(400).json({ error: '請選擇羽球種類' });

    const numTubes = Math.max(0, Number(tubes));
    const finalCount =
      shuttleCount !== undefined
        ? Math.max(1, Number(shuttleCount))
        : Math.round(numTubes * st.perTube);
    const finalTubePrice = tubePrice !== undefined ? Math.max(0, Number(tubePrice)) : st.tubePrice;
    const finalTotalCost =
      totalCost !== undefined ? Math.max(0, Number(totalCost)) : Math.round(numTubes * finalTubePrice);

    db.shuttlePurchases.unshift({
      id: createId('sp'),
      date,
      shuttleTypeId,
      tubes: numTubes,
      shuttleCount: finalCount,
      tubePrice: finalTubePrice,
      totalCost: finalTotalCost,
      buyer: String(buyer || '').trim(),
      note: String(note || '').trim(),
    });

    await saveDB(db);
    res.json(buildStatePayload(db, { isAdmin: true, currentMember: null }));
  })
);

app.delete(
  '/api/shuttle-purchases/:id',
  asyncHandler(async (req, res) => {
    const ctx = await requireAdminContext(req, res);
    if (!ctx) return;
    const { db } = ctx;
    db.shuttlePurchases = db.shuttlePurchases.filter((p) => p.id !== req.params.id);
    await saveDB(db);
    res.json(buildStatePayload(db, { isAdmin: true, currentMember: null }));
  })
);

// --- EXTRA TRANSACTIONS ---
app.post(
  '/api/transactions',
  asyncHandler(async (req, res) => {
    const ctx = await requireAdminContext(req, res);
    if (!ctx) return;
    const { db } = ctx;
    const {
      date = new Date().toISOString().slice(0, 10),
      type = 'expense',
      category = 'other',
      amount,
      description = '',
    } = req.body || {};
    const amt = Math.max(0, Number(amount));
    if (!amt) return res.status(400).json({ error: '請輸入有效金額' });

    db.extraTransactions.unshift({
      id: createId('tx'),
      date,
      type: type === 'income' ? 'income' : 'expense',
      category,
      amount: amt,
      description: String(description || '').trim(),
    });
    await saveDB(db);
    res.json(buildStatePayload(db, { isAdmin: true, currentMember: null }));
  })
);

app.delete(
  '/api/transactions/:id',
  asyncHandler(async (req, res) => {
    const ctx = await requireAdminContext(req, res);
    if (!ctx) return;
    const { db } = ctx;
    db.extraTransactions = db.extraTransactions.filter((t) => t.id !== req.params.id);
    await saveDB(db);
    res.json(buildStatePayload(db, { isAdmin: true, currentMember: null }));
  })
);

// --- BACKUP / RESTORE / RESET ---
app.get(
  '/api/backup/export',
  asyncHandler(async (req, res) => {
    const ctx = await requireAdminContext(req, res);
    if (!ctx) return;
    const { db } = ctx;
    const { auth, ...safeData } = db;
    res.json({
      ...safeData,
      members: safeData.members.map(({ passwordHash, salt, ...m }) => m),
    });
  })
);

app.post(
  '/api/backup/import',
  asyncHandler(async (req, res) => {
    const ctx = await requireAdminContext(req, res);
    if (!ctx) return;
    const { db } = ctx;
    const imported = req.body || {};
    if (!imported.settings || !Array.isArray(imported.members)) {
      return res.status(400).json({ error: '備份檔格式不正確' });
    }
    const merged = {
      auth: db.auth,
      settings: {
        ...imported.settings,
        oneHourPricing: imported.settings.oneHourPricing || createDefaultOneHourPricing(),
      },
      members: (imported.members || []).map((m) => {
        const existing = db.members.find((em) => em.id === m.id);
        if (existing?.passwordHash) {
          return { ...m, passwordHash: existing.passwordHash, salt: existing.salt };
        }
        const { hash, salt } = hashPassword('1234');
        return { ...m, passwordHash: hash, salt };
      }),
      leaves: imported.leaves || [],
      shuttleTypes: imported.shuttleTypes || [],
      shuttlePurchases: imported.shuttlePurchases || [],
      feePayments: imported.feePayments || [],
      sessions: imported.sessions || [],
      extraTransactions: imported.extraTransactions || [],
      messages: imported.messages || [],
    };
    await saveDB(merged);
    res.json(buildStatePayload(merged, { isAdmin: true, currentMember: null }));
  })
);

app.post(
  '/api/backup/reset',
  asyncHandler(async (req, res) => {
    const ctx = await requireAdminContext(req, res);
    if (!ctx) return;
    const { db } = ctx;
    const fresh = createDefaultData();
    fresh.auth = db.auth;
    await saveDB(fresh);
    res.json(buildStatePayload(fresh, { isAdmin: true, currentMember: null }));
  })
);

export default app;
