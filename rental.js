import { store, saveData, escapeHtml, createDefaultStore, uid } from '../core/state.js';
import { ocrImage } from '../utils/tesseract.js';

let tempWorkImageData = null;
let tempExtractedSchedule = null;

export function getRentalMonthData(m) {
    if (!store.rentalMonths) store.rentalMonths = {};
    if (!store.rentalDefaults) store.rentalDefaults = createDefaultStore().rentalDefaults;

    if (!store.rentalMonths[m]) {
        const [, monthNum] = m.split('-').map(Number);
        const isQuarterEnd = (monthNum % 3 === 0);
        const sched = (store.rentalSchedule && store.rentalSchedule[m]) ? store.rentalSchedule[m] : null;

        store.rentalMonths[m] = {
            rent: store.rentalDefaults.rent || 0,
            chargesProvision: store.rentalDefaults.chargesProvision || 0,
            capital: sched ? sched.capital : (store.rentalDefaults.capital || 0),
            interest: sched ? sched.interest : (store.rentalDefaults.interest || 0),
            loanInsurance: sched ? sched.loanInsurance : (store.rentalDefaults.loanInsurance || 0),
            pno: store.rentalDefaults.pno || 0,
            agencyFee: isQuarterEnd ? (store.rentalDefaults.agencyFee || 0) : 0,
            propertyTax: (monthNum === 10) ? (store.rentalDefaults.propertyTax || 0) : 0,
            monthlyTax: store.rentalDefaults.monthlyTax || 0,
            taxAdjustment: 0
        };
    }
    return store.rentalMonths[m];
}

export function openTax2044Modal() {
    const currentYear = store.currentMonth.slice(0, 4);
    let totRentHC = 0, totAgency = 0, totInsurances = 0, totPropertyTax = 0, totInterests = 0;

    Object.keys(store.rentalMonths || {}).forEach(mKey => {
        if (mKey.startsWith(currentYear)) {
            const rm = store.rentalMonths[mKey];
            totRentHC += (rm.rent || 0);
            totAgency += (rm.agencyFee || 0);
            totInsurances += (rm.loanInsurance || 0) + (rm.pno || 0);
            totPropertyTax += (rm.propertyTax || 0);
            totInterests += (rm.interest || 0);
        }
    });

    const yearWorks = (store.rentalWorks || [])
        .filter(w => (w.date || '').startsWith(currentYear))
        .reduce((sum, w) => sum + (w.amount || 0), 0);

    document.getElementById('cerfa-211').textContent = `${totRentHC.toFixed(2)} €`;
    document.getElementById('cerfa-221').textContent = `${totAgency.toFixed(2)} €`;
    document.getElementById('cerfa-223').textContent = `${totInsurances.toFixed(2)} €`;
    document.getElementById('cerfa-224').textContent = `${yearWorks.toFixed(2)} €`;
    document.getElementById('cerfa-227').textContent = `${totPropertyTax.toFixed(2)} €`;
    document.getElementById('cerfa-250').textContent = `${totInterests.toFixed(2)} €`;
    document.getElementById('modal-tax-2044').classList.remove('hidden');
}

export function closeTax2044Modal() {
    document.getElementById('modal-tax-2044').classList.add('hidden');
}

export function openChargeRegulModal() {
    const currentYear = store.currentMonth.slice(0, 4);
    let totalProv = 0;
    Object.keys(store.rentalMonths || {}).forEach(mKey => {
        if (mKey.startsWith(currentYear)) {
            totalProv += (store.rentalMonths[mKey].chargesProvision || 0);
        }
    });
    document.getElementById('regul-provisions-total').value = totalProv || 600;
    document.getElementById('regul-result-box').classList.add('hidden');
    document.getElementById('modal-charge-regul').classList.remove('hidden');
}

export function closeChargeRegulModal() {
    document.getElementById('modal-charge-regul').classList.add('hidden');
}

