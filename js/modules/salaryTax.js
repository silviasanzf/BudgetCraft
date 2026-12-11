import { store, saveData, escapeHtml, createDefaultStore } from '../core/state.js';

export function getSalaryMonthData(m) {
    if (!store.salaryMonths) store.salaryMonths = {};
    if (!store.salaryDefaults) store.salaryDefaults = createDefaultStore().salaryDefaults;
    if (!store.salaryMonths[m]) {
        store.salaryMonths[m] = { ...store.salaryDefaults };
    }
    return store.salaryMonths[m];
}

export function renderSalaryTaxSection() {
    const m = store.currentMonth;
    const currentYear = m.slice(0, 4);
    const sData = getSalaryMonthData(m);

    document.getElementById('salary-current-month-display').textContent = m;
    document.getElementById('sal-input-net').value = sData.netPay || 0;
    document.getElementById('sal-input-taxable').value = sData.taxableIncome || 0;
    document.getElementById('sal-input-pas').value = sData.pas || 0;
    document.getElementById('sal-input-mutuelle').value = sData.mutuelle || 0;
    document.getElementById('sal-input-other-ded').value = sData.otherDeductions || 0;
    document.getElementById('sal-input-transport').value = sData.transportRefund || 0;
    document.getElementById('sal-input-meal').value = sData.mealContribution || 0;

    const envSelect = document.getElementById('sal-input-envelope');
    envSelect.innerHTML = store.envelopes.map(e => `<option value="${e.id}">${escapeHtml(e.name)}</option>`).join('');
    if (sData.expenseEnvelopeId && store.envelopes.some(e => e.id === sData.expenseEnvelopeId)) {
        envSelect.value = sData.expenseEnvelopeId;
    }

    let yearPas = 0;
    let yearTaxable = 0;
    Object.keys(store.salaryMonths || {}).forEach(mKey => {
        if (mKey.startsWith(currentYear)) {
            const sm = store.salaryMonths[mKey];
            yearPas += (sm.pas || 0);
            yearTaxable += (sm.taxableIncome || 0);
        }
    });

    document.getElementById('sal-kpi-net').textContent = `${(sData.netPay || 0).toFixed(2)} €`;
    document.getElementById('sal-kpi-transport').textContent = `dont ${(sData.transportRefund || 0).toFixed(2)} € transport`;
    document.getElementById('sal-kpi-mutuelle').textContent = `${(sData.mutuelle || 0).toFixed(2)} €`;
    document.getElementById('sal-kpi-pas').textContent = `${(sData.pas || 0).toFixed(2)} €`;
    document.getElementById('sal-kpi-pas-year').textContent = `Cumul ${currentYear} : ${yearPas.toFixed(2)} €`;
    document.getElementById('sal-kpi-taxable-year').textContent = `${yearTaxable.toFixed(2)} €`;
    document.getElementById('sal-kpi-taxable-month').textContent = `Mois : ${(sData.taxableIncome || 0).toFixed(2)} €`;

    const tbody = document.getElementById('tax-notices-table-body');
    const notices = (store.taxNotices || []).slice().sort((a, b) => Number(b.year) - Number(a.year));

    if (notices.length === 0) {
        tbody.innerHTML = `<tr><td colspan="7" class="p-4 text-center text-slate-400">Aucun avis d'imposition enregistré. Ajoutez une année pour suivre votre revenu imposable et l'impôt payé.</td></tr>`;
        return;
    }

    tbody.innerHTML = notices.map(n => {
        const yr = String(n.year);
        let computedTaxableFromPayslips = 0;
        let computedPasFromPayslips = 0;
        Object.keys(store.salaryMonths || {}).forEach(mKey => {
            if (mKey.startsWith(yr)) {
                computedTaxableFromPayslips += (store.salaryMonths[mKey].taxableIncome || 0);
                computedPasFromPayslips += (store.salaryMonths[mKey].pas || 0);
            }
        });

        const pasPaid = (n.pasPaid !== undefined && n.pasPaid !== null && n.pasPaid !== '') ? Number(n.pasPaid) : computedPasFromPayslips;
        const taxDue = Number(n.taxDue || 0);
        const balance = taxDue - pasPaid;

        return `
            <tr>
                <td class="p-3 font-bold text-slate-800">${escapeHtml(yr)}</td>
                <td class="p-3 font-semibold text-indigo-700">${Number(n.taxableIncome || 0).toFixed(2)} €</td>
                <td class="p-3 text-slate-600">${computedTaxableFromPayslips.toFixed(2)} €</td>
                <td class="p-3 font-semibold text-rose-600">${taxDue.toFixed(2)} €</td>
                <td class="p-3 text-emerald-700">${pasPaid.toFixed(2)} €</td>
                <td class="p-3 font-bold ${balance > 0 ? 'text-amber-700' : 'text-emerald-600'}">
                    ${balance > 0 ? `Reste : +${balance.toFixed(2)} €` : `Trop-perçu : ${balance.toFixed(2)} €`}
                </td>
                <td class="p-3 flex gap-2">
                    <button type="button" onclick="editTaxNotice('${escapeHtml(yr)}')" class="text-slate-400 hover:text-indigo-600" title="Modifier">
                        <i class="fa-solid fa-pen"></i>
                    </button>
                    <button type="button" onclick="deleteTaxNotice('${escapeHtml(yr)}')" class="text-slate-400 hover:text-rose-600" title="Supprimer">
                        <i class="fa-solid fa-trash"></i>
                    </button>
                </td>
            </tr>
        `;
    }).join('');
}

