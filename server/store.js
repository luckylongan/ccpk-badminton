import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.join(__dirname, 'data');
const DATA_FILE = path.join(DATA_DIR, 'club-data.json');

const SUPABASE_TABLE = 'club_store';
const SUPABASE_ROW_ID = 'main';

export function isSupabaseConfigured() {
  return Boolean(
    process.env.SUPABASE_URL &&
      (process.env.SUPABASE_SERVICE_ROLE_KEY ||
        (process.env.SUPABASE_ANON_KEY && process.env.DB_API_SECRET))
  );
}

export function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return { hash, salt };
}

export function verifyPassword(password, hash, salt) {
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return crypto.timingSafeEqual(Buffer.from(hash, 'hex'), Buffer.from(derived, 'hex'));
}

export function createId(prefix = 'id') {
  return `${prefix}_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`;
}

export function createDefaultOneHourPricing() {
  return {
    enabled: false, // 先隱藏不使用
    court: {
      hourlyRate: 400,
      hoursPerSession: 1,
      defaultCourts: 1,
      playersPerCourt: 6,
    },
    plans: {
      quarterly: {
        label: '季打 (1小時)',
        months: 3,
        sessionsPerMonth: 4,
        price: 1000,
        maxLeaves: 3,
      },
      monthly: {
        label: '月打 (1小時)',
        months: 1,
        sessionsPerMonth: 4,
        price: 350,
        maxLeaves: 1,
      },
      dropin: {
        label: '零打 (1小時)',
        price: 100,
      },
    },
  };
}

function withDefaultMemberPassword(member) {
  const { hash, salt } = hashPassword('1234');
  return {
    ...member,
    passwordHash: hash,
    salt,
  };
}