export function calculateChargeRegul(e) {
    e.preventDefault();
    const prov = parseFloat(document.getElementById('regul-provisions-total').value) || 0;
    const actual = parseFloat(document.getElementById('regul-actual-expenses').value) || 0;
    const diff = actual - prov;

    const box = document.getElementById('regul-result-box');
    const title = document.getElementById('regul-title');
    const amt = document.getElementById('regul-amount');
    const desc = document.getElementById('regul-desc');

    box.classList.remove('hidden');
    if (diff > 0) {
        box.className = "p-4 rounded-xl border text-center space-y-1 text-xs bg-rose-50 border-rose-200 text-rose-900";
        title.textContent = "Complément à réclamer au locataire";
        amt.textContent = `+${diff.toFixed(2)} €`;
        desc.textContent = "Les charges réelles sont supérieures aux provisions versées.";
    } else if (diff < 0) {
        box.className = "p-4 rounded-xl border text-center space-y-1 text-xs bg-emerald-50 border-emerald-200 text-emerald-900";
        title.textContent = "Trop-perçu à rembourser au locataire";
        amt.textContent = `${diff.toFixed(2)} €`;
        desc.textContent = "Les provisions versées ont dépassé les dépenses réelles.";
    } else {
        box.className = "p-4 rounded-xl border text-center space-y-1 text-xs bg-slate-50 border-slate-200 text-slate-800";
        title.textContent = "Comptes équilibrés";
        amt.textContent = "0.00 €";
        desc.textContent = "Aucun ajustement nécessaire.";
    }
}

export function openReceiptModal() {
    const m = store.currentMonth;
    const rData = getRentalMonthData(m);
    const d = store.rentalDefaults || {};

    document.getElementById('receipt-tenant-name-disp').textContent = d.tenantName || 'Jean Dupont';
    document.getElementById('receipt-tenant-name-inline').textContent = d.tenantName || 'Jean Dupont';
    document.getElementById('receipt-tenant-addr-disp').textContent = d.tenantAddress || 'Adresse appartement';

    const hc = rData.rent || 0;
    const prov = rData.chargesProvision || 0;
    const tot = hc + prov;

    document.getElementById('receipt-hc-disp').textContent = `${hc.toFixed(2)} €`;
    document.getElementById('receipt-prov-disp').textContent = `${prov.toFixed(2)} €`;
    document.getElementById('receipt-total-disp').textContent = `${tot.toFixed(2)} €`;
    document.getElementById('receipt-total-amount').textContent = `${tot.toFixed(2)} €`;

    const [y, mo] = m.split('-');
    const lastDay = new Date(y, mo, 0).getDate();
    document.getElementById('receipt-period-start').textContent = `01/${mo}/${y}`;
    document.getElementById('receipt-period-end').textContent = `${lastDay}/${mo}/${y}`;
    document.getElementById('receipt-date-now').textContent = new Date().toLocaleDateString('fr-FR');
    document.getElementById('modal-receipt').classList.remove('hidden');
}

export function closeReceiptModal() {
    document.getElementById('modal-receipt').classList.add('hidden');
}

export function printReceipt() {
    window.print();
}

export function openIrlModal() {
    const d = store.rentalDefaults || {};
    document.getElementById('irl-current-rent').value = d.rent || 700;
    document.getElementById('irl-result-box').classList.add('hidden');
    document.getElementById('modal-irl').classList.remove('hidden');
}

export function closeIrlModal() {
    document.getElementById('modal-irl').classList.add('hidden');
}

export function calculateIrlRevision() {
    const rent = parseFloat(document.getElementById('irl-current-rent').value) || 0;
    const oldIrl = parseFloat(document.getElementById('irl-old-val').value) || 0;
    const newIrl = parseFloat(document.getElementById('irl-new-val').value) || 0;
    if (rent <= 0 || oldIrl <= 0 || newIrl <= 0) {
        alert("Veuillez saisir un loyer et des valeurs IRL valides.");
        return;
    }
    const newRent = (rent * newIrl) / oldIrl;
    document.getElementById('irl-new-rent-display').textContent = `${newRent.toFixed(2)} €`;
    document.getElementById('irl-result-box').classList.remove('hidden');
}

export function applyIrlToDefault() {
    const text = document.getElementById('irl-new-rent-display').textContent;
    const val = parseFloat(text.replace(' €', ''));
    if (!isNaN(val)) {
        if (!store.rentalDefaults) store.rentalDefaults = {};
        store.rentalDefaults.rent = val;
        saveData();
        closeIrlModal();
        alert(`Nouveau loyer par défaut mis à jour : ${val.toFixed(2)} €`);
    }
}

