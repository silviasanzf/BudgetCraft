import { store, saveData } from '../core/state.js';

export function getMonthAdj(monthStr, envId) {
    if (!store.monthAdjustments[monthStr]) store.monthAdjustments[monthStr] = {};
    if (!store.monthAdjustments[monthStr][envId]) {
        store.monthAdjustments[monthStr][envId] = { extraBudget: 0, rolloverIn: 0 };
    }
    return store.monthAdjustments[monthStr][envId];
}

export function getEnvelopeMetrics(env, monthStr) {
    const adj = getMonthAdj(monthStr, env.id);
    const monthTxs = store.transactions.filter(t => (t.month || t.date.slice(0, 7)) === monthStr);

    let extraAllocated = 0;
    let spent = 0;

    monthTxs.forEach(t => {
        if (t.type === 'expense' && t.envelopeId === env.id) {
            spent += t.amount;
        } else if (t.type === 'allocation' && t.envelopeId === env.id) {
            extraAllocated += t.amount;
        } else if (t.type === 'transfer') {
            if (t.fromEnvelopeId === env.id) spent += t.amount;
            if (t.toEnvelopeId === env.id) spent -= t.amount;
        }
    });

    const allocated = env.budget + (adj.extraBudget || 0) + (adj.rolloverIn || 0) + extraAllocated;
    const remaining = allocated - spent;
    return { allocated, spent, remaining };
}

export function rolloverToNextMonth() {
    const currentM = store.currentMonth;
    const [y, m] = currentM.split('-').map(Number);
    const nextDate = new Date(y, m, 1);
    const nextM = `${nextDate.getFullYear()}-${String(nextDate.getMonth() + 1).padStart(2, '0')}`;

    store.envelopes.forEach(env => {
        const { remaining } = getEnvelopeMetrics(env, currentM);
        const nextAdj = getMonthAdj(nextM, env.id);
        nextAdj.rolloverIn = env.rollover ? Number(remaining.toFixed(2)) : 0;
    });

    store.currentMonth = nextM;
    saveData();
    alert(`Passage au mois ${nextM} effectué.`);
}

export function openTransactionModal(prefillAmount = null, prefillDesc = '') {
    document.getElementById('tx-modal-title').textContent = 'Nouvelle Transaction';
    document.getElementById('tx-edit-id').value = '';
    document.getElementById('tx-type').value = 'expense';
    document.getElementById('tx-date').value = `${store.currentMonth}-01`;
    document.getElementById('tx-desc').value = prefillDesc || '';
    document.getElementById('tx-amount').value = prefillAmount ? Number(prefillAmount).toFixed(2) : '';
    toggleEnvelopeField();
    autoMatchEnvelope();
    document.getElementById('modal-transaction').classList.remove('hidden');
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
    const desc = document.getElementById('tx-desc').value.toLowerCase();
    const select = document.getElementById('tx-envelope');
    const rules = [
        { keys: ['carrefour', 'lidl', 'leclerc', 'auchan', 'intermarche', 'courses', 'boulangerie'], match: 'alimentation' },
        { keys: ['total', 'esso', 'sncf', 'uber', 'essence', 'carburant', 'peage'], match: 'transport' },
        { keys: ['loyer', 'edf', 'engie', 'eau', 'fibre', 'internet'], match: 'loyer' },
        { keys: ['cinema', 'restaurant', 'bar', 'netflix', 'spotify', 'jeu'], match: 'loisirs' }
    ];
    for (const r of rules) {
        if (r.keys.some(k => desc.includes(k))) {
            const found = store.envelopes.find(e => e.name.toLowerCase().includes(r.match));
            if (found) {
                select.value = found.id;
                break;
            }
        }
    }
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
        id: editId || String(Date.now()),
        type,
        date,
        month: date.slice(0, 7),
        desc,
        amount: Number(amount.toFixed(2)),
        envelopeId: envObj ? envObj.id : null,
        envelopeName: envObj ? envObj.name : ''
    };

    if (editId) {
        store.transactions = store.transactions.map(t => t.id === editId ? { ...t, ...payload } : t);
    } else {
        store.transactions.push(payload);
    }

    closeTransactionModal();
    saveData();
}

export function deleteTransaction(id) {
    store.transactions = store.transactions.filter(t => t.id !== id);
    saveData();
}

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
        store.envelopes.push({ id: String(Date.now()), name, budget, rollover });
    }

    closeEnvelopeModal();
    saveData();
}

export function deleteEnvelope(id) {
    if (store.envelopes.length <= 1) {
        alert("Gardez au moins une enveloppe active.");
        return;
    }
    if (confirm("Supprimer cette enveloppe ?")) {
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
    store.envelopes = [
        { id: String(Date.now()), name: 'Besoins (50%)', budget: Math.round(val * 0.5), rollover: false },
        { id: String(Date.now() + 1), name: 'Envies (30%)', budget: Math.round(val * 0.3), rollover: false },
        { id: String(Date.now() + 2), name: 'Épargne & Provisions (20%)', budget: Math.round(val * 0.2), rollover: true }
    ];
    saveData();
}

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
        id: String(Date.now()),
        type: 'transfer',
        date: `${m}-01`,
        month: m,
        desc: `Virement ${fromEnv ? fromEnv.name : ''} → ${toEnv ? toEnv.name : ''}`,
        amount: Number(amount.toFixed(2)),
        fromEnvelopeId: fromId,
        toEnvelopeId: toId,
        fromName: fromEnv ? fromEnv.name : '',
        toName: toEnv ? toEnv.name : ''
    });

    closeTransferModal();
    saveData();
}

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
        id: String(Date.now()),
        type,
        desc,
        amount: Number(amount.toFixed(2)),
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
    store.recurring.forEach((r, idx) => {
        const alreadyExists = store.transactions.some(t =>
            (t.month || t.date.slice(0, 7)) === m &&
            t.source === 'recurring' &&
            t.recurringId === r.id
        );
        if (!alreadyExists) {
            store.transactions.push({
                id: String(Date.now() + idx),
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
        id: String(Date.now()),
        name,
        amount: Number(amount.toFixed(2))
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
    const monthlyBudget = Number((item.amount / 12).toFixed(2));
    store.envelopes.push({
        id: String(Date.now()),
        name: `Provision ${item.name}`,
        budget: monthlyBudget,
        rollover: true
    });
    saveData();
    alert(`Enveloppe "Provision ${item.name}" (${monthlyBudget.toFixed(2)} €/mois) créée.`);
}
