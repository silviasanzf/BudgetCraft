import { store, saveData, uid, getCurrentMonthStr } from '../core/state.js';

/* ------------------------------------------------------------------ *
 *  MODÈLE « ENVELOPPES »
 *
 *  Argent sur le compte      = solde de départ + toutes les entrées − toutes les sorties (jusqu'au mois affiché)
 *  Dans les enveloppes       = somme des soldes positifs des enveloppes
 *  À RÉPARTIR                = argent sur le compte − dans les enveloppes
 *
 *  - Mettre de l'argent dans une enveloppe (« allocation ») le sort de « À répartir ».
 *  - Une dépense rangée dans une enveloppe vide l'enveloppe, pas « À répartir ».
 *  - Enveloppe avec report (provisions) : son solde se cumule de mois en mois, automatiquement.
 *  - Enveloppe sans report : le solde repart de 0 chaque mois (le reste retourne dans « À répartir »).
 * ------------------------------------------------------------------ */

export const round2 = n => Math.round((Number(n) + Number.EPSILON) * 100) / 100;

export function formatEuro(n) {
    const v = round2(n);
    return `${v.toFixed(2).replace('.', ',')} €`;
}

export function txMonth(t) {
    return t.month || (t.date || '').slice(0, 7);
}

export function todayISO() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// Date proposée pour une opération du mois affiché : aujourd'hui si c'est le mois en cours, sinon le 1er.
export function defaultDateForMonth(monthStr) {
    return monthStr === getCurrentMonthStr() ? todayISO() : `${monthStr}-01`;
}

export function getEnvelopeMetrics(env, monthStr) {
    let opening = 0;
    let allocated = 0;
    let spent = 0;

    for (const t of store.transactions) {
        const tm = txMonth(t);
        if (!tm || tm > monthStr) continue;

        let al = 0;
        let sp = 0;
        if (t.type === 'expense' && t.envelopeId === env.id) sp = t.amount;
        else if (t.type === 'allocation' && t.envelopeId === env.id) al = t.amount;
        else if (t.type === 'transfer') {
            if (t.fromEnvelopeId === env.id) al -= t.amount;
            if (t.toEnvelopeId === env.id) al += t.amount;
        }

        if (tm === monthStr) {
            allocated += al;
            spent += sp;
        } else if (env.rollover) {
            opening += al - sp;
        }
    }

    const remaining = opening + allocated - spent;
    const target = Number(env.budget) || 0;
    return {
        opening: round2(opening),
        allocated: round2(allocated),
        spent: round2(spent),
        remaining: round2(remaining),
        available: round2(opening + allocated),
        target,
        toFund: round2(Math.max(0, target - allocated))
    };
}

export function getPoolMetrics(monthStr) {
    let cash = Number(store.startingBalance) || 0;
    let monthIncome = 0;
    let monthExpense = 0;

    for (const t of store.transactions) {
        const tm = txMonth(t);
        if (!tm || tm > monthStr) continue;
        if (t.type === 'income') {
            cash += t.amount;
            if (tm === monthStr) monthIncome += t.amount;
        } else if (t.type === 'expense') {
            cash -= t.amount;
            if (tm === monthStr) monthExpense += t.amount;
        }
    }

    // Une enveloppe en négatif (dépassement) ne « réserve » rien : la dépense a déjà été prise sur l'argent libre.
    let earmarked = 0;
    store.envelopes.forEach(env => {
        earmarked += Math.max(0, getEnvelopeMetrics(env, monthStr).remaining);
    });

    return {
        cash: round2(cash),
        earmarked: round2(earmarked),
        toAllocate: round2(cash - earmarked),
        monthIncome: round2(monthIncome),
        monthExpense: round2(monthExpense)
    };
}

/* ------------------------------------------------------------------ *
 *  Aide à la catégorisation (mémorise vos choix + mots-clés)
 * ------------------------------------------------------------------ */