export function openAmortizationModal() {
    document.getElementById('amortization-results').classList.add('hidden');
    document.getElementById('amortization-status').classList.add('hidden');
    document.getElementById('amortization-file-input').value = '';
    tempExtractedSchedule = null;
    document.getElementById('modal-amortization').classList.remove('hidden');
}

export function closeAmortizationModal() {
    document.getElementById('modal-amortization').classList.add('hidden');
}

export async function processAmortizationFile(event) {
    const file = event.target.files[0];
    if (!file) return;
    const statusEl = document.getElementById('amortization-status');
    statusEl.classList.remove('hidden');
    document.getElementById('amortization-results').classList.add('hidden');

    try {
        let textContent = '';
        if (file.type === 'application/pdf') {
            const arrayBuffer = await file.arrayBuffer();
            const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
            for (let i = 1; i <= pdf.numPages; i++) {
                const page = await pdf.getPage(i);
                const content = await page.getTextContent();

                const items = content.items
                    .filter(item => item.str && item.str.trim())
                    .map(item => ({
                        x: item.transform[4],
                        y: item.transform[5],
                        str: item.str.trim()
                    }))
                    .sort((a, b) => b.y - a.y || a.x - b.x);

                const rows = [];
                items.forEach(item => {
                    const row = rows.find(r => Math.abs(r.y - item.y) <= 4);
                    if (row) {
                        row.parts.push(item);
                    } else {
                        rows.push({ y: item.y, parts: [item] });
                    }
                });

                const sortedLines = rows.map(r =>
                    r.parts.sort((a, b) => a.x - b.x).map(p => p.str).join(' ')
                );

                textContent += sortedLines.join('\n') + '\n';
            }
        } else {
            textContent = await ocrImage(file, { psm: '6' });
        }

        console.log('Texte extrait du tableau d’amortissement :\n', textContent);
        tempExtractedSchedule = parseAmortizationText(textContent);
        displayExtractedAmortization(tempExtractedSchedule);
    } catch (err) {
        console.error(err);
        alert("Erreur lors de la lecture du tableau d'amortissement bancaire.");
    } finally {
        statusEl.classList.add('hidden');
    }
}

function parseAmortizationText(text) {
    const extracted = {};

    const normalized = text
        .replace(/\u00a0/g, ' ')
        .replace(/\|/g, ' ')
        .replace(/[ \t]+/g, ' ');

    const lines = normalized.split('\n');

    lines.forEach(rawLine => {
        const line = rawLine.trim();
        if (!line) return;

        if (/montant restant dû à la date|taux hors assurances|taux période|identifiant|contrat|emprunteur|caisse prêteuse|amortissable en|type de remboursement|n°\s*ech|date\s*d'échéance/i.test(line)) {
            return;
        }

        const dateMatch = line.match(/(\d{2})\s*\/\s*(\d{2})\s*\/\s*(\d{4})/);
        if (!dateMatch) return;

        const [, , mm, yyyy] = dateMatch;
        const monthKey = `${yyyy}-${mm}`;

        let afterDate = line.slice(dateMatch.index + dateMatch[0].length).trim();

        afterDate = afterDate
            .replace(/(\d)\s+(?=\d{3}(?:[.,]\d{2}|\s|$))/g, '$1')
            .replace(/(\d+)\s+(\d{2})(?=\s|$)/g, '$1,$2');

        const rawMatches = afterDate.match(/\d+[.,]\d{2}/g);
        if (!rawMatches || rawMatches.length < 2) return;

        const nums = rawMatches.map(n => parseFloat(n.replace(',', '.')));
        const capital = nums[0];
        let interest = nums[1];

        if (interest > capital * 2 && nums.length >= 3) {
            const candidate = nums.slice(1, -1).find(v => v <= capital * 2);
            if (candidate !== undefined) {
                interest = candidate;
            }
        }

        extracted[monthKey] = {
            capital,
            interest,
            loanInsurance: 0
        };
    });

    return extracted;
}

