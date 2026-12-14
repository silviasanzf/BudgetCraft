import { store, replaceStore, saveData, uid } from '../core/state.js';
import { getEnvelopeMetrics, suggestEnvelopeId } from '../modules/budget.js';

export function exportJSON() {
    const blob = new Blob([JSON.stringify(store, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `budgetcraft-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
}

export function importJSON(event) {
    const file = event.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
        try {
            const parsed = JSON.parse(reader.result);
            if (parsed && Array.isArray(parsed.envelopes)) {
                replaceStore({ ...parsed, updatedAt: Date.now() });
                saveData();
                alert('Sauvegarde JSON importée avec succès !');
            } else {
                alert('Fichier JSON invalide.');
            }
        } catch {
            alert('Impossible de lire le fichier JSON.');
        }
    };
    reader.readAsText(file);
}

export function importCSV(event) {
    const file = event.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
        const lines = reader.result.split(/\r?\n/).filter(l => l.trim());
        let added = 0;
        let skipped = 0;
        lines.forEach((line, idx) => {
            const sep = line.includes(';') ? ';' : ',';
            const cols = line.split(sep).map(c => c.trim().replace(/^"|"$/g, ''));
            if (cols.length < 2) return;

            const numCol = cols.find(c => /^-?\d+([.,]\d{1,2})?$/.test(c.replace(/\s/g, '')));
            if (!numCol) return;

            const rawVal = parseFloat(numCol.replace(/\s/g, '').replace(',', '.'));
            if (isNaN(rawVal) || rawVal === 0) return;

            const dateCol = cols.find(c => /^\d{2}[/-]\d{2}[/-]\d{4}$|^\d{4}-\d{2}-\d{2}$/.test(c));
            let isoDate = `${store.currentMonth}-01`;
            if (dateCol) {
                if (/^\d{4}-\d{2}-\d{2}$/.test(dateCol)) isoDate = dateCol;
                else {
                    const [d, mo, y] = dateCol.split(/[/-]/);
                    isoDate = `${y}-${mo}-${d}`;
                }
            }

            const descCol = cols.find(c => c !== numCol && c !== dateCol) || `Ligne CSV ${idx + 1}`;
            const type = rawVal < 0 ? 'expense' : 'income';
            const amount = Math.abs(rawVal);

            const duplicate = store.transactions.some(t =>
                t.date === isoDate && t.type === type && Math.abs(t.amount - amount) < 0.005 && t.desc === descCol);
            if (duplicate) { skipped++; return; }

            const envId = type === 'expense' ? (suggestEnvelopeId(descCol) || (store.envelopes[0] && store.envelopes[0].id)) : null;
            const env = store.envelopes.find(e => e.id === envId);
            store.transactions.push({
                id: uid(),
                type,
                date: isoDate,
                month: isoDate.slice(0, 7),
                desc: descCol,
                amount,
                envelopeId: env ? env.id : null,
                envelopeName: env ? env.name : ''
            });
            added++;
        });
        saveData();
        alert(`${added} transaction(s) importée(s) depuis le CSV.${skipped ? ` ${skipped} doublon(s) ignoré(s).` : ''}`);
    };
    reader.readAsText(file);
}

export function openExcelModal() {
    document.getElementById('modal-excel').classList.remove('hidden');
}

export function closeExcelModal() {
    document.getElementById('modal-excel').classList.add('hidden');
}

export function exportExcel() {
    const scope = document.getElementById('excel-month-scope').value;
    const m = store.currentMonth;
    const txs = scope === 'all'
        ? store.transactions
        : store.transactions.filter(t => (t.month || t.date.slice(0, 7)) === m);

    const txRows = txs.map(t => ({
        Date: t.date,
        Description: t.desc,
        Enveloppe: t.type === 'transfer' ? `${t.fromName || ''} -> ${t.toName || ''}` : (t.envelopeName || ''),
        'Entrée (€)': t.type === 'income' ? t.amount : 0,
        'Sortie (€)': t.type === 'expense' ? t.amount : 0
    }));

    const envRows = store.envelopes.map(env => {
        const { allocated, spent, remaining } = getEnvelopeMetrics(env, m);
        return {
            Enveloppe: env.name,
            'Alloué (€)': allocated,
            'Dépensé (€)': spent,
            'Reste (€)': remaining
        };
    });

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(txRows), 'Transactions');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(envRows), 'Enveloppes');
    XLSX.writeFile(wb, `budgetcraft-${scope === 'all' ? 'complet' : m}.xlsx`);
    closeExcelModal();
}