function norm(str) {
    return String(str || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
}

export function merchantKey(desc) {
    return norm(desc).replace(/[^a-z\s]/g, ' ').split(/\s+/).filter(Boolean).slice(0, 2).join(' ');
}

const KEYWORD_RULES = [
    { keys: ['carrefour', 'lidl', 'leclerc', 'auchan', 'intermarche', 'monoprix', 'franprix', 'picard', 'biocoop', 'aldi', 'grand frais', 'super u', 'cora', 'casino', 'naturalia', 'boulangerie', 'marche', 'superette', 'courses'], envelopes: ['course', 'alimentation', 'alimentaire', 'nourriture'] },
    { keys: ['sncf', 'tbm', 'uber', 'essence', 'carburant', 'peage', 'esso', 'ratp', 'blablacar', 'parking'], envelopes: ['deplacement', 'transport', 'carburant'] },
    { keys: ['cinema', 'netflix', 'spotify', 'prime video', 'fnac', 'livre', 'piscine', 'sport', 'musee', 'theatre', 'spectacle'], envelopes: ['culture', 'loisir', 'sport'] },
    { keys: ['restaurant', 'resto', 'cafe', 'mcdo', 'burger', 'kebab', 'pizz', 'sushi', 'coiffeur'], envelopes: ['resto', 'soin'] },
    { keys: ['leroy merlin', 'castorama', 'ikea', 'bricorama', 'brico', 'action', 'decathlon', 'amazon', 'cdiscount', 'papeterie'], envelopes: ['materiel', 'fourniture', 'brico'] },
    { keys: ['pharmacie', 'medecin', 'dentiste', 'optique', 'osteo', 'kine'], envelopes: ['sante', 'medical'] },
    { keys: ['loyer', 'edf', 'engie', 'eau', 'fibre', 'internet', 'free', 'orange', 'sfr', 'bouygues', 'assurance'], envelopes: ['fixe', 'loyer', 'charge'] }
];

export function suggestEnvelopeId(desc) {
    const key = merchantKey(desc);
    if (key && store.merchantRules && store.merchantRules[key]) {
        const known = store.envelopes.find(e => e.id === store.merchantRules[key]);
        if (known) return known.id;
    }
    const d = norm(desc);
    if (!d.trim()) return null;
    for (const rule of KEYWORD_RULES) {
        if (rule.keys.some(k => d.includes(k))) {
            const found = store.envelopes.find(e => rule.envelopes.some(n => norm(e.name).includes(n)));
            if (found) return found.id;
        }
    }
    return null;
}

function learnMerchant(desc, envId) {
    const key = merchantKey(desc);
    if (!key || key.length < 3 || !envId) return;
    if (!store.merchantRules) store.merchantRules = {};
    store.merchantRules[key] = envId;
}

/* ------------------------------------------------------------------ *
 *  Transactions
 * ------------------------------------------------------------------ */

export function openTransactionModal(prefillAmount = null, prefillDesc = '', opts = {}) {
    const { date = null, envelopeId = null, type = 'expense', notice = '' } = opts || {};
    document.getElementById('tx-modal-title').textContent = 'Nouvelle Transaction';
    document.getElementById('tx-edit-id').value = '';
    document.getElementById('tx-type').value = type;
    document.getElementById('tx-date').value = date || defaultDateForMonth(store.currentMonth);
    document.getElementById('tx-desc').value = prefillDesc || '';
    document.getElementById('tx-amount').value = prefillAmount ? Number(prefillAmount).toFixed(2) : '';
    const noticeEl = document.getElementById('tx-notice');
    noticeEl.textContent = notice;
    noticeEl.classList.toggle('hidden', !notice);
    toggleEnvelopeField();
    if (envelopeId) document.getElementById('tx-envelope').value = envelopeId;
    else autoMatchEnvelope();
    document.getElementById('modal-transaction').classList.remove('hidden');
    setTimeout(() => {
        const target = prefillAmount ? document.getElementById('tx-desc') : document.getElementById('tx-amount');
        if (target) target.focus();
    }, 50);
}

export function editTransaction(id) {
    const tx = store.transactions.find(t => t.id === id);
    if (!tx || tx.type === 'transfer') return;
    document.getElementById('tx-modal-title').textContent = 'Modifier la Transaction';
    document.getElementById('tx-edit-id').value = tx.id;
    document.getElementById('tx-type').value = tx.type;
    document.getElementById('tx-date').value = tx.date;
    document.getElementById('tx-desc').value = tx.desc;
    document.getElementById('tx-amount').value = tx.amount;
    document.getElementById('tx-notice').classList.add('hidden');
    toggleEnvelopeField();
    if (tx.envelopeId) document.getElementById('tx-envelope').value = tx.envelopeId;
    document.getElementById('modal-transaction').classList.remove('hidden');
}

export function closeTransactionModal() {
    document.getElementById('modal-transaction').classList.add('hidden');
}

export function toggleEnvelopeField() {
    const type = document.getElementById('tx-type').value;
    document.getElementById('tx-envelope-wrapper').classList.toggle('hidden', type === 'income');
}

export function autoMatchEnvelope() {
    const type = document.getElementById('tx-type').value;
    if (type !== 'expense') return;
    const id = suggestEnvelopeId(document.getElementById('tx-desc').value);
    if (id) document.getElementById('tx-envelope').value = id;
}

export function saveTransaction(e) {
    e.preventDefault();
    const editId = document.getElementById('tx-edit-id').value;
    const type = document.getElementById('tx-type').value;
    const date = document.getElementById('tx-date').value;
    const desc = document.getElementById('tx-desc').value.trim();
    const amount = parseFloat(document.getElementById('tx-amount').value);
    if (!date || !desc || isNaN(amount) || amount <= 0) return;

    const envId = type === 'income' ? null : document.getElementById('tx-envelope').value;
    const envObj = store.envelopes.find(env => env.id === envId);

    const payload = {
        id: editId || uid(),
        type,
        date,
        month: date.slice(0, 7),
        desc,
        amount: round2(amount),
        envelopeId: envObj ? envObj.id : null,
        envelopeName: envObj ? envObj.name : ''
    };

    if (type === 'expense' && envObj) learnMerchant(desc, envObj.id);

    if (editId) {
        store.transactions = store.transactions.map(t => t.id === editId ? { ...t, ...payload } : t);
    } else {
        store.transactions.push(payload);
    }

    // Si la dépense est datée d'un autre mois, on s'y rend pour que la saisie reste visible
    if (payload.month !== store.currentMonth) store.currentMonth = payload.month;

    closeTransactionModal();
    saveData();
}

export function deleteTransaction(id) {
    store.transactions = store.transactions.filter(t => t.id !== id);
    saveData();
}

/* ------------------------------------------------------------------ *
 *  Mettre / retirer de l'argent dans une enveloppe
 * ------------------------------------------------------------------ */

export function makeAllocation(env, amount, monthStr) {
    return {
        id: uid(),
        type: 'allocation',
        date: defaultDateForMonth(monthStr),
        month: monthStr,
        desc: amount >= 0 ? 'Mise en enveloppe' : "Retrait d'enveloppe",
        amount: round2(amount),
        envelopeId: env.id,
        envelopeName: env.name
    };
}

export function openAllocateModal(envId = null, mode = 'add') {
    const m = store.currentMonth;
    const select = document.getElementById('alloc-env');
    select.innerHTML = store.envelopes.map(env => {
        const { remaining } = getEnvelopeMetrics(env, m);
        return `<option value="${env.id}">${env.name.replace(/</g, '&lt;')} (${formatEuro(remaining)})</option>`;
    }).join('');
    if (envId) select.value = envId;
    document.getElementById('alloc-mode').value = mode;
    document.getElementById('alloc-title').textContent = mode === 'remove' ? "Retirer de l'argent d'une enveloppe" : 'Mettre de l\'argent dans une enveloppe';
    document.getElementById('alloc-submit').textContent = mode === 'remove' ? 'Retirer' : 'Mettre dans l\'enveloppe';
    updateAllocateHint();
    document.getElementById('modal-allocate').classList.remove('hidden');
    setTimeout(() => document.getElementById('alloc-amount').focus(), 50);
}

export function updateAllocateHint() {
    const m = store.currentMonth;
    const env = store.envelopes.find(e => e.id === document.getElementById('alloc-env').value);
    const mode = document.getElementById('alloc-mode').value;
    const pool = getPoolMetrics(m).toAllocate;
    const amountEl = document.getElementById('alloc-amount');
    const hint = document.getElementById('alloc-hint');
    if (!env) return;
    const metrics = getEnvelopeMetrics(env, m);
    if (mode === 'add') {
        amountEl.value = metrics.toFund > 0 ? metrics.toFund.toFixed(2) : '';
        hint.textContent = `À répartir : ${formatEuro(pool)} · Objectif du mois : ${formatEuro(metrics.target)} (déjà mis : ${formatEuro(metrics.allocated)})`;
    } else {
        amountEl.value = metrics.remaining > 0 ? metrics.remaining.toFixed(2) : '';
        hint.textContent = `Dans l'enveloppe : ${formatEuro(metrics.remaining)} — l'argent retiré retourne dans « À répartir ».`;
    }
}

export function closeAllocateModal() {
    document.getElementById('modal-allocate').classList.add('hidden');
}

export function saveAllocation(e) {
    e.preventDefault();
    const m = store.currentMonth;
    const env = store.envelopes.find(x => x.id === document.getElementById('alloc-env').value);
    const mode = document.getElementById('alloc-mode').value;
    const amount = parseFloat(document.getElementById('alloc-amount').value);
    if (!env || isNaN(amount) || amount <= 0) return;

    if (mode === 'add') {
        const pool = getPoolMetrics(m).toAllocate;
        if (amount > pool + 0.005) {
            const ok = confirm(`Vous n'avez que ${formatEuro(pool)} à répartir : cela le passera à ${formatEuro(pool - amount)}.\nContinuer quand même ?`);
            if (!ok) return;
        }
        store.transactions.push(makeAllocation(env, amount, m));
    } else {
        const { remaining } = getEnvelopeMetrics(env, m);
        if (amount > remaining + 0.005) {
            alert(`Cette enveloppe ne contient que ${formatEuro(remaining)}.`);
            return;
        }
        store.transactions.push(makeAllocation(env, -amount, m));
    }
    closeAllocateModal();
    saveData();
}

// Met dans chaque enveloppe ce qui manque pour atteindre son objectif du mois
export function fillEnvelopes() {
    const m = store.currentMonth;
    const plan = store.envelopes
        .map(env => ({ env, need: getEnvelopeMetrics(env, m).toFund }))
        .filter(p => p.need > 0.004);
    if (!plan.length) {
        alert('Toutes les enveloppes ont déjà atteint leur objectif de ce mois.');
        return;
    }
    const total = round2(plan.reduce((s, p) => s + p.need, 0));
    const pool = getPoolMetrics(m).toAllocate;
    let msg = `Remplir ${plan.length} enveloppe(s) pour ${formatEuro(total)} ?\nÀ répartir actuellement : ${formatEuro(pool)}.`;
    if (total > pool + 0.005) {
        msg += `\n\n⚠ Il manque ${formatEuro(total - pool)} : « À répartir » passera en négatif (vous prévoyez plus que ce que vous avez).`;
    }
    if (!confirm(msg)) return;
    plan.forEach(p => store.transactions.push(makeAllocation(p.env, p.need, m)));
    saveData();
}

// Aligne le solde de départ pour que « argent sur le compte » corresponde à votre solde bancaire réel
export function reconcileBalance() {
    const m = store.currentMonth;
    const { cash } = getPoolMetrics(m);
    const raw = prompt(`Quel est le solde réel de votre compte aujourd'hui (en €) ?\n(Actuellement dans l'appli : ${formatEuro(cash)})`);
    if (raw === null) return;
    const typed = parseFloat(String(raw).replace(/\s/g, '').replace(',', '.'));
    if (isNaN(typed)) {
        alert('Montant non reconnu.');
        return;
    }
    store.startingBalance = round2((Number(store.startingBalance) || 0) + (typed - cash));
    saveData();
}

/* ------------------------------------------------------------------ *
 *  Enveloppes
 * ------------------------------------------------------------------ */

export function openEnvelopeModal() {
    document.getElementById('env-modal-title').textContent = 'Créer une Enveloppe';
    document.getElementById('env-edit-id').value = '';
    document.getElementById('env-name').value = '';
    document.getElementById('env-budget').value = '';
    document.getElementById('env-rollover').checked = false;
    document.getElementById('modal-envelope').classList.remove('hidden');
}

export function editEnvelope(id) {
    const env = store.envelopes.find(e => e.id === id);
    if (!env) return;
    document.getElementById('env-modal-title').textContent = 'Modifier l\'Enveloppe';
    document.getElementById('env-edit-id').value = env.id;
    document.getElementById('env-name').value = env.name;
    document.getElementById('env-budget').value = env.budget;
    document.getElementById('env-rollover').checked = Boolean(env.rollover);
    document.getElementById('modal-envelope').classList.remove('hidden');
}

export function closeEnvelopeModal() {
    document.getElementById('modal-envelope').classList.add('hidden');
}

export function saveEnvelope(e) {
    e.preventDefault();
    const editId = document.getElementById('env-edit-id').value;
    const name = document.getElementById('env-name').value.trim();
    const budget = parseFloat(document.getElementById('env-budget').value);
    const rollover = document.getElementById('env-rollover').checked;
    if (!name || isNaN(budget) || budget < 0) return;

    if (editId) {
        store.envelopes = store.envelopes.map(env => env.id === editId ? { ...env, name, budget, rollover } : env);
    } else {
        store.envelopes.push({ id: uid(), name, budget, rollover });
    }

    closeEnvelopeModal();
    saveData();
}

export function deleteEnvelope(id) {
    if (store.envelopes.length <= 1) {
        alert("Gardez au moins une enveloppe active.");
        return;
    }
    const { remaining } = getEnvelopeMetrics(store.envelopes.find(e => e.id === id) || { id }, store.currentMonth);
    const extra = remaining > 0.005 ? `\n\nElle contient ${formatEuro(remaining)} : cet argent retournera dans « À répartir ».` : '';
    if (confirm(`Supprimer cette enveloppe ?${extra}`)) {
        store.envelopes = store.envelopes.filter(e => e.id !== id);
        saveData();
    }
}

export function applyWizard503020() {
    const val = parseFloat(document.getElementById('wizard-income').value);
    if (isNaN(val) || val <= 0) {
        alert("Veuillez saisir un revenu mensuel valide.");
        return;
    }
    if (store.transactions.length && !confirm('Cela remplace vos enveloppes actuelles (vos transactions restent mais ne seront plus rattachées aux enveloppes). Continuer ?')) return;
    store.envelopes = [
        { id: uid(), name: 'Besoins (50%)', budget: Math.round(val * 0.5), rollover: false },
        { id: uid(), name: 'Envies (30%)', budget: Math.round(val * 0.3), rollover: false },
        { id: uid(), name: 'Épargne & Provisions (20%)', budget: Math.round(val * 0.2), rollover: true }
    ];
    saveData();
}

// Enveloppes reprises de l'Excel « Budget 2026 » : charges fixes, dépenses courantes, et provisions (objectif annuel ÷ 12)
export const EXCEL_TEMPLATE = [
    { name: 'Charges fixes (loyer, énergie, crédit, box, tél.)', budget: 1126, rollover: false },
    { name: 'Courses alimentaires', budget: 360, rollover: false },
    { name: 'Culture, sport & loisirs', budget: 70, rollover: false },
    { name: 'Matériel & fournitures', budget: 80, rollover: false },
    { name: 'Déplacements', budget: 30, rollover: false },
    { name: 'Restos & soins', budget: 30, rollover: false },
    { name: 'Argent de poche & clubs', budget: 20, rollover: false },
    { name: 'Autre / exceptionnel', budget: 35, rollover: false },
    { name: 'Provision – Assurances logement', budget: 19.6, rollover: true },
    { name: 'Provision – Charges & impôts appart', budget: 150, rollover: true },
    { name: 'Provision – Colo', budget: 125, rollover: true },
    { name: 'Provision – Cantine', budget: 57.08, rollover: true },
    { name: 'Provision – Conservatoire / gym', budget: 50, rollover: true },
    { name: 'Provision – Renouvellement matériel', budget: 58.33, rollover: true },
    { name: 'Provision – Santé', budget: 10, rollover: true },
    { name: 'Provision – ARES', budget: 41.67, rollover: true },
    { name: 'Provision – Vêtements Vio', budget: 41.67, rollover: true },
    { name: 'Provision – Vêtements Sil', budget: 41.67, rollover: true },
    { name: 'Provision – Vacances & loisirs', budget: 166.67, rollover: true },
    { name: 'Provision – Cadeaux', budget: 75, rollover: true },
    { name: 'Provision – Autre / impôt', budget: 66.67, rollover: true },
    { name: 'Épargne long terme', budget: 500, rollover: true }
];

export function loadExcelTemplate() {
    const total = EXCEL_TEMPLATE.reduce((s, e) => s + e.budget, 0);
    const warn = store.transactions.length
        ? '\n\nVos transactions déjà saisies restent, mais ne seront plus rattachées aux anciennes enveloppes.'
        : '';
    if (!confirm(`Remplacer vos enveloppes par le modèle de votre Excel (${EXCEL_TEMPLATE.length} enveloppes, ${formatEuro(total)} par mois) ?${warn}`)) return;
    store.envelopes = EXCEL_TEMPLATE.map(e => ({ id: uid(), ...e }));
    saveData();
}

/* ------------------------------------------------------------------ *
 *  Virements entre enveloppes
 * ------------------------------------------------------------------ */

export function openTransferModal() {
    document.getElementById('tr-amount').value = '';
    document.getElementById('modal-transfer').classList.remove('hidden');
}

export function closeTransferModal() {
    document.getElementById('modal-transfer').classList.add('hidden');
}

export function saveTransfer(e) {
    e.preventDefault();
    const fromId = document.getElementById('tr-from').value;
    const toId = document.getElementById('tr-to').value;
    const amount = parseFloat(document.getElementById('tr-amount').value);
    if (!fromId || !toId || fromId === toId) {
        alert("Choisissez deux enveloppes différentes.");
        return;
    }
    if (isNaN(amount) || amount <= 0) return;

    const fromEnv = store.envelopes.find(env => env.id === fromId);
    const toEnv = store.envelopes.find(env => env.id === toId);
    const m = store.currentMonth;

    store.transactions.push({
        id: uid(),
        type: 'transfer',
        date: defaultDateForMonth(m),
        month: m,
        desc: `Virement ${fromEnv ? fromEnv.name : ''} → ${toEnv ? toEnv.name : ''}`,
        amount: round2(amount),
        fromEnvelopeId: fromId,
        toEnvelopeId: toId,
        fromName: fromEnv ? fromEnv.name : '',
        toName: toEnv ? toEnv.name : ''
    });

    closeTransferModal();
    saveData();
}

/* ------------------------------------------------------------------ *
 *  Récurrentes & charges annuelles
 * ------------------------------------------------------------------ */

export function openRecurringModal() {
    document.getElementById('rec-type').value = 'expense';
    document.getElementById('rec-desc').value = '';
    document.getElementById('rec-amount').value = '';
    document.getElementById('modal-recurring').classList.remove('hidden');
}

export function closeRecurringModal() {
    document.getElementById('modal-recurring').classList.add('hidden');
}

export function saveRecurring(e) {
    e.preventDefault();
    const type = document.getElementById('rec-type').value;
    const desc = document.getElementById('rec-desc').value.trim();
    const amount = parseFloat(document.getElementById('rec-amount').value);
    const envId = document.getElementById('rec-envelope').value;
    const env = store.envelopes.find(item => item.id === envId);
    if (!desc || isNaN(amount) || amount <= 0) return;

    store.recurring.push({
        id: uid(),
        type,
        desc,
        amount: round2(amount),
        envelopeId: type === 'expense' && env ? env.id : null,
        envelopeName: type === 'expense' && env ? env.name : ''
    });

    closeRecurringModal();
    saveData();
}

export function deleteRecurring(id) {
    store.recurring = store.recurring.filter(r => r.id !== id);
    saveData();
}

export function applyRecurringForCurrentMonth() {
    if (!store.recurring.length) {
        alert("Aucune transaction récurrente à appliquer.");
        return;
    }
    const m = store.currentMonth;
    let count = 0;
    store.recurring.forEach(r => {
        const alreadyExists = store.transactions.some(t =>
            txMonth(t) === m &&
            t.source === 'recurring' &&
            t.recurringId === r.id
        );
        if (!alreadyExists) {
            store.transactions.push({
                id: uid(),
                type: r.type,
                date: `${m}-01`,
                month: m,
                desc: r.desc,
                amount: r.amount,
                envelopeId: r.envelopeId,
                envelopeName: r.envelopeName,
                source: 'recurring',
                recurringId: r.id
            });
            count++;
        }
    });
    saveData();
    alert(`${count} transaction(s) récurrente(s) appliquée(s) au mois ${m}.`);
}

export function openAnnualModal() {
    document.getElementById('ann-name').value = '';
    document.getElementById('ann-amount').value = '';
    document.getElementById('modal-annual').classList.remove('hidden');
}

export function closeAnnualModal() {
    document.getElementById('modal-annual').classList.add('hidden');
}

export function saveAnnual(e) {
    e.preventDefault();
    const name = document.getElementById('ann-name').value.trim();
    const amount = parseFloat(document.getElementById('ann-amount').value);
    if (!name || isNaN(amount) || amount <= 0) return;

    store.annual.push({
        id: uid(),
        name,
        amount: round2(amount)
    });

    closeAnnualModal();
    saveData();
}

export function deleteAnnual(id) {
    store.annual = store.annual.filter(item => item.id !== id);
    saveData();
}

export function createEnvelopeFromAnnual(id) {
    const item = store.annual.find(a => a.id === id);
    if (!item) return;
    const monthlyBudget = round2(item.amount / 12);
    store.envelopes.push({
        id: uid(),
        name: `Provision ${item.name}`,
        budget: monthlyBudget,
        rollover: true
    });
    saveData();
    alert(`Enveloppe "Provision ${item.name}" (${monthlyBudget.toFixed(2)} €/mois) créée.`);
}