function displayExtractedAmortization(schedule) {
    const tableBody = document.getElementById('amortization-table-body');
    tableBody.innerHTML = '';
    const keys = Object.keys(schedule);
    if (keys.length === 0) {
        alert("Aucune échéance structurée n'a été automatiquement identifiée dans ce fichier.");
        return;
    }
    document.getElementById('amortization-summary-text').textContent = `${keys.length} échéance(s) bancaire(s) identifiée(s).`;
    keys.forEach(mKey => {
        const item = schedule[mKey];
        tableBody.innerHTML += `
            <tr>
                <td class="p-2 font-semibold text-slate-800">${mKey}</td>
                <td class="p-2 text-rose-600 font-medium">${item.capital.toFixed(2)} €</td>
                <td class="p-2 text-amber-600 font-medium">${item.interest.toFixed(2)} €</td>
                <td class="p-2 text-slate-600">${item.loanInsurance.toFixed(2)} €</td>
            </tr>
        `;
    });
    document.getElementById('amortization-results').classList.remove('hidden');
}

export function applyExtractedAmortization() {
    if (!tempExtractedSchedule) return;
    if (!store.rentalSchedule) store.rentalSchedule = {};
    Object.assign(store.rentalSchedule, tempExtractedSchedule);
    Object.keys(tempExtractedSchedule).forEach(mKey => {
        if (store.rentalMonths && store.rentalMonths[mKey]) {
            store.rentalMonths[mKey].capital = tempExtractedSchedule[mKey].capital;
            store.rentalMonths[mKey].interest = tempExtractedSchedule[mKey].interest;
            store.rentalMonths[mKey].loanInsurance = tempExtractedSchedule[mKey].loanInsurance;
        }
    });
    saveData();
    closeAmortizationModal();
    alert(`${Object.keys(tempExtractedSchedule).length} échéance(s) appliquées avec succès !`);
}