export function saveSalaryMonthData() {
    const m = store.currentMonth;
    const sData = getSalaryMonthData(m);
    sData.netPay = parseFloat(document.getElementById('sal-input-net').value) || 0;
    sData.taxableIncome = parseFloat(document.getElementById('sal-input-taxable').value) || 0;
    sData.pas = parseFloat(document.getElementById('sal-input-pas').value) || 0;
    sData.mutuelle = parseFloat(document.getElementById('sal-input-mutuelle').value) || 0;
    sData.otherDeductions = parseFloat(document.getElementById('sal-input-other-ded').value) || 0;
    sData.transportRefund = parseFloat(document.getElementById('sal-input-transport').value) || 0;
    sData.mealContribution = parseFloat(document.getElementById('sal-input-meal').value) || 0;
    sData.expenseEnvelopeId = document.getElementById('sal-input-envelope').value || null;

    store.salaryDefaults = { ...sData };
    saveData();
    renderSalaryTaxSection();
    alert(`Bulletin enregistré pour ${m}.`);
}

export function syncSalaryToBudgetTransactions() {
    saveSalaryMonthData();
    const m = store.currentMonth;
    const sData = getSalaryMonthData(m);
    const env = store.envelopes.find(e => e.id === sData.expenseEnvelopeId) || store.envelopes[0];

    store.transactions = store.transactions.filter(t => !(t.month === m && t.source === 'salary_module'));

    if ((sData.netPay || 0) > 0) {
        store.transactions.push({
            id: String(Date.now() + 1),
            type: 'income',
            date: `${m}-01`,
            month: m,
            desc: 'Salaire Net à Payer',
            amount: Number(sData.netPay.toFixed(2)),
            envelopeId: null,
            envelopeName: '',
            source: 'salary_module'
        });
    }
    if ((sData.transportRefund || 0) > 0) {
        store.transactions.push({
            id: String(Date.now() + 2),
            type: 'income',
            date: `${m}-01`,
            month: m,
            desc: 'Remboursement Transport Salaire',
            amount: Number(sData.transportRefund.toFixed(2)),
            envelopeId: null,
            envelopeName: '',
            source: 'salary_module'
        });
    }
    if ((sData.mutuelle || 0) > 0 && env) {
        store.transactions.push({
            id: String(Date.now() + 3),
            type: 'expense',
            date: `${m}-01`,
            month: m,
            desc: 'Prélèvement Mutuelle (Bulletin)',
            amount: Number(sData.mutuelle.toFixed(2)),
            envelopeId: env.id,
            envelopeName: env.name,
            source: 'salary_module'
        });
    }
    if ((sData.otherDeductions || 0) > 0 && env) {
        store.transactions.push({
            id: String(Date.now() + 4),
            type: 'expense',
            date: `${m}-01`,
            month: m,
            desc: 'Autres Retenues / Prélèvements (Bulletin)',
            amount: Number(sData.otherDeductions.toFixed(2)),
            envelopeId: env.id,
            envelopeName: env.name,
            source: 'salary_module'
        });
    }

    saveData();
    alert(`Écritures de salaire synchronisées sur ${m}.`);
}

