import { store, saveData, escapeHtml, createDefaultStore, uid } from '../core/state.js';
import { ocrImage } from '../utils/tesseract.js';

function parseEuroInput(raw) {
    if (typeof raw === 'number') return Number.isFinite(raw) ? raw : 0;
    const cleaned = String(raw ?? '').replace(/\s+/g, '').replace(',', '.').trim();
    if (!cleaned) return 0;
    const n = Number(cleaned);
    return Number.isFinite(n) ? n : 0;
}

function showToast(message, isError = false) {
    let el = document.getElementById('budgetcraft-toast');
    if (!el) {
        el = document.createElement('div');
        el.id = 'budgetcraft-toast';
        el.className = 'fixed bottom-5 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-xl text-xs font-semibold shadow-lg transition-opacity duration-300';
        document.body.appendChild(el);
    }
    el.textContent = message;
    el.className = `fixed bottom-5 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-xl text-xs font-semibold shadow-lg transition-opacity duration-300 ${
        isError ? 'bg-rose-600 text-white' : 'bg-slate-900 text-white'
    }`;
    el.style.opacity = '1';
    clearTimeout(el._timer);
    el._timer = setTimeout(() => {
        el.style.opacity = '0';
    }, 3200);
}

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

    const monthDisp = document.getElementById('salary-current-month-display');
    if (monthDisp) monthDisp.textContent = m;

    const setVal = (id, val) => {
        const el = document.getElementById(id);
        if (el) el.value = val ?? 0;
    };

    setVal('sal-input-net', sData.netPay || 0);
    setVal('sal-input-taxable', sData.taxableIncome || 0);
    setVal('sal-input-pas', sData.pas || 0);
    setVal('sal-input-mutuelle', sData.mutuelle || 0);
    setVal('sal-input-other-ded', sData.otherDeductions || 0);
    setVal('sal-input-transport', sData.transportRefund || 0);
    setVal('sal-input-meal', sData.mealContribution || 0);

    const envSelect = document.getElementById('sal-input-envelope');
    if (envSelect) {
        envSelect.innerHTML = store.envelopes.map(e => `<option value="${e.id}">${escapeHtml(e.name)}</option>`).join('');
        if (sData.expenseEnvelopeId && store.envelopes.some(e => e.id === sData.expenseEnvelopeId)) {
            envSelect.value = sData.expenseEnvelopeId;
        }
    }

    let yearPas = 0;
    let yearTaxable = 0;
    Object.keys(store.salaryMonths || {}).forEach(mKey => {
        if (mKey.startsWith(currentYear)) {
            const sm = store.salaryMonths[mKey];
            yearPas += parseEuroInput(sm.pas);
            yearTaxable += parseEuroInput(sm.taxableIncome);
        }
    });

    const setText = (id, txt) => {
        const el = document.getElementById(id);
        if (el) el.textContent = txt;
    };

    setText('sal-kpi-net', `${parseEuroInput(sData.netPay).toFixed(2)} €`);
    setText('sal-kpi-transport', `dont ${parseEuroInput(sData.transportRefund).toFixed(2)} € transport`);
    setText('sal-kpi-mutuelle', `${parseEuroInput(sData.mutuelle).toFixed(2)} €`);
    setText('sal-kpi-pas', `${parseEuroInput(sData.pas).toFixed(2)} €`);
    setText('sal-kpi-pas-year', `Cumul ${currentYear} : ${yearPas.toFixed(2)} €`);
    setText('sal-kpi-taxable-year', `${yearTaxable.toFixed(2)} €`);
    setText('sal-kpi-taxable-month', `Mois : ${parseEuroInput(sData.taxableIncome).toFixed(2)} €`);

    const tbody = document.getElementById('tax-notices-table-body');
    if (!tbody) return;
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
                computedTaxableFromPayslips += parseEuroInput(store.salaryMonths[mKey].taxableIncome);
                computedPasFromPayslips += parseEuroInput(store.salaryMonths[mKey].pas);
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

function applySalaryToBudgetMonth(m, sData) {
    store.transactions = store.transactions.filter(t => !(t.month === m && t.source === 'salary_module'));

    const netPay = parseEuroInput(sData.netPay);
    const transportRefund = parseEuroInput(sData.transportRefund);

    if (netPay > 0) {
        store.transactions.push({
            id: uid(),
            type: 'income',
            date: `${m}-01`,
            month: m,
            desc: 'Salaire Net à Payer',
            amount: Math.round(netPay * 100) / 100,
            envelopeId: null,
            envelopeName: '',
            source: 'salary_module'
        });
    }
    if (transportRefund > 0) {
        store.transactions.push({
            id: uid(),
            type: 'income',
            date: `${m}-01`,
            month: m,
            desc: 'Remboursement Transport Salaire',
            amount: Math.round(transportRefund * 100) / 100,
            envelopeId: null,
            envelopeName: '',
            source: 'salary_module'
        });
    }
}

export function saveSalaryMonthData(silent = false) {
    const m = store.currentMonth;
    const sData = getSalaryMonthData(m);
    sData.netPay = parseEuroInput(document.getElementById('sal-input-net')?.value);
    sData.taxableIncome = parseEuroInput(document.getElementById('sal-input-taxable')?.value);
    sData.pas = parseEuroInput(document.getElementById('sal-input-pas')?.value);
    sData.mutuelle = parseEuroInput(document.getElementById('sal-input-mutuelle')?.value);
    sData.otherDeductions = parseEuroInput(document.getElementById('sal-input-other-ded')?.value);
    sData.transportRefund = parseEuroInput(document.getElementById('sal-input-transport')?.value);
    sData.mealContribution = parseEuroInput(document.getElementById('sal-input-meal')?.value);
    sData.expenseEnvelopeId = document.getElementById('sal-input-envelope')?.value || null;

    store.salaryDefaults = { ...sData };

    // Synchronise automatiquement le salaire net & transport dans le budget du mois
    applySalaryToBudgetMonth(m, sData);

    saveData();
    renderSalaryTaxSection();
    if (!silent) {
        showToast(`Salaire enregistré et ajouté au budget de ${m} (${(sData.netPay + sData.transportRefund).toFixed(2)} €).`);
    }
}

export function syncSalaryToBudgetTransactions() {
    saveSalaryMonthData(true);
    const m = store.currentMonth;
    const sData = getSalaryMonthData(m);
    showToast(`Budget de ${m} mis à jour avec le salaire (${(sData.netPay + sData.transportRefund).toFixed(2)} €).`);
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
    const taxableIncome = parseEuroInput(document.getElementById('tax-notice-income').value);
    const taxDue = parseEuroInput(document.getElementById('tax-notice-tax-due').value);
    const pasPaid = parseEuroInput(document.getElementById('tax-notice-pas-paid').value);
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
            text = await ocrImage(file, { psm: '6' });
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
        showToast("Impossible d'analyser ce bulletin de salaire.", true);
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
    sData.netPay = parseEuroInput(document.getElementById('ext-sal-net').value);
    sData.taxableIncome = parseEuroInput(document.getElementById('ext-sal-taxable').value);
    sData.mutuelle = parseEuroInput(document.getElementById('ext-sal-mutuelle').value);
    sData.transportRefund = parseEuroInput(document.getElementById('ext-sal-transport').value);
    sData.pas = parseEuroInput(document.getElementById('ext-sal-pas').value);

    store.salaryDefaults = { ...sData };
    applySalaryToBudgetMonth(m, sData);
    closePayslipScanModal();
    saveData();
    renderSalaryTaxSection();
    showToast(`Bulletin appliqué et ajouté au budget de ${m}.`);
}