export function renderRentalSection() {
    const m = store.currentMonth;
    document.getElementById('rental-current-month-display').textContent = m;

    const rData = getRentalMonthData(m);
    const d = store.rentalDefaults || {};

    document.getElementById('rent-input-rent').value = rData.rent || 0;
    document.getElementById('rent-input-charges-provision').value = rData.chargesProvision || 0;
    document.getElementById('rent-input-capital').value = rData.capital || 0;
    document.getElementById('rent-input-interest').value = rData.interest || 0;
    document.getElementById('rent-input-loan-ins').value = rData.loanInsurance || 0;
    document.getElementById('rent-input-pno').value = rData.pno || 0;
    document.getElementById('rent-input-agency').value = rData.agencyFee || 0;
    document.getElementById('rent-input-property-tax').value = rData.propertyTax || 0;
    document.getElementById('rent-input-tax-monthly').value = rData.monthlyTax || 0;
    document.getElementById('rent-input-tax-adj').value = rData.taxAdjustment || 0;

    const totalRentIncome = (rData.rent || 0) + (rData.chargesProvision || 0);
    const creditTotal = (rData.capital || 0) + (rData.interest || 0) + (rData.loanInsurance || 0);
    const totalOutflows = creditTotal + (rData.pno || 0) + (rData.agencyFee || 0) + (rData.propertyTax || 0) + (rData.monthlyTax || 0) + (rData.taxAdjustment || 0);
    const cashflow = totalRentIncome - totalOutflows;

    document.getElementById('rent-kpi-income').textContent = `${totalRentIncome.toFixed(2)} €`;
    document.getElementById('rent-kpi-charges-provision').textContent = `dont ${(rData.chargesProvision || 0).toFixed(2)} € prov. charges`;
    document.getElementById('rent-kpi-credit').textContent = `${creditTotal.toFixed(2)} €`;
    document.getElementById('rent-kpi-charges').textContent = `${(totalOutflows - creditTotal).toFixed(2)} €`;

    const cfEl = document.getElementById('rent-kpi-cashflow');
    cfEl.textContent = `${cashflow.toFixed(2)} €`;
    cfEl.className = `text-lg font-black mt-1 ${cashflow >= 0 ? 'text-emerald-600' : 'text-rose-600'}`;

    const propPrice = d.propertyPrice || 180000;
    const annualRentBrut = (rData.rent || 0) * 12;
    const annualNetCashflow = cashflow * 12;
    const yieldGross = propPrice > 0 ? ((annualRentBrut / propPrice) * 100).toFixed(1) : 0;
    const yieldNet = propPrice > 0 ? ((annualNetCashflow / propPrice) * 100).toFixed(1) : 0;

    document.getElementById('rent-kpi-yield').textContent = `${yieldNet} %`;
    document.getElementById('rent-kpi-yield-gross').textContent = `Brute : ${yieldGross} %`;

    const insEl = document.getElementById('alert-insurance');
    const boilEl = document.getElementById('alert-boiler');
    if (insEl && d.insuranceDate) insEl.innerHTML = `<i class="fa-solid fa-shield-halved mr-1"></i> Assurance Locataire : ${escapeHtml(d.insuranceDate)}`;
    if (boilEl && d.boilerDate) boilEl.innerHTML = `<i class="fa-solid fa-fire-burner mr-1"></i> Chaudière : ${escapeHtml(d.boilerDate)}`;

    const currentYear = m.slice(0, 4);
    let totInterests = 0, totInsurances = 0, totAgency = 0, totPropertyTax = 0;

    Object.keys(store.rentalMonths || {}).forEach(monthKey => {
        if (monthKey.startsWith(currentYear)) {
            const rm = store.rentalMonths[monthKey];
            totInterests += (rm.interest || 0);
            totInsurances += (rm.loanInsurance || 0) + (rm.pno || 0);
            totAgency += (rm.agencyFee || 0);
            totPropertyTax += (rm.propertyTax || 0);
        }
    });

    const yearWorks = (store.rentalWorks || [])
        .filter(w => (w.date || '').startsWith(currentYear))
        .reduce((sum, w) => sum + (w.amount || 0), 0);

    const grandTotalDeductible = totInterests + totInsurances + totAgency + totPropertyTax + yearWorks;

    document.getElementById('tax-total-interests').textContent = `${totInterests.toFixed(2)} €`;
    document.getElementById('tax-total-insurances').textContent = `${totInsurances.toFixed(2)} €`;
    document.getElementById('tax-total-agency').textContent = `${totAgency.toFixed(2)} €`;
    document.getElementById('tax-total-propertytax').textContent = `${totPropertyTax.toFixed(2)} €`;
    document.getElementById('tax-total-works').textContent = `${yearWorks.toFixed(2)} €`;
    document.getElementById('tax-total-deductible').textContent = `${grandTotalDeductible.toFixed(2)} €`;

    const worksList = document.getElementById('rental-work-list');
    if (!store.rentalWorks || store.rentalWorks.length === 0) {
        worksList.innerHTML = `<p class="text-slate-400 text-xs text-center py-6 col-span-full">Aucun justificatif de travaux enregistré.</p>`;
    } else {
        worksList.innerHTML = store.rentalWorks.slice().reverse().map(w => `
            <div class="bg-slate-50 p-3 rounded-xl border border-slate-200 flex flex-col justify-between space-y-2">
                <div class="flex justify-between items-start gap-2">
                    <div>
                        <div class="font-bold text-slate-800 text-sm">${escapeHtml(w.desc)}</div>
                        <div class="text-xs text-slate-400">${escapeHtml(w.date)}</div>
                    </div>
                    <span class="font-bold text-amber-700 text-sm">${(w.amount || 0).toFixed(2)} €</span>
                </div>
                <div class="flex items-center justify-between border-t pt-2 border-slate-200 text-xs">
                    ${w.imageBase64
                        ? `<button type="button" onclick="viewWorkInvoice('${w.id}')" class="text-indigo-600 hover:text-indigo-800 font-medium flex items-center gap-1"><i class="fa-solid fa-paperclip"></i> Voir justificatif</button>`
                        : '<span class="text-slate-400 italic">Sans pièce jointe</span>'}
                    <button type="button" onclick="deleteWorkInvoice('${w.id}')" class="text-slate-400 hover:text-rose-600"><i class="fa-solid fa-trash"></i></button>
                </div>
            </div>
        `).join('');
    }
}