export function createDefaultData() {
  const { hash, salt } = hashPassword('admin');

  const rawMembers = [
    {
      id: 'mem_1',
      name: '陳志豪',
      planType: 'quarterly',
      phoneOrNote: '社團主揪 / 季打固定',
      active: true,
      cycleStartDate: '2026-12-09',
      cycleSessions: 12,
      cycleMaxLeaves: 3,
      paidCurrentCycle: true,
      lastPaidDate: '2026-12-09',
      createdAt: '2026-12-01T10:00:00.000Z',
    },
    {
      id: 'mem_2',
      name: '林佳穎',
      planType: 'quarterly',
      phoneOrNote: '反手很強',
      active: true,
      cycleStartDate: '2026-12-09',
      cycleSessions: 12,
      cycleMaxLeaves: 3,
      paidCurrentCycle: true,
      lastPaidDate: '2026-12-09',
      createdAt: '2026-12-01T10:05:00.000Z',
    },
    {
      id: 'mem_3',
      name: '王柏翰',
      planType: 'quarterly',
      phoneOrNote: '雙打前排',
      active: true,
      cycleStartDate: '2026-12-09',
      cycleSessions: 12,
      cycleMaxLeaves: 3,
      paidCurrentCycle: true,
      lastPaidDate: '2026-12-09',
      createdAt: '2026-12-01T10:10:00.000Z',
    },
    {
      id: 'mem_4',
      name: '張雅婷',
      planType: 'quarterly',
      phoneOrNote: '12月新加入',
      active: true,
      cycleStartDate: '2026-12-16',
      cycleSessions: 12,
      cycleMaxLeaves: 3,
      paidCurrentCycle: false,
      lastPaidDate: null,
      createdAt: '2026-12-10T10:10:00.000Z',
    },
    {
      id: 'mem_5',
      name: '吳俊傑',
      planType: 'monthly',
      phoneOrNote: '月打固定班底',
      active: true,
      cycleStartDate: '2026-12-09',
      cycleSessions: 4,
      cycleMaxLeaves: 1,
      paidCurrentCycle: true,
      lastPaidDate: '2026-12-09',
      createdAt: '2026-12-01T10:20:00.000Z',
    },
    {
      id: 'mem_6',
      name: '李佩珊',
      planType: 'monthly',
      phoneOrNote: '下班會準時到',
      active: true,
      cycleStartDate: '2026-12-09',
      cycleSessions: 4,
      cycleMaxLeaves: 1,
      paidCurrentCycle: true,
      lastPaidDate: '2026-12-09',
      createdAt: '2026-12-01T10:25:00.000Z',
    },
    {
      id: 'mem_7',
      name: '黃冠宇',
      planType: 'dropin',
      phoneOrNote: '零打常客',
      active: true,
      cycleStartDate: null,
      cycleSessions: 0,
      cycleMaxLeaves: 0,
      paidCurrentCycle: true,
      lastPaidDate: '2026-12-23',
      createdAt: '2026-12-05T10:25:00.000Z',
    },
  ];

  return {
    auth: {
      passwordHash: hash,
      salt,
    },
    settings: {
      clubName: 'CCPK打羽球',
      location: '市民運動中心 3F 羽球場',
      playDayOfWeek: 3, // Wednesday
      playTime: '每週三 19:00 - 21:00',
      messageBoardEnabled: true,
      court: {
        hourlyRate: 400,
        hoursPerSession: 2,
        defaultCourts: 1,
        playersPerCourt: 6,
      },
      plans: {
        quarterly: {
          label: '季打',
          months: 3,
          sessionsPerMonth: 4,
          price: 2000,
          maxLeaves: 3,
        },
        monthly: {
          label: '月打',
          months: 1,
          sessionsPerMonth: 4,
          price: 700,
          maxLeaves: 1,
        },
        dropin: {
          label: '零打',
          price: 200,
        },
      },
      oneHourPricing: createDefaultOneHourPricing(),
    },
    members: rawMembers.map(withDefaultMemberPassword),
    leaves: [
      {
        id: 'lv_1',
        memberId: 'mem_2',
        memberName: '林佳穎',
        planType: 'quarterly',
        sessionDate: '2026-12-23',
        cycleStartDate: '2026-12-09',
        reason: '出差無法出席',
        extendsCycle: true,
        createdAt: '2026-12-21T08:00:00.000Z',
      },
      {
        id: 'lv_2',
        memberId: 'mem_5',
        memberName: '吳俊傑',
        planType: 'monthly',
        sessionDate: '2026-12-30',
        cycleStartDate: '2026-12-09',
        reason: '跨年聚餐請假',
        extendsCycle: true,
        createdAt: '2026-12-28T09:00:00.000Z',
      },
    ],
    shuttleTypes: [
      {
        id: 'st_1',
        name: 'RSL No.4 經典鴨毛',
        brand: 'RSL',
        perTube: 12,
        tubePrice: 660,
        unitPrice: 55,
        lowStockAlert: 12,
        note: '日常練習、CP值高',
      },
      {
        id: 'st_2',
        name: 'Victor 比賽級 Master Ace',
        brand: 'Victor',
        perTube: 12,
        tubePrice: 780,
        unitPrice: 65,
        lowStockAlert: 12,
        note: '主力對打用球，耐打穩定',
      },
      {
        id: 'st_3',
        name: 'Yonex AS-50 頂級鵝毛',
        brand: 'Yonex',
        perTube: 12,
        tubePrice: 1140,
        unitPrice: 95,
        lowStockAlert: 6,
        note: '高強度雙打 / 友誼賽專用',
      },
    ],
    shuttlePurchases: [
      {
        id: 'sp_1',
        date: '2026-12-07',
        shuttleTypeId: 'st_1',
        tubes: 3,
        shuttleCount: 36,
        tubePrice: 660,
        totalCost: 1980,
        buyer: '陳志豪',
        note: '開季首批進貨',
      },
      {
        id: 'sp_2',
        date: '2026-12-07',
        shuttleTypeId: 'st_2',
        tubes: 2,
        shuttleCount: 24,
        tubePrice: 780,
        totalCost: 1560,
        buyer: '陳志豪',
        note: '比賽用球備貨',
      },
      {
        id: 'sp_3',
        date: '2026-12-20',
        shuttleTypeId: 'st_3',
        tubes: 1,
        shuttleCount: 12,
        tubePrice: 1140,
        totalCost: 1140,
        buyer: '林佳穎',
        note: '高品質體驗球',
      },
    ],
    feePayments: [
      {
        id: 'fp_1',
        memberId: 'mem_1',
        memberName: '陳志豪',
        planType: 'quarterly',
        amount: 2000,
        date: '2026-12-09',
        cycleStartDate: '2026-12-09',
        sessionsCount: 12,
        note: '第1季季打費（轉帳）',
      },
      {
        id: 'fp_2',
        memberId: 'mem_2',
        memberName: '林佳穎',
        planType: 'quarterly',
        amount: 2000,
        date: '2026-12-09',
        cycleStartDate: '2026-12-09',
        sessionsCount: 12,
        note: '第1季季打費（現金）',
      },
      {
        id: 'fp_3',
        memberId: 'mem_3',
        memberName: '王柏翰',
        planType: 'quarterly',
        amount: 2000,
        date: '2026-12-09',
        cycleStartDate: '2026-12-09',
        sessionsCount: 12,
        note: '第1季季打費（LINE Pay）',
      },
      {
        id: 'fp_4',
        memberId: 'mem_5',
        memberName: '吳俊傑',
        planType: 'monthly',
        amount: 700,
        date: '2026-12-09',
        cycleStartDate: '2026-12-09',
        sessionsCount: 4,
        note: '12月月打費',
      },
      {
        id: 'fp_5',
        memberId: 'mem_6',
        memberName: '李佩珊',
        planType: 'monthly',
        amount: 700,
        date: '2026-12-09',
        cycleStartDate: '2026-12-09',
        sessionsCount: 4,
        note: '12月月打費',
      },
    ],
    sessions: [
      {
        id: 'sess_2026-12-16',
        date: '2026-12-16',
        title: '12/16 週三例行羽球',
        courtCount: 1,
        courtHourlyRate: 400,
        courtHours: 2,
        courtFee: 800,
        courtPaid: true,
        courtNote: '3F 第2場地',
        notes: '全員準時開打，氣氛熱絡',
        registrations: [
          { id: 'r_16_1', memberId: 'mem_1', name: '陳志豪', planType: 'quarterly', status: 'attending', dropinFee: 0, dropinPaid: false, leaveId: null, note: '' },
          { id: 'r_16_2', memberId: 'mem_2', name: '林佳穎', planType: 'quarterly', status: 'attending', dropinFee: 0, dropinPaid: false, leaveId: null, note: '' },
          { id: 'r_16_3', memberId: 'mem_3', name: '王柏翰', planType: 'quarterly', status: 'attending', dropinFee: 0, dropinPaid: false, leaveId: null, note: '' },
          { id: 'r_16_4', memberId: 'mem_4', name: '張雅婷', planType: 'quarterly', status: 'attending', dropinFee: 0, dropinPaid: false, leaveId: null, note: '' },
          { id: 'r_16_5', memberId: 'mem_5', name: '吳俊傑', planType: 'monthly', status: 'attending', dropinFee: 0, dropinPaid: false, leaveId: null, note: '' },
          { id: 'r_16_6', memberId: 'mem_6', name: '李佩珊', planType: 'monthly', status: 'attending', dropinFee: 0, dropinPaid: false, leaveId: null, note: '' },
        ],
        shuttleUsage: [
          { id: 'u_16_1', shuttleTypeId: 'st_1', quantity: 5, unitPriceSnapshot: 55, note: '暖身與一般局' },
          { id: 'u_16_2', shuttleTypeId: 'st_2', quantity: 2, unitPriceSnapshot: 65, note: '最後兩場激戰' },
        ],
      },
      {
        id: 'sess_2026-12-23',
        date: '2026-12-23',
        title: '12/23 週三例行羽球',
        courtCount: 1,
        courtHourlyRate: 400,
        courtHours: 2,
        courtFee: 800,
        courtPaid: true,
        courtNote: '3F 第2場地',
        notes: '佳穎請假，冠宇零打補位',
        registrations: [
          { id: 'r_23_1', memberId: 'mem_1', name: '陳志豪', planType: 'quarterly', status: 'attending', dropinFee: 0, dropinPaid: false, leaveId: null, note: '' },
          { id: 'r_23_2', memberId: 'mem_2', name: '林佳穎', planType: 'quarterly', status: 'leave', dropinFee: 0, dropinPaid: false, leaveId: 'lv_1', note: '出差無法出席' },
          { id: 'r_23_3', memberId: 'mem_3', name: '王柏翰', planType: 'quarterly', status: 'attending', dropinFee: 0, dropinPaid: false, leaveId: null, note: '' },
          { id: 'r_23_4', memberId: 'mem_4', name: '張雅婷', planType: 'quarterly', status: 'attending', dropinFee: 0, dropinPaid: false, leaveId: null, note: '' },
          { id: 'r_23_5', memberId: 'mem_5', name: '吳俊傑', planType: 'monthly', status: 'attending', dropinFee: 0, dropinPaid: false, leaveId: null, note: '' },
          { id: 'r_23_6', memberId: 'mem_6', name: '李佩珊', planType: 'monthly', status: 'attending', dropinFee: 0, dropinPaid: false, leaveId: null, note: '' },
          { id: 'r_23_7', memberId: 'mem_7', name: '黃冠宇', planType: 'dropin', status: 'attending', dropinFee: 200, dropinPaid: true, leaveId: null, note: '已收現金 $200' },
        ],
        shuttleUsage: [
          { id: 'u_23_1', shuttleTypeId: 'st_1', quantity: 4, unitPriceSnapshot: 55, note: '前半場' },
          { id: 'u_23_2', shuttleTypeId: 'st_3', quantity: 2, unitPriceSnapshot: 95, note: '體驗 AS-50' },
        ],
      },
      {
        id: 'sess_2026-12-30',
        date: '2026-12-30',
        title: '12/30 週三歲末場',
        courtCount: 1,
        courtHourlyRate: 400,
        courtHours: 2,
        courtFee: 800,
        courtPaid: true,
        courtNote: '3F 第2場地',
        notes: '本週三開放零打名額！',
        registrations: [
          { id: 'r_30_1', memberId: 'mem_1', name: '陳志豪', planType: 'quarterly', status: 'attending', dropinFee: 0, dropinPaid: false, leaveId: null, note: '' },
          { id: 'r_30_2', memberId: 'mem_2', name: '林佳穎', planType: 'quarterly', status: 'attending', dropinFee: 0, dropinPaid: false, leaveId: null, note: '' },
          { id: 'r_30_3', memberId: 'mem_3', name: '王柏翰', planType: 'quarterly', status: 'attending', dropinFee: 0, dropinPaid: false, leaveId: null, note: '' },
          { id: 'r_30_4', memberId: 'mem_4', name: '張雅婷', planType: 'quarterly', status: 'attending', dropinFee: 0, dropinPaid: false, leaveId: null, note: '' },
          { id: 'r_30_5', memberId: 'mem_5', name: '吳俊傑', planType: 'monthly', status: 'leave', dropinFee: 0, dropinPaid: false, leaveId: 'lv_2', note: '跨年聚餐請假' },
          { id: 'r_30_6', memberId: 'mem_6', name: '李佩珊', planType: 'monthly', status: 'attending', dropinFee: 0, dropinPaid: false, leaveId: null, note: '' },
          { id: 'r_30_7', memberId: 'mem_7', name: '黃冠宇', planType: 'dropin', status: 'attending', dropinFee: 200, dropinPaid: true, leaveId: null, note: '已收 $200' },
          { id: 'r_30_8', memberId: null, name: '周明哲', planType: 'dropin', status: 'attending', dropinFee: 200, dropinPaid: false, leaveId: null, note: '朋友介紹零打' },
        ],
        shuttleUsage: [
          { id: 'u_30_1', shuttleTypeId: 'st_2', quantity: 5, unitPriceSnapshot: 65, note: '全程比賽球' },
        ],
      },
    ],
    extraTransactions: [],
    messages: [],
  };
}

