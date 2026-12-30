export function formatDate(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseDate(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(dateStr, days) {
  const dt = parseDate(dateStr);
  dt.setDate(dt.getDate() + days);
  return formatDate(dt);
}

export function addWeeks(dateStr, weeks) {
  return addDays(dateStr, weeks * 7);
}

export function getNearestWednesday(baseDate = new Date()) {
  const d = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate());
  const day = d.getDay(); // 0=Sun, 3=Wed
  const diff = (3 - day + 7) % 7;
  d.setDate(d.getDate() + diff);
  return formatDate(d);
}

function computeTierSet(court, plans) {
  const hourlyRate = Number(court.hourlyRate) || 0;
  const hoursPerSession = Number(court.hoursPerSession) || 0;
  const defaultCourts = Number(court.defaultCourts) || 1;
  const playersPerCourt = Math.max(1, Number(court.playersPerCourt) || 6);

  const singleCourtFee = hourlyRate * hoursPerSession;
  const defaultTotalCourtFee = singleCourtFee * defaultCourts;
  const courtSharePerPerson = Math.floor(singleCourtFee / playersPerCourt);

  const qMonths = Number(plans.quarterly.months) || 3;
  const qPerMonth = Number(plans.quarterly.sessionsPerMonth) || 4;
  const qTotalSessions = qMonths * qPerMonth;
  const qPrice = Number(plans.quarterly.price) || 0;
  const qBaseCourtTotal = courtSharePerPerson * qTotalSessions;
  const qPerSessionPrice = qTotalSessions > 0 ? Math.floor(qPrice / qTotalSessions) : 0;
  const qSurplus = qPrice - qBaseCourtTotal;

  const mMonths = Number(plans.monthly.months) || 1;
  const mPerMonth = Number(plans.monthly.sessionsPerMonth) || 4;
  const mTotalSessions = mMonths * mPerMonth;
  const mPrice = Number(plans.monthly.price) || 0;
  const mBaseCourtTotal = courtSharePerPerson * mTotalSessions;
  const mPerSessionPrice = mTotalSessions > 0 ? Math.floor(mPrice / mTotalSessions) : 0;
  const mSurplus = mPrice - mBaseCourtTotal;

  const dPrice = Number(plans.dropin.price) || 0;
  const dSurplus = dPrice - courtSharePerPerson;

  return {
    singleCourtFee,
    defaultTotalCourtFee,
    courtSharePerPerson,
    quarterly: {
      ...plans.quarterly,
      totalSessions: qTotalSessions,
      baseCourtTotal: qBaseCourtTotal,
      perSessionPrice: qPerSessionPrice,
      estimatedSurplus: qSurplus,
    },
    monthly: {
      ...plans.monthly,
      totalSessions: mTotalSessions,
      baseCourtTotal: mBaseCourtTotal,
      perSessionPrice: mPerSessionPrice,
      estimatedSurplus: mSurplus,
    },
    dropin: {
      ...plans.dropin,
      perSessionPrice: dPrice,
      estimatedSurplus: dSurplus,
    },
  };
}

export function computePlanMetrics(settings) {
  return computeTierSet(settings.court, settings.plans);
}

export function computeOneHourMetrics(settings) {
  if (!settings.oneHourPricing) return null;
  return computeTierSet(settings.oneHourPricing.court, settings.oneHourPricing.plans);
}

export function enrichMember(member, leaves, settings) {
  const planMetrics = computePlanMetrics(settings);
  // Never expose password hash/salt to API clients
  const { passwordHash, salt, ...safeMember } = member;

  if (safeMember.planType === 'dropin') {
    const memberLeaves = leaves.filter((l) => l.memberId === safeMember.id);
    return {
      ...safeMember,
      cycleLeavesCount: memberLeaves.length,
      extendedWeeks: 0,
      originalNextPaymentDate: null,
      nextPaymentDate: null,
      remainingLeavesQuota: 0,
    };
  }

  const defaultSessions =
    safeMember.planType === 'quarterly'
      ? planMetrics.quarterly.totalSessions
      : planMetrics.monthly.totalSessions;
  const defaultMaxLeaves =
    safeMember.planType === 'quarterly'
      ? Number(settings.plans.quarterly.maxLeaves)
      : Number(settings.plans.monthly.maxLeaves);

  const cycleSessions = Number(safeMember.cycleSessions) || defaultSessions;
  const cycleMaxLeaves =
    safeMember.cycleMaxLeaves !== undefined && safeMember.cycleMaxLeaves !== null
      ? Number(safeMember.cycleMaxLeaves)
      : defaultMaxLeaves;

  const cycleLeaves = leaves.filter(
    (l) => l.memberId === safeMember.id && l.cycleStartDate === safeMember.cycleStartDate
  );
  const extendedWeeks = cycleLeaves.filter((l) => l.extendsCycle).length;
  const originalNextPaymentDate = safeMember.cycleStartDate
    ? addWeeks(safeMember.cycleStartDate, cycleSessions)
    : null;
  const nextPaymentDate = originalNextPaymentDate
    ? addWeeks(originalNextPaymentDate, extendedWeeks)
    : null;

  return {
    ...safeMember,
    cycleSessions,
    cycleMaxLeaves,
    cycleLeavesCount: cycleLeaves.length,
    extendedWeeks,
    originalNextPaymentDate,
    nextPaymentDate,
    remainingLeavesQuota: Math.max(0, cycleMaxLeaves - extendedWeeks),
  };
}

export function computeShuttleInventory(db) {
  return db.shuttleTypes.map((st) => {
    const purchases = db.shuttlePurchases.filter((p) => p.shuttleTypeId === st.id);
    const purchasedQty = purchases.reduce((sum, p) => sum + (Number(p.shuttleCount) || 0), 0);
    const purchasedCost = purchases.reduce((sum, p) => sum + (Number(p.totalCost) || 0), 0);

    let usedQty = 0;
    let usedCost = 0;
    for (const session of db.sessions) {
      for (const u of session.shuttleUsage || []) {
        if (u.shuttleTypeId === st.id) {
          const qty = Number(u.quantity) || 0;
          const unit = Number(u.unitPriceSnapshot) || st.unitPrice;
          usedQty += qty;
          usedCost += qty * unit;
        }
      }
    }

    const currentStock = purchasedQty - usedQty;
    const perTube = Number(st.perTube) || 12;
    const unitPrice = Number((Number(st.tubePrice) / perTube).toFixed(1));
    const stockValue = Math.max(0, Math.round(currentStock * unitPrice));
    const isLowStock = currentStock <= (Number(st.lowStockAlert) || 12);

    return {
      ...st,
      unitPrice,
      purchasedQty,
      purchasedCost,
      usedQty,
      usedCost: Math.round(usedCost),
      currentStock,
      currentTubes: Number((currentStock / perTube).toFixed(1)),
      stockValue,
      isLowStock,
    };
  });
}

export function computeFinancialSummary(db) {
  const membershipIncome = db.feePayments.reduce((sum, p) => sum + (Number(p.amount) || 0), 0);

  let dropinIncomePaid = 0;
  let dropinIncomePending = 0;
  let totalCourtFees = 0;
  let paidCourtFees = 0;
  let unpaidCourtFees = 0;
  let totalShuttlesUsed = 0;
  let totalShuttleUsageCost = 0;

  for (const s of db.sessions) {
    const cf = Number(s.courtFee) || 0;
    totalCourtFees += cf;
    if (s.courtPaid) paidCourtFees += cf;
    else unpaidCourtFees += cf;

    for (const reg of s.registrations || []) {
      if (reg.planType === 'dropin' && reg.status === 'attending') {
        const fee = Number(reg.dropinFee) || 0;
        if (reg.dropinPaid) dropinIncomePaid += fee;
        else dropinIncomePending += fee;
      }
    }

    for (const u of s.shuttleUsage || []) {
      const qty = Number(u.quantity) || 0;
      const unit = Number(u.unitPriceSnapshot) || 0;
      totalShuttlesUsed += qty;
      totalShuttleUsageCost += qty * unit;
    }
  }

  const shuttlePurchaseExpense = db.shuttlePurchases.reduce(
    (sum, p) => sum + (Number(p.totalCost) || 0),
    0
  );

  const extraIncome = db.extraTransactions
    .filter((t) => t.type === 'income')
    .reduce((sum, t) => sum + (Number(t.amount) || 0), 0);

  const extraExpense = db.extraTransactions
    .filter((t) => t.type === 'expense')
    .reduce((sum, t) => sum + (Number(t.amount) || 0), 0);

  const totalIncome = membershipIncome + dropinIncomePaid + extraIncome;
  const shuttleFundBeforePurchases = totalIncome - paidCourtFees - extraExpense;
  const publicFundBalance = shuttleFundBeforePurchases - shuttlePurchaseExpense;

  return {
    membershipIncome,
    dropinIncomePaid,
    dropinIncomePending,
    extraIncome,
    extraExpense,
    totalIncome,
    totalCourtFees,
    paidCourtFees,
    unpaidCourtFees,
    shuttlePurchaseExpense,
    shuttleFundBeforePurchases,
    publicFundBalance,
    totalShuttlesUsed,
    totalShuttleUsageCost: Math.round(totalShuttleUsageCost),
    avgShuttlesPerSession:
      db.sessions.length > 0
        ? Number((totalShuttlesUsed / db.sessions.length).toFixed(1))
        : 0,
  };
}
