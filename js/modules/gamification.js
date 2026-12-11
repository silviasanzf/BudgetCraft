import { store, escapeHtml } from '../core/state.js';
import { getRentalMonthData } from './rental.js';

export function renderGamification() {
    const m = store.currentMonth;
    const monthTxs = store.transactions.filter(t => (t.month || t.date.slice(0, 7)) === m);
    const rData = getRentalMonthData(m);

    const totalIncome = monthTxs.filter(t => t.type === 'income').reduce((s, t) => s + t.amount, 0);
    const totalExpense = monthTxs.filter(t => t.type === 'expense').reduce((s, t) => s + t.amount, 0);
    const netCashflow = (rData.rent + rData.chargesProvision) - ((rData.capital + rData.interest + rData.loanInsurance) + rData.pno + rData.agencyFee + rData.propertyTax);

    const badges = [
        { id: 'b1', title: 'Premier Pas', desc: 'Ajouter au moins 3 enveloppes budgétaires', icon: 'fa-envelope-open', unlocked: store.envelopes.length >= 3 },
        { id: 'b2', title: 'Règlement Impeccable', desc: 'Avoir un Solde Net Mensuel positif', icon: 'fa-piggy-bank', unlocked: (totalIncome - totalExpense) > 0 },
        { id: 'b3', title: 'Bailleur Stratège', desc: 'Générer un Cash-Flow locatif net positif', icon: 'fa-chart-line', unlocked: netCashflow > 0 },
        { id: 'b4', title: 'Archiviste Pro', desc: 'Enregistrer au moins 1 facture de travaux déductible', icon: 'fa-file-shield', unlocked: (store.rentalWorks || []).length > 0 },
        { id: 'b5', title: 'Pilote Récurrent', desc: 'Configurer au moins 2 transactions récurrentes', icon: 'fa-repeat', unlocked: store.recurring.length >= 2 },
        { id: 'b6', title: 'Rigueur Fiscale', desc: 'Importer un tableau d\'amortissement complet', icon: 'fa-file-pdf', unlocked: Object.keys(store.rentalSchedule || {}).length > 0 }
    ];

    const unlockedCount = badges.filter(b => b.unlocked).length;
    const score = Math.min(100, Math.round((unlockedCount / badges.length) * 100));

    document.getElementById('game-badge-count').textContent = `${unlockedCount} / ${badges.length}`;
    document.getElementById('game-health-score').textContent = `${score} / 100`;
    document.getElementById('game-xp-percentage').textContent = `${score}%`;
    document.getElementById('game-xp-bar').style.width = `${score}%`;

    let rank = 'Apprenti Budgétaire';
    if (score >= 40) rank = 'Gestionnaire Averti';
    if (score >= 70) rank = 'Baron du Cash-Flow';
    if (score >= 100) rank = 'Maître des Finances & de l\'Immo 👑';
    document.getElementById('game-rank-title').textContent = rank;

    document.getElementById('badge-grid').innerHTML = badges.map(b => `
        <div class="p-4 rounded-xl border flex items-center gap-4 transition-all ${b.unlocked ? 'bg-gradient-to-r from-amber-50 to-orange-50 border-amber-200 shadow-sm' : 'bg-slate-50 border-slate-200 opacity-60'}">
            <div class="w-12 h-12 rounded-xl flex items-center justify-center text-xl shrink-0 ${b.unlocked ? 'bg-amber-500 text-white shadow-md shadow-amber-200' : 'bg-slate-200 text-slate-400'}">
                <i class="fa-solid ${b.icon}"></i>
            </div>
            <div>
                <div class="font-bold text-sm text-slate-800 flex items-center gap-1.5">
                    ${escapeHtml(b.title)}
                    ${b.unlocked ? '<i class="fa-solid fa-circle-check text-emerald-500 text-xs"></i>' : ''}
                </div>
                <p class="text-xs text-slate-500 mt-0.5">${escapeHtml(b.desc)}</p>
            </div>
        </div>
    `).join('');
}