function migrateDB(db) {
  let dirty = false;
  if (db.settings?.clubName === '週三羽球社') {
    db.settings.clubName = 'CCPK打羽球';
    dirty = true;
  }
  if (db.settings && !db.settings.oneHourPricing) {
    db.settings.oneHourPricing = createDefaultOneHourPricing();
    dirty = true;
  }
  if (Array.isArray(db.members)) {
    for (const m of db.members) {
      if (!m.passwordHash || !m.salt) {
        const { hash, salt } = hashPassword('1234');
        m.passwordHash = hash;
        m.salt = salt;
        dirty = true;
      }
    }
  }
  if (db.settings && db.settings.messageBoardEnabled === undefined) {
    db.settings.messageBoardEnabled = true;
    dirty = true;
  }
  if (!Array.isArray(db.messages)) {
    db.messages = [];
    dirty = true;
  }
  return { db, dirty };
}

function getSupabaseBaseUrl() {
  return String(process.env.SUPABASE_URL || '').replace(/\/+$/, '');
}

function getSupabaseHeaders(apiKey) {
  return {
    apikey: apiKey,
    Authorization: `Bearer ${apiKey}`,
    'Content-Type': 'application/json',
  };
}

async function loadFromSupabase() {
  const baseUrl = getSupabaseBaseUrl();

  // Mode 1: Direct service_role key
  if (process.env.SUPABASE_SERVICE_ROLE_KEY) {
    const url = `${baseUrl}/rest/v1/${SUPABASE_TABLE}?id=eq.${encodeURIComponent(SUPABASE_ROW_ID)}&select=data`;
    const res = await fetch(url, {
      method: 'GET',
      headers: getSupabaseHeaders(process.env.SUPABASE_SERVICE_ROLE_KEY),
    });
    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Supabase 讀取失敗 (${res.status}): ${errText}`);
    }
    const rows = await res.json();
    if (!Array.isArray(rows) || rows.length === 0 || !rows[0]?.data) {
      const initial = createDefaultData();
      await saveToSupabase(initial);
      return initial;
    }
    const { db, dirty } = migrateDB(rows[0].data);
    if (dirty) await saveToSupabase(db);
    return db;
  }

  // Mode 2: Locked-down SECURITY DEFINER RPC with DB_API_SECRET
  const res = await fetch(`${baseUrl}/rest/v1/rpc/get_club_store`, {
    method: 'POST',
    headers: getSupabaseHeaders(process.env.SUPABASE_ANON_KEY),
    body: JSON.stringify({ p_secret: process.env.DB_API_SECRET }),
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Supabase RPC 讀取失敗 (${res.status}): ${errText}`);
  }
  const data = await res.json();
  if (!data) {
    const initial = createDefaultData();
    await saveToSupabase(initial);
    return initial;
  }
  const { db, dirty } = migrateDB(data);
  if (dirty) await saveToSupabase(db);
  return db;
}

