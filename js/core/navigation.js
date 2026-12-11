import { store, saveData, escapeHtml } from './state.js';
import { updateDriveUI } from './drive.js';
import { getEnvelopeMetrics } from '../modules/budget.js';
import { renderRentalSection } from '../modules/rental.js';
import { renderSalaryTaxSection } from '../modules/salaryTax.js';
import { renderGamification } from '../modules/gamification.js';

let myChart = null;

export function renderChart() {
    const canvas = document.getElementById('chartCategory');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (myChart) myChart.destroy();

    const m = store.currentMonth;
    const labels = store.envelopes.map(e => e.name);
    const data = store.envelopes.map(e => Math.max(0, getEnvelopeMetrics(e, m).spent));

    myChart = new Chart(ctx, {
        type: 'doughnut',
        data: {
            labels,
            datasets: [{
                data,
                backgroundColor: ['#6366f1', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#06b6d4']
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { position: 'bottom' } }
        }
    });
}

export function render() {
    const monthInput = document.getElementById('current-month');
    if (monthInput) monthInput.value = store.currentMonth;
    const m = store.currentMonth;

    const monthTxs = store.transactions.filter(t => (t.month || t.date.slice(0, 7)) === m);
    const totalIncome = monthTxs.filter(t => t.type === 'income').reduce((s, t) => s + t.amount, 0);
    const totalExpense = monthTxs.filter(t => t.type === 'expense').reduce((s, t) => s + t.amount, 0);

    const dashInc = document.getElementById('dash-income');
    const dashExp = document.getElementById('dash-expense');
    const dashBal = document.getElementById('dash-balance');
    if (dashInc) dashInc.textContent = `${totalIncome.toFixed(2)} €`;
    if (dashExp) dashExp.textContent = `${totalExpense.toFixed(2)} €`;
    if (dashBal) dashBal.textContent = `${(totalIncome - totalExpense).toFixed(2)} €`;

    const envList = document.getElementById('envelope-list');
    const selectTxEnv = document.getElementById('tx-envelope');
    const selectRecEnv = document.getElementById('rec-envelope');
    const trFrom = document.getElementById('tr-from');
    const trTo = document.getElementById('tr-to');

    if (envList) envList.innerHTML = '';
    [selectTxEnv, selectRecEnv, trFrom, trTo].forEach(el => { if (el) el.innerHTML = ''; });

    store.envelopes.forEach(env => {
        const { allocated, spent, remaining } = getEnvelopeMetrics(env, m);
        const pct = allocated > 0 ? Math.min(100, Math.max(0, Math.round((spent / allocated) * 100))) : 0;
        const barColor = pct >= 100 ? 'bg-rose-500' : (pct >= 75 ? 'bg-amber-500' : 'bg-emerald-500');

        if (envList) {
            envList.innerHTML += `
                <div class="bg-white p-4 rounded-xl border border-slate-200 shadow-sm space-y-3">
                    <div class="flex justify-between items-start gap-2">
                        <div>
                            <div class="font-bold text-slate-800">${escapeHtml(env.name)}</div>
                            <div class="text-xs text-slate-500">
                                Reste : <strong class="${remaining < 0 ? 'text-rose-600' : 'text-emerald-600'}">${remaining.toFixed(2)} €</strong>
                                ${env.rollover ? ' · <span class="text-indigo-600">Report actif</span>' : ''}
                            </div>
                        </div>
                        <div class="flex items-center gap-1">
                            <button type="button" onclick="editEnvelope('${env.id}')" class="text-xs text-slate-400 hover:text-indigo-600 p-1" title="Modifier">
                                <i class="fa-solid fa-pen"></i>
                            </button>
                            <button type="button" onclick="deleteEnvelope('${env.id}')" class="text-xs text-slate-400 hover:text-rose-600 p-1" title="Supprimer">
                                <i class="fa-solid fa-trash"></i>
                            </button>
                        </div>
                    </div>
                    <div class="w-full bg-slate-100 rounded-full h-2.5 overflow-hidden">
                        <div class="${barColor} h-2.5 rounded-full transition-all" style="width: ${pct}%"></div>
                    </div>
                    <div class="flex justify-between text-xs text-slate-500">
                        <span>Utilisé : ${spent.toFixed(2)} €</span>
                        <span>Alloué : ${allocated.toFixed(2)} €</span>
                    </div>
                </div>
            `;
        }

        const optHtml = `<option value="${env.id}">${escapeHtml(env.name)} (${remaining.toFixed(2)} €)</option>`;
        if (selectTxEnv) selectTxEnv.innerHTML += optHtml;
        if (selectRecEnv) selectRecEnv.innerHTML += `<option value="${env.id}">${escapeHtml(env.name)}</option>`;
        if (trFrom) trFrom.innerHTML += optHtml;
        if (trTo) trTo.innerHTML += optHtml;
    });

    const filterTxEl = document.getElementById('filter-tx-type');
    const filterType = filterTxEl ? filterTxEl.value : 'all';
    const visibleTxs = monthTxs.filter(t => filterType === 'all' || t.type === filterType);
    const txHistory = document.getElementById('tx-history');

    if (txHistory) {
        if (visibleTxs.length === 0) {
            txHistory.innerHTML = `<p class="text-slate-400 text-center py-8">Aucune transaction pour ce filtre ce mois-ci.</p>`;
        } else {
            txHistory.innerHTML = visibleTxs.slice().reverse().map(t => {
                let badge = '';
                let amountClass = '';
                let sign = '';

                if (t.type === 'income') {
                    badge = '<span class="px-2 py-0.5 text-xs rounded bg-emerald-100 text-emerald-700">Entrée</span>';
                    amountClass = 'text-emerald-600';
                    sign = '+';
                } else if (t.type === 'expense') {
                    badge = `<span class="px-2 py-0.5 text-xs rounded bg-rose-100 text-rose-700">Sortie · ${escapeHtml(t.envelopeName || '')}</span>`;
                    amountClass = 'text-rose-600';
                    sign = '-';
                } else if (t.type === 'allocation') {
                    badge = `<span class="px-2 py-0.5 text-xs rounded bg-indigo-100 text-indigo-700">Allocation · ${escapeHtml(t.envelopeName || '')}</span>`;
                    amountClass = 'text-indigo-600';
                    sign = '+';
                } else {
                    badge = `<span class="px-2 py-0.5 text-xs rounded bg-amber-100 text-amber-800">Virement ${escapeHtml(t.fromName || '')} → ${escapeHtml(t.toName || '')}</span>`;
                    amountClass = 'text-amber-700';
                    sign = '';
                }

                return `
                    <div class="py-2.5 flex justify-between items-center gap-2">
                        <div class="space-y-1">
                            <div class="font-medium text-slate-800">${escapeHtml(t.desc)} <span class="text-xs text-slate-400">(${escapeHtml(t.date)})</span></div>
                            <div>${badge}</div>
                        </div>
                        <div class="flex items-center gap-3">
                            <span class="font-bold ${amountClass}">${sign}${t.amount.toFixed(2)} €</span>
                            ${t.type !== 'transfer' ? `<button type="button" onclick="editTransaction('${t.id}')" class="text-slate-400 hover:text-indigo-600" title="Modifier / Corriger"><i class="fa-solid fa-pen"></i></button>` : ''}
                            <button type="button" onclick="deleteTransaction('${t.id}')" class="text-slate-400 hover:text-rose-600" title="Supprimer">
                                <i class="fa-solid fa-trash-can"></i>
                            </button>
                        </div>
                    </div>
                `;
            }).join('');
        }
    }

    const recList = document.getElementById('recurring-list');
    if (recList) {
        if (store.recurring.length === 0) {
            recList.innerHTML = `<p class="text-slate-400 py-6 text-center">Aucune transaction récurrente configurée.</p>`;
        } else {
            recList.innerHTML = store.recurring.map(r => `
                <div class="py-3 flex justify-between items-center gap-2">
                    <div>
                        <div class="font-semibold text-slate-800">${escapeHtml(r.desc)}</div>
                        <div class="text-xs text-slate-500">${r.type === 'income' ? 'Entrée' : `Sortie · ${escapeHtml(r.envelopeName || '')}`}</div>
                    </div>
                    <div class="flex items-center gap-3">
                        <span class="font-bold ${r.type === 'income' ? 'text-emerald-600' : 'text-rose-600'}">${r.amount.toFixed(2)} €</span>
                        <button type="button" onclick="deleteRecurring('${r.id}')" class="text-slate-400 hover:text-rose-600">
                            <i class="fa-solid fa-trash"></i>
                        </button>
                    </div>
                </div>
            `).join('');
        }
    }

    const annualBody = document.getElementById('annual-table-body');
    let monthlyProvisionTotal = 0;
    if (annualBody) {
        annualBody.innerHTML = '';
        store.annual.forEach(item => {
            const monthly = item.amount / 12;
            monthlyProvisionTotal += monthly;
            annualBody.innerHTML += `
                <tr>
                    <td class="p-3 font-medium text-slate-800">${escapeHtml(item.name)}</td>
                    <td class="p-3">${item.amount.toFixed(2)} €</td>
                    <td class="p-3 font-semibold text-indigo-600">${monthly.toFixed(2)} € / mois</td>
                    <td class="p-3 flex gap-2">
                        <button type="button" onclick="createEnvelopeFromAnnual('${item.id}')" class="text-xs bg-indigo-50 text-indigo-700 hover:bg-indigo-100 px-2.5 py-1 rounded font-medium">
                            + Enveloppe
                        </button>
                        <button type="button" onclick="deleteAnnual('${item.id}')" class="text-slate-400 hover:text-rose-600 px-1">
                            <i class="fa-solid fa-trash"></i>
                        </button>
                    </td>
                </tr>
            `;
        });
    }
    const annualTotEl = document.getElementById('annual-monthly-total');
    if (annualTotEl) annualTotEl.textContent = `${monthlyProvisionTotal.toFixed(2)} €/mois`;

    updateDriveUI();
    renderChart();
}

export function switchTab(tab) {
    ['dashboard', 'envelopes', 'rental', 'salary-tax', 'recurring', 'annual', 'gamification', 'settings'].forEach(t => {
        const sec = document.getElementById(`sec-${t}`);
        const tabBtn = document.getElementById(`tab-${t}`);
        if (sec) sec.classList.add('hidden');
        if (tabBtn) tabBtn.className = "py-3 px-1 font-medium text-sm text-slate-500 hover:text-slate-700 border-b-2 border-transparent flex items-center gap-2 whitespace-nowrap";
    });

    const activeSec = document.getElementById(`sec-${tab}`);
    const activeTab = document.getElementById(`tab-${tab}`);
    if (activeSec) activeSec.classList.remove('hidden');
    if (activeTab) activeTab.className = "py-3 px-1 font-semibold text-sm border-b-2 border-indigo-600 text-indigo-600 flex items-center gap-2 whitespace-nowrap";

    if (tab === 'dashboard') renderChart();
    if (tab === 'rental') renderRentalSection();
    if (tab === 'salary-tax') renderSalaryTaxSection();
    if (tab === 'gamification') renderGamification();
    if (tab === 'settings') updateDriveUI();
}

export function onMonthInputChange() {
    const val = document.getElementById('current-month').value;
    if (val) {
        store.currentMonth = val;
        saveData();
    }
}

export function changeMonth(delta) {
    const [y, m] = store.currentMonth.split('-').map(Number);
    const d = new Date(y, m - 1 + delta, 1);
    store.currentMonth = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    saveData();
}