export function openTaxNoticeModal() {
    document.getElementById('tax-notice-modal-title').textContent = "Nouvel Avis d'Imposition";
    document.getElementById('tax-notice-edit-year').value = '';
    document.getElementById('tax-notice-year').value = String(Number(store.currentMonth.slice(0, 4)) - 1);
    document.getElementById('tax-notice-income').value = '';
    document.getElementById('tax-notice-tax-due').value = '';
    document.getElementById('tax-notice-pas-paid').value = '';
    document.getElementById('modal-tax-notice').classList.remove('hidden');
}

export function editTaxNotice(year) {
    const item = (store.taxNotices || []).find(n => String(n.year) === String(year));
    if (!item) return;
    document.getElementById('tax-notice-modal-title').textContent = `Modifier l'Avis ${item.year}`;
    document.getElementById('tax-notice-edit-year').value = String(item.year);
    document.getElementById('tax-notice-year').value = item.year;
    document.getElementById('tax-notice-income').value = item.taxableIncome || 0;
    document.getElementById('tax-notice-tax-due').value = item.taxDue || 0;
    document.getElementById('tax-notice-pas-paid').value = item.pasPaid || 0;
    document.getElementById('modal-tax-notice').classList.remove('hidden');
}

export function closeTaxNoticeModal() {
    document.getElementById('modal-tax-notice').classList.add('hidden');
}

export function saveTaxNotice(e) {
    e.preventDefault();
    const editYear = document.getElementById('tax-notice-edit-year').value;
    const year = String(document.getElementById('tax-notice-year').value).trim();
    const taxableIncome = parseFloat(document.getElementById('tax-notice-income').value) || 0;
    const taxDue = parseFloat(document.getElementById('tax-notice-tax-due').value) || 0;
    const pasPaid = parseFloat(document.getElementById('tax-notice-pas-paid').value) || 0;
    if (!year) return;

    if (!store.taxNotices) store.taxNotices = [];
    const payload = { year, taxableIncome, taxDue, pasPaid };
    const filtered = store.taxNotices.filter(n => String(n.year) !== String(editYear || year));
    filtered.push(payload);
    store.taxNotices = filtered;

    closeTaxNoticeModal();
    saveData();
    renderSalaryTaxSection();
}

export function deleteTaxNotice(year) {
    store.taxNotices = (store.taxNotices || []).filter(n => String(n.year) !== String(year));
    saveData();
    renderSalaryTaxSection();
}

export function openPayslipScanModal() {
    document.getElementById('payslip-file-input').value = '';
    document.getElementById('payslip-status').classList.add('hidden');
    document.getElementById('payslip-extracted-box').classList.add('hidden');
    document.getElementById('ext-sal-month-label').textContent = store.currentMonth;
    document.getElementById('modal-payslip-scan').classList.remove('hidden');
}

export function closePayslipScanModal() {
    document.getElementById('modal-payslip-scan').classList.add('hidden');
}