async function saveToSupabase(data) {
  const baseUrl = getSupabaseBaseUrl();

  if (process.env.SUPABASE_SERVICE_ROLE_KEY) {
    const url = `${baseUrl}/rest/v1/${SUPABASE_TABLE}?on_conflict=id`;
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        ...getSupabaseHeaders(process.env.SUPABASE_SERVICE_ROLE_KEY),
        Prefer: 'resolution=merge-duplicates,return=minimal',
      },
      body: JSON.stringify({
        id: SUPABASE_ROW_ID,
        data,
        updated_at: new Date().toISOString(),
      }),
    });
    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Supabase 寫入失敗 (${res.status}): ${errText}`);
    }
    return;
  }

  const res = await fetch(`${baseUrl}/rest/v1/rpc/save_club_store`, {
    method: 'POST',
    headers: getSupabaseHeaders(process.env.SUPABASE_ANON_KEY),
    body: JSON.stringify({
      p_secret: process.env.DB_API_SECRET,
      p_data: data,
    }),
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Supabase RPC 寫入失敗 (${res.status}): ${errText}`);
  }
}

function loadFromLocalFile() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(DATA_FILE)) {
    const initial = createDefaultData();
    saveToLocalFile(initial);
    return initial;
  }
  const raw = fs.readFileSync(DATA_FILE, 'utf-8');
  const { db, dirty } = migrateDB(JSON.parse(raw));
  if (dirty) saveToLocalFile(db);
  return db;
}

function saveToLocalFile(data) {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const tmpFile = `${DATA_FILE}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(data, null, 2), 'utf-8');
  fs.renameSync(tmpFile, DATA_FILE);
}

export async function loadDB() {
  if (isSupabaseConfigured()) {
    return loadFromSupabase();
  }
  return loadFromLocalFile();
}

export async function saveDB(data) {
  if (isSupabaseConfigured()) {
    return saveToSupabase(data);
  }
  saveToLocalFile(data);
}
