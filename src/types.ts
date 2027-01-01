export type PlanType = 'quarterly' | 'monthly' | 'dropin';

export interface CourtConfig {
  hourlyRate: number;
  hoursPerSession: number;
  defaultCourts: number;
  playersPerCourt: number;
}

export interface PlansConfig {
  quarterly: {
    label: string;
    months: number;
    sessionsPerMonth: number;
    price: number;
    maxLeaves: number;
  };
  monthly: {
    label: string;
    months: number;
    sessionsPerMonth: number;
    price: number;
    maxLeaves: number;
  };
  dropin: {
    label: string;
    price: number;
  };
}

export interface OneHourPricingConfig {
  enabled: boolean;
  court: CourtConfig;
  plans: PlansConfig;
}

export interface ClubSettings {
  clubName: string;
  location: string;
  playDayOfWeek: number;
  playTime: string;
  messageBoardEnabled?: boolean;
  court: CourtConfig;
  plans: PlansConfig;
  oneHourPricing: OneHourPricingConfig;
}

export interface PlanMetrics {
  singleCourtFee: number;
  defaultTotalCourtFee: number;
  courtSharePerPerson: number;
  quarterly: {
    label: string;
    months: number;
    sessionsPerMonth: number;
    price: number;
    maxLeaves: number;
    totalSessions: number;
    baseCourtTotal: number;
    perSessionPrice: number;
    estimatedSurplus: number;
  };
  monthly: {
    label: string;
    months: number;
    sessionsPerMonth: number;
    price: number;
    maxLeaves: number;
    totalSessions: number;
    baseCourtTotal: number;
    perSessionPrice: number;
    estimatedSurplus: number;
  };
  dropin: {
    label: string;
    price: number;
    perSessionPrice: number;
    estimatedSurplus: number;
  };
}

export interface Member {
  id: string;
  username?: string;
  name: string;
  planType: PlanType;
  phoneOrNote: string;
  active: boolean;
  cycleStartDate: string | null;
  cycleSessions: number;
  cycleMaxLeaves: number;
  paidCurrentCycle: boolean;
  lastPaidDate: string | null;
  createdAt: string;
  cycleLeavesCount: number;
  extendedWeeks: number;
  originalNextPaymentDate: string | null;
  nextPaymentDate: string | null;
  remainingLeavesQuota: number;
}

export interface LeaveRecord {
  id: string;
  memberId: string;
  memberName: string;
  planType: PlanType;
  sessionDate: string;
  cycleStartDate: string | null;
  reason: string;
  extendsCycle: boolean;
  createdAt: string;
}

export interface ShuttleType {
  id: string;
  name: string;
  brand: string;
  perTube: number;
  tubePrice: number;
  unitPrice: number;
  lowStockAlert: number;
  note: string;
  purchasedQty: number;
  purchasedCost: number;
  usedQty: number;
  usedCost: number;
  currentStock: number;
  currentTubes: number;
  stockValue: number;
  isLowStock: boolean;
}

export interface ShuttlePurchase {
  id: string;
  date: string;
  shuttleTypeId: string;
  tubes: number;
  shuttleCount: number;
  tubePrice: number;
  totalCost: number;
  buyer: string;
  note: string;
}

export interface FeePayment {
  id: string;
  memberId: string;
  memberName: string;
  planType: PlanType;
  amount: number;
  date: string;
  cycleStartDate: string | null;
  sessionsCount: number;
  note: string;
}

export type TimeSlot = 'full' | 'first_hour' | 'second_hour';

export interface Registration {
  id: string;
  memberId: string | null;
  name: string;
  planType: PlanType;
  status: 'attending' | 'leave' | 'absent' | 'cancelled';
  timeSlot?: TimeSlot;
  dropinFee: number;
  dropinPaid: boolean;
  leaveId: string | null;
  note: string;
}

export interface ShuttleUsage {
  id: string;
  shuttleTypeId: string;
  quantity: number;
  unitPriceSnapshot: number;
  note: string;
}

export interface ClubSession {
  id: string;
  date: string;
  title: string;
  courtCount: number;
  courtHourlyRate: number;
  courtHours: number;
  courtFee: number;
  courtPaid: boolean;
  courtNote: string;
  notes: string;
  registrations: Registration[];
  shuttleUsage: ShuttleUsage[];
}

export interface ExtraTransaction {
  id: string;
  date: string;
  type: 'income' | 'expense';
  category: 'court' | 'shuttle' | 'fee' | 'other';
  amount: number;
  description: string;
}

export interface BoardMessage {
  id: string;
  authorName: string;
  isAnonymous: boolean;
  adminOnly: boolean;
  content: string;
  memberId: string | null;
  adminReply?: string;
  repliedAt?: string | null;
  createdAt: string;
}

export interface FinancialSummary {
  membershipIncome: number;
  dropinIncomePaid: number;
  dropinIncomePending: number;
  extraIncome: number;
  extraExpense: number;
  totalIncome: number;
  totalCourtFees: number;
  paidCourtFees: number;
  unpaidCourtFees: number;
  shuttlePurchaseExpense: number;
  shuttleFundBeforePurchases: number;
  publicFundBalance: number;
  totalShuttlesUsed: number;
  totalShuttleUsageCost: number;
  avgShuttlesPerSession: number;
}

export interface AppState {
  isAdmin: boolean;
  currentMember: Member | null;
  nearestWednesday: string;
  settings: ClubSettings;
  planMetrics: PlanMetrics;
  oneHourMetrics: PlanMetrics | null;
  members: Member[];
  leaves: LeaveRecord[];
  shuttleTypes: ShuttleType[];
  shuttlePurchases: ShuttlePurchase[];
  feePayments: FeePayment[];
  sessions: ClubSession[];
  extraTransactions: ExtraTransaction[];
  messages: BoardMessage[];
  financials: FinancialSummary | null;
}

export type TabKey =
  | 'wednesday'
  | 'dashboard'
  | 'shuttles'
  | 'messages'
  | 'members'
  | 'finance'
  | 'settings';