export function saveRentalMonthData() {
    const m = store.currentMonth;
    const rData = getRentalMonthData(m);
    rData.rent = parseFloat(document.getElementById('rent-input-rent').value) || 0;
    rData.chargesProvision = parseFloat(document.getElementById('rent-input-charges-provision').value) || 0;
    rData.capital = parseFloat(document.getElementById('rent-input-capital').value) || 0;
    rData.interest = parseFloat(document.getElementById('rent-input-interest').value) || 0;
    rData.loanInsurance = parseFloat(document.getElementById('rent-input-loan-ins').value) || 0;
    rData.pno = parseFloat(document.getElementById('rent-input-pno').value) || 0;
    rData.agencyFee = parseFloat(document.getElementById('rent-input-agency').value) || 0;
    rData.propertyTax = parseFloat(document.getElementById('rent-input-property-tax').value) || 0;
    rData.monthlyTax = parseFloat(document.getElementById('rent-input-tax-monthly').value) || 0;
    rData.taxAdjustment = parseFloat(document.getElementById('rent-input-tax-adj').value) || 0;

    saveData();
    renderRentalSection();
    alert(`Données locatives enregistrées pour ${m}.`);
}

// Ajoute au budget le loyer perçu et les paiements du studio du mois affiché (sans doublon : on peut relancer)
export function syncRentalToBudget() {
    const m = store.currentMonth;
    const r = getRentalMonthData(m);
    const date = `${m}-01`;
    const mk = (type, desc, amount) => ({
        id: uid(), type, date, month: m, desc,
        amount: Math.round(amount * 100) / 100,
        envelopeId: null, envelopeName: '', source: 'rental_module'
    });

    store.transactions = store.transactions.filter(t => !(t.month === m && t.source === 'rental_module'));

    const added = [];
    const income = (r.rent || 0) + (r.chargesProvision || 0);
    if (income > 0) added.push(mk('income', 'Loyer studio perçu (loyer + provision charges)', income));
    const credit = (r.capital || 0) + (r.interest || 0) + (r.loanInsurance || 0);
    if (credit > 0) added.push(mk('expense', 'Crédit studio (capital + intérêts + assurance)', credit));
    if ((r.pno || 0) > 0) added.push(mk('expense', 'Assurance PNO studio', r.pno));
    if ((r.agencyFee || 0) > 0) added.push(mk('expense', 'Frais de gestion / charges studio', r.agencyFee));
    if ((r.propertyTax || 0) > 0) added.push(mk('expense', 'Taxe foncière studio', r.propertyTax));
    if ((r.monthlyTax || 0) > 0) added.push(mk('expense', 'Prélèvement impôt revenus locatifs', r.monthlyTax));
    if ((r.taxAdjustment || 0) > 0) added.push(mk('expense', 'Régularisation impôt locatif', r.taxAdjustment));
    if ((r.taxAdjustment || 0) < 0) added.push(mk('income', 'Remboursement impôt locatif', -r.taxAdjustment));

    store.transactions.push(...added);
    saveData();
    alert(`${added.length} écriture(s) du studio envoyées au budget de ${m}. Elles sont comptées dans « Sur le compte » (sans enveloppe : elles réduisent directement « À répartir »).`);
}

export function openRentalSettingsModal() {
    const d = store.rentalDefaults || {};
    document.getElementById('set-tenant-name').value = d.tenantName || 'Jean Dupont';
    document.getElementById('set-tenant-address').value = d.tenantAddress || '';
    document.getElementById('set-deposit-amount').value = d.depositAmount || 0;
    document.getElementById('set-property-price').value = d.propertyPrice || 180000;
    document.getElementById('set-ins-date').value = d.insuranceDate || '';
    document.getElementById('set-boiler-date').value = d.boilerDate || '';
    document.getElementById('set-rent-default').value = d.rent || 0;
    document.getElementById('set-charges-provision-default').value = d.chargesProvision || 0;
    document.getElementById('set-capital-default').value = d.capital || 0;
    document.getElementById('set-interest-default').value = d.interest || 0;
    document.getElementById('set-loan-ins-default').value = d.loanInsurance || 0;
    document.getElementById('set-pno-default').value = d.pno || 0;
    document.getElementById('set-agency-default').value = d.agencyFee || 0;
    document.getElementById('set-property-tax-default').value = d.propertyTax || 0;
    document.getElementById('set-tax-monthly-default').value = d.monthlyTax || 0;
    document.getElementById('modal-rental-settings').classList.remove('hidden');
}