export async function processPayslipFile(event) {
    const file = event.target.files[0];
    if (!file) return;
    const statusEl = document.getElementById('payslip-status');
    statusEl.classList.remove('hidden');
    document.getElementById('payslip-extracted-box').classList.add('hidden');

    try {
        let text = '';
        if (file.type === 'application/pdf') {
            const buffer = await file.arrayBuffer();
            const pdf = await pdfjsLib.getDocument({ data: buffer }).promise;
            for (let i = 1; i <= pdf.numPages; i++) {
                const page = await pdf.getPage(i);
                const content = await page.getTextContent();
                text += content.items.map(s => s.str).join(' ') + '\n';
            }
        } else {
            const worker = await Tesseract.createWorker('fra');
            const ret = await worker.recognize(file);
            await worker.terminate();
            text = ret.data.text || '';
        }

        const parsed = parsePayslipText(text);
        document.getElementById('ext-sal-net').value = parsed.netPay.toFixed(2);
        document.getElementById('ext-sal-taxable').value = parsed.taxableIncome.toFixed(2);
        document.getElementById('ext-sal-mutuelle').value = parsed.mutuelle.toFixed(2);
        document.getElementById('ext-sal-transport').value = parsed.transportRefund.toFixed(2);
        document.getElementById('ext-sal-pas').value = parsed.pas.toFixed(2);
        document.getElementById('ext-sal-month-label').textContent = store.currentMonth;
        document.getElementById('payslip-extracted-box').classList.remove('hidden');
    } catch (err) {
        console.error(err);
        alert("Impossible d'analyser ce bulletin de salaire.");
    } finally {
        statusEl.classList.add('hidden');
    }
}

function extractAmountNearKeyword(text, keywords) {
    const lines = text.split(/\r?\n/);
    for (const kw of keywords) {
        const regexLine = new RegExp(kw, 'i');
        for (const line of lines) {
            if (regexLine.test(line)) {
                const nums = line.match(/\d[\d\s]*[.,]\d{2}/g);
                if (nums && nums.length) {
                    return parseFloat(nums[nums.length - 1].replace(/\s/g, '').replace(',', '.')) || 0;
                }
            }
        }
        const inlineRegex = new RegExp(`${kw}[^\\d\\n]{0,35}(\\d[\\d\\s]*[.,]\\d{2})`, 'i');
        const m = text.match(inlineRegex);
        if (m && m[1]) {
            return parseFloat(m[1].replace(/\s/g, '').replace(',', '.')) || 0;
        }
    }
    return 0;
}

function parsePayslipText(text) {
    const sDef = store.salaryDefaults || {};
    return {
        netPay: extractAmountNearKeyword(text, ['net à payer', 'net a payer']) || (sDef.netPay || 0),
        taxableIncome: extractAmountNearKeyword(text, ['net imposable', 'net fiscal']) || (sDef.taxableIncome || 0),
        mutuelle: extractAmountNearKeyword(text, ['mutuelle', 'complémentaire santé', 'complementaire sante', 'prévoyance', 'prevoyance']),
        transportRefund: extractAmountNearKeyword(text, ['transport', 'navigo', 'abonnement', 'mobilité', 'mobilite']),
        pas: extractAmountNearKeyword(text, ['prélèvement à la source', 'prelevement a la source', 'impôt sur le revenu', 'impot sur le revenu', 'pas'])
    };
}

export function applyExtractedPayslip() {
    const m = store.currentMonth;
    const sData = getSalaryMonthData(m);
    sData.netPay = parseFloat(document.getElementById('ext-sal-net').value) || 0;
    sData.taxableIncome = parseFloat(document.getElementById('ext-sal-taxable').value) || 0;
    sData.mutuelle = parseFloat(document.getElementById('ext-sal-mutuelle').value) || 0;
    sData.transportRefund = parseFloat(document.getElementById('ext-sal-transport').value) || 0;
    sData.pas = parseFloat(document.getElementById('ext-sal-pas').value) || 0;

    store.salaryDefaults = { ...sData };
    closePayslipScanModal();
    saveData();
    renderSalaryTaxSection();
    alert(`Montants du bulletin appliqués sur ${m}.`);
}
