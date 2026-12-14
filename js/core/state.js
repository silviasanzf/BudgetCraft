export const STORAGE_KEY = 'budget_craft_v4';

export const DRIVE_CONFIG = {
    clientId: '1096822418848-78npjhopqd9258m30876oi690i7hd9as.apps.googleusercontent.com',
    scope: 'https://www.googleapis.com/auth/drive.file',
    fileName: 'budgetcraft_db.json'
};

export function getCurrentMonthStr() {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

let uidCounter = 0;
export function uid() {
    uidCounter += 1;
    return `${Date.now().toString(36)}${uidCounter.toString(36)}${Math.random().toString(36).slice(2, 5)}`;
}

export function escapeHtml(str) {
    return String(str || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

export function createDefaultStore() {
    return {
        updatedAt: 0,
        currentMonth: getCurrentMonthStr(),
        startingBalance: 0,
        merchantRules: {},
        envelopes: [
            { id: '1', name: 'Alimentation & Courses', budget: 400, rollover: false },
            { id: '2', name: 'Loyer & Charges', budget: 850, rollover: false },
            { id: '3', name: 'Transport & Carburant', budget: 150, rollover: false },
            { id: '4', name: 'Loisirs & Vacances', budget: 200, rollover: true }
        ],
        monthAdjustments: {},
        transactions: [],
        recurring: [],
        annual: [],
        rentalDefaults: {
            tenantName: 'Jean Dupont',
            tenantAddress: '12 Rue de la Paix, Paris',
            depositAmount: 750,
            propertyPrice: 180000,
            leaseStart: '2024-01-01',
            insuranceDate: '2025-01-15',
            boilerDate: '2025-09-10',
            rent: 700,
            chargesProvision: 50,
            capital: 420,
            interest: 180,
            loanInsurance: 25,
            pno: 15,
            agencyFee: 160,
            propertyTax: 840,
            monthlyTax: 60
        },
        rentalSchedule: {},
        rentalMonths: {},
        rentalWorks: [],
        salaryDefaults: {
            netPay: 2200,
            taxableIncome: 2450,
            mutuelle: 45,
            transportRefund: 55,
            mealContribution: 0,
            otherDeductions: 0,
            pas: 140,
            expenseEnvelopeId: '1'
        },
        salaryMonths: {},
        taxNotices: []
    };
}

export function normalizeStore(raw) {
    const def = createDefaultStore();
    if (!raw || typeof raw !== 'object') return def;
    return {
        updatedAt: Number(raw.updatedAt) || 0,
        currentMonth: raw.currentMonth || getCurrentMonthStr(),
        startingBalance: Number(raw.startingBalance) || 0,
        merchantRules: raw.merchantRules && typeof raw.merchantRules === 'object' ? raw.merchantRules : {},
        envelopes: Array.isArray(raw.envelopes) && raw.envelopes.length ? raw.envelopes : def.envelopes,
        monthAdjustments: raw.monthAdjustments && typeof raw.monthAdjustments === 'object' ? raw.monthAdjustments : {},
        transactions: Array.isArray(raw.transactions) ? raw.transactions : [],
        recurring: Array.isArray(raw.recurring) ? raw.recurring : [],
        annual: Array.isArray(raw.annual) ? raw.annual : [],
        rentalDefaults: { ...def.rentalDefaults, ...(raw.rentalDefaults || {}) },
        rentalSchedule: raw.rentalSchedule && typeof raw.rentalSchedule === 'object' ? raw.rentalSchedule : {},
        rentalMonths: raw.rentalMonths && typeof raw.rentalMonths === 'object' ? raw.rentalMonths : {},
        rentalWorks: Array.isArray(raw.rentalWorks) ? raw.rentalWorks : [],
        salaryDefaults: { ...def.salaryDefaults, ...(raw.salaryDefaults || {}) },
        salaryMonths: raw.salaryMonths && typeof raw.salaryMonths === 'object' ? raw.salaryMonths : {},
        taxNotices: Array.isArray(raw.taxNotices) ? raw.taxNotices : []
    };
}

export let store = normalizeStore(JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null'));

export function replaceStore(newStore) {
    store = normalizeStore(newStore);
}

let renderCallback = null;
let driveSyncCallback = null;

export function registerRenderCallback(fn) {
    renderCallback = fn;
}

export function registerDriveSyncCallback(fn) {
    driveSyncCallback = fn;
}

export function saveData(options = {}) {
    const { skipDriveSync = false, touchTimestamp = true } = options;
    if (touchTimestamp) {
        store.updatedAt = Date.now();
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
    if (renderCallback) renderCallback();
    if (!skipDriveSync && driveSyncCallback) {
        driveSyncCallback();
    }
}
