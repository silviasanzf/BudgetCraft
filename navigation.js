import { store, saveData, escapeHtml } from './state.js';
import { updateDriveUI } from './drive.js';
import { getEnvelopeMetrics, getPoolMetrics, formatEuro, txMonth } from '../modules/budget.js';
import { renderRentalSection } from '../modules/rental.js';
import { renderSalaryTaxSection } from '../modules/salaryTax.js';
import { renderGamification } from '../modules/gamification.js';

let myChart = null;

export function renderChart() {
    const canvas = document.getElementById('chartCategory');
    if (!canvas || typeof Chart === 'undefined') return;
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

function envelopeRow(env, m) {
    const { allocated, spent, remaining, available, target } = getEnvelopeMetrics(env, m);
    const pct = available > 0 ? Math.min(100, Math.max(0, Math.round((spent / available) * 100))) : (spent > 0 ? 100 : 0);
    const barColor = remaining < 0 ? 'bg-rose-500' : (pct >= 75 ? 'bg-amber-500' : 'bg-emerald-500');
    const remainingClass = remaining < 0 ? 'text-rose-600' : (remaining === 0 ? 'text-slate-400' : 'text-emerald-600');
    const id = escapeHtml(env.id);
    const short = target > 0 && allocated + 0.005 < target;
    return `
        <div class="bg-white px-3 py-2.5 rounded-xl border border-slate-200 shadow-sm" data-env="${id}">
            <div class="flex items-center justify-between gap-2">
                <div class="min-w-0">
                    <div class="font-semibold text-sm text-slate-800 truncate">${escapeHtml(env.name)}</div>
                    <div class="text-[11px] text-slate-400">Dépensé ${formatEuro(spent)} sur ${formatEuro(available)}${short ? ` · <span class="text-amber-600">à alimenter</span>` : ''}</div>
                </div>
                <div class="flex items-center gap-1.5 shrink-0">
                    <span class="font-black text-base ${remainingClass}">${formatEuro(remaining)}</span>
                    <button type="button" onclick="openTransactionModal(null,'',{envelopeId:'${id}'})" class="w-8 h-8 rounded-lg bg-rose-50 text-rose-700 hover:bg-rose-100 text-sm font-bold" title="Ajouter une dépense">−</button>
                    <button type="button" onclick="openAllocateModal('${id}','add')" class="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-700 hover:bg-indigo-100 text-sm font-bold" title="Mettre de l'argent dans l'enveloppe">+</button>
                </div>
            </div>
            <div class="w-full bg-slate-100 rounded-full h-1.5 overflow-hidden mt-2">
                <div class="${barColor} h-1.5 rounded-full" style="width: ${pct}%"></div>
            </div>
        </div>`;
}

function envelopeCard(env, m, manage) {
    const { opening, allocated, spent, remaining, available, target } = getEnvelopeMetrics(env, m);
    const pct = available > 0 ? Math.min(100, Math.max(0, Math.round((spent / available) * 100))) : (spent > 0 ? 100 : 0);
    const barColor = remaining < 0 ? 'bg-rose-500' : (pct >= 75 ? 'bg-amber-500' : 'bg-emerald-500');
    const remainingClass = remaining < 0 ? 'text-rose-600' : (remaining === 0 ? 'text-slate-400' : 'text-emerald-600');
    const id = escapeHtml(env.id);
    const targetLine = target > 0
        ? `Objectif du mois : ${formatEuro(target)} · mis : <strong>${formatEuro(allocated)}</strong>${allocated + 0.005 < target ? ` <span class="text-amber-600">(manque ${formatEuro(target - allocated)})</span>` : ' <span class="text-emerald-600">✓</span>'}`
        : `Mis ce mois : ${formatEuro(allocated)}`;
    return `
        <div class="bg-white p-4 rounded-xl border border-slate-200 shadow-sm space-y-3" data-env="${id}">
            <div class="flex justify-between items-start gap-2">
                <div class="min-w-0">
                    <div class="font-bold text-slate-800 truncate">${escapeHtml(env.name)}</div>
                    <div class="text-[11px] text-slate-500">${env.rollover ? '<span class="text-indigo-600 font-medium">Provision (report)</span>' : 'Mensuelle'}${env.rollover && opening ? ` · reporté ${formatEuro(opening)}` : ''}</div>
                </div>
                <div class="text-right shrink-0">
                    <div class="text-xl font-black ${remainingClass}">${formatEuro(remaining)}</div>
                    <div class="text-[11px] text-slate-400">restant</div>
                </div>
            </div>
            <div class="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
                <div class="${barColor} h-2 rounded-full transition-all" style="width: ${pct}%"></div>
            </div>
            <div class="flex justify-between text-[11px] text-slate-500">
                <span>Dépensé : ${formatEuro(spent)}</span>
                <span>Disponible : ${formatEuro(available)}</span>
            </div>
            <div class="text-[11px] text-slate-500">${targetLine}</div>
            <div class="flex flex-wrap items-center gap-2 pt-1">
                <button type="button" onclick="openTransactionModal(null,'',{envelopeId:'${id}'})" class="flex-1 min-w-[6rem] text-xs bg-rose-50 text-rose-700 hover:bg-rose-100 px-2.5 py-1.5 rounded-lg font-medium">− Dépense</button>
                <button type="button" onclick="openAllocateModal('${id}','add')" class="flex-1 min-w-[6rem] text-xs bg-indigo-50 text-indigo-700 hover:bg-indigo-100 px-2.5 py-1.5 rounded-lg font-medium">+ Alimenter</button>
                ${manage ? `
                <button type="button" onclick="openAllocateModal('${id}','remove')" class="text-xs text-slate-500 hover:text-indigo-600 px-1.5 py-1.5" title="Retirer de l'argent">Retirer</button>
                <button type="button" onclick="editEnvelope('${id}')" class="text-xs text-slate-400 hover:text-indigo-600 p-1" title="Modifier"><i class="fa-solid fa-pen"></i></button>
                <button type="button" onclick="deleteEnvelope('${id}')" class="text-xs text-slate-400 hover:text-rose-600 p-1" title="Supprimer"><i class="fa-solid fa-trash"></i></button>` : ''}
            </div>
        </div>`;
}

function groupedEnvelopeHtml(m) {
    const monthly = store.envelopes.filter(e => !e.rollover);
    const provisions = store.envelopes.filter(e => e.rollover);
    const section = (title, list) => list.length ? `
        <div class="col-span-full text-xs font-bold uppercase tracking-wider text-slate-400 pt-2">${title}</div>
        ${list.map(e => envelopeRow(e, m)).join('')}` : '';
    return section('Enveloppes mensuelles', monthly) + section('Provisions (le solde se cumule)', provisions);
}

export function render() {
    const monthInput = document.getElementById('current-month');
    if (monthInput) monthInput.value = store.currentMonth;
    const m = store.currentMonth;

    const monthTxs = store.transactions.filter(t => txMonth(t) === m);
    const pool = getPoolMetrics(m);

    const setText = (id, txt) => { const el = document.getElementById(id); if (el) el.textContent = txt; };
    setText('dash-toallocate', formatEuro(pool.toAllocate));
    setText('dash-cash', formatEuro(pool.cash));
    setText('dash-earmarked', formatEuro(pool.earmarked));
    setText('dash-income', `+${formatEuro(pool.monthIncome)}`);
    setText('dash-expense', `−${formatEuro(pool.monthExpense)}`);

    const heroEl = document.getElementById('dash-hero');
    if (heroEl) {
        heroEl.className = `p-5 rounded-2xl shadow-sm border space-y-3 ${pool.toAllocate < -0.005 ? 'bg-rose-50 border-rose-200' : 'bg-emerald-50 border-emerald-200'}`;
    }
    const hintEl = document.getElementById('dash-toallocate-hint');
    if (hintEl) {
        if (pool.toAllocate < -0.005) hintEl.textContent = 'Vous avez mis dans les enveloppes plus que ce que vous avez sur le compte.';
        else if (Math.abs(pool.toAllocate) <= 0.005) hintEl.textContent = 'Tout votre argent est réparti dans les enveloppes.';
        else hintEl.textContent = 'Argent libre : à mettre dans vos enveloppes (bouton « Remplir ») ou à garder.';
    }
    const emptyEl = document.getElementById('dash-empty-hint');
    if (emptyEl) emptyEl.classList.toggle('hidden', store.transactions.length > 0);

    const dashEnv = document.getElementById('dash-envelope-list');
    if (dashEnv) dashEnv.innerHTML = groupedEnvelopeHtml(m);

    const envList = document.getElementById('envelope-list');
    const selectTxEnv = document.getElementById('tx-envelope');
    const selectRecEnv = document.getElementById('rec-envelope');
    const trFrom = document.getElementById('tr-from');
    const trTo = document.getElementById('tr-to');

    if (envList) envList.innerHTML = '';
    const prevTxEnv = selectTxEnv ? selectTxEnv.value : '';
    [selectTxEnv, selectRecEnv, trFrom, trTo].forEach(el => { if (el) el.innerHTML = ''; });

    store.envelopes.forEach(env => {
        const { remaining } = getEnvelopeMetrics(env, m);
        if (envList) envList.innerHTML += envelopeCard(env, m, true);
        const optHtml = `<option value="${escapeHtml(env.id)}">${escapeHtml(env.name)} (${formatEuro(remaining)})</option>`;
        if (selectTxEnv) selectTxEnv.innerHTML += optHtml;
        if (selectRecEnv) selectRecEnv.innerHTML += `<option value="${escapeHtml(env.id)}">${escapeHtml(env.name)}</option>`;
        if (trFrom) trFrom.innerHTML += optHtml;
        if (trTo) trTo.innerHTML += optHtml;
    });
    if (selectTxEnv && prevTxEnv && store.envelopes.some(e => e.id === prevTxEnv)) selectTxEnv.value = prevTxEnv;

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
                    amountClass = t.amount < 0 ? 'text-slate-500' : 'text-indigo-600';
                    sign = t.amount < 0 ? '−' : '+';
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
                            <span class="font-bold ${amountClass}">${sign}${Math.abs(t.amount).toFixed(2)} €</span>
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