export function closeRentalSettingsModal() {
    document.getElementById('modal-rental-settings').classList.add('hidden');
}

export function saveRentalDefaultSettings(e) {
    e.preventDefault();
    store.rentalDefaults = {
        ...store.rentalDefaults,
        tenantName: document.getElementById('set-tenant-name').value.trim(),
        tenantAddress: document.getElementById('set-tenant-address').value.trim(),
        depositAmount: parseFloat(document.getElementById('set-deposit-amount').value) || 0,
        propertyPrice: parseFloat(document.getElementById('set-property-price').value) || 180000,
        insuranceDate: document.getElementById('set-ins-date').value,
        boilerDate: document.getElementById('set-boiler-date').value,
        rent: parseFloat(document.getElementById('set-rent-default').value) || 0,
        chargesProvision: parseFloat(document.getElementById('set-charges-provision-default').value) || 0,
        capital: parseFloat(document.getElementById('set-capital-default').value) || 0,
        interest: parseFloat(document.getElementById('set-interest-default').value) || 0,
        loanInsurance: parseFloat(document.getElementById('set-loan-ins-default').value) || 0,
        pno: parseFloat(document.getElementById('set-pno-default').value) || 0,
        agencyFee: parseFloat(document.getElementById('set-agency-default').value) || 0,
        propertyTax: parseFloat(document.getElementById('set-property-tax-default').value) || 0,
        monthlyTax: parseFloat(document.getElementById('set-tax-monthly-default').value) || 0
    };
    closeRentalSettingsModal();
    saveData();
    renderRentalSection();
}

export function openWorkInvoiceModal() {
    document.getElementById('work-date').value = `${store.currentMonth}-01`;
    document.getElementById('work-desc').value = '';
    document.getElementById('work-amount').value = '';
    document.getElementById('work-file').value = '';
    document.getElementById('work-preview-container').classList.add('hidden');
    tempWorkImageData = null;
    document.getElementById('modal-work-invoice').classList.remove('hidden');
}

export function closeWorkInvoiceModal() {
    document.getElementById('modal-work-invoice').classList.add('hidden');
}

export function previewWorkFile(event) {
    const file = event.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
        tempWorkImageData = e.target.result;
        document.getElementById('work-preview-img').src = tempWorkImageData;
        document.getElementById('work-preview-container').classList.remove('hidden');
    };
    reader.readAsDataURL(file);
}

export function saveWorkInvoice(e) {
    e.preventDefault();
    const date = document.getElementById('work-date').value;
    const desc = document.getElementById('work-desc').value.trim();
    const amount = parseFloat(document.getElementById('work-amount').value);
    if (!desc || isNaN(amount) || amount <= 0) return;

    if (!store.rentalWorks) store.rentalWorks = [];
    store.rentalWorks.push({
        id: uid(),
        date,
        desc,
        amount,
        imageBase64: tempWorkImageData || null
    });

    closeWorkInvoiceModal();
    saveData();
    renderRentalSection();
}

export function deleteWorkInvoice(id) {
    if (confirm("Supprimer cette facture de travaux ?")) {
        store.rentalWorks = (store.rentalWorks || []).filter(w => w.id !== id);
        saveData();
        renderRentalSection();
    }
}

export function viewWorkInvoice(id) {
    const w = (store.rentalWorks || []).find(item => item.id === id);
    if (!w || !w.imageBase64) return;
    document.getElementById('view-invoice-title').textContent = w.desc;
    document.getElementById('view-invoice-details').textContent = `Montant : ${w.amount.toFixed(2)} € | Date : ${w.date}`;
    document.getElementById('view-invoice-img').src = w.imageBase64;
    document.getElementById('modal-view-invoice').classList.remove('hidden');
}

export function closeViewInvoiceModal() {
    document.getElementById('modal-view-invoice').classList.add('hidden');
}