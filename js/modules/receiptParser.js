// Analyse du texte d'un ticket de caisse (pas de dépendance au navigateur : testable en Node)

const AMOUNT_RE = /[\dOoIl]{1,3}(?:[ .]\d{3})*\s?[.,]\s?[\dOoIl]{2}(?![\dA-Za-z])/g;

const EXCLUDED_LINE_RE = /\b(tva|t\.v\.a|ht|rendu|rendue|monnaie|especes|espèces|remise|economie|économie|fidelite|fidélité|cagnotte|points|cumul|sous[\s-]*total|nb|article|articles|qte|qté)\b/i;

const TOTAL_STRONG_RE = /(net\s*(a|à)\s*payer|total\s*(ttc|a\s*payer|à\s*payer|eur|euros|€|carte)?\b|montant\s*(a|à)?\s*payer|montant\s*(total|ttc|du|dû)|a\s*payer|à\s*payer)/i;
const PAYMENT_RE = /\b(cb|carte\s*(bancaire|bleue)?|visa|mastercard|cartes?\s*banc|paiement|payé|paye|sans\s*contact)\b/i;

export function normalizeText(str) {
    return String(str || '')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[̀-ͯ]/g, '');
}

// Convertit "11,76", "1 234,56", "l1.76" (erreur OCR) en nombre. Renvoie null si invalide.
export function parseAmountToken(token) {
    if (!token) return null;
    const fixed = token
        .replace(/[Oo]/g, '0')
        .replace(/[Il]/g, '1')
        .replace(/\s/g, '')
        .replace(/\.(?=\d{3}(?:[.,]|$))/g, '')
        .replace(',', '.');
    const value = parseFloat(fixed);
    if (!isFinite(value) || value <= 0) return null;
    // au moins 2 vrais chiffres dans le jeton d'origine (évite de lire des mots)
    if ((token.match(/\d/g) || []).length < 2) return null;
    return Math.round(value * 100) / 100;
}

export function findAmountsInLine(line) {
    const out = [];
    const matches = line.match(AMOUNT_RE) || [];
    matches.forEach(m => {
        const v = parseAmountToken(m);
        if (v !== null && v < 100000) out.push(v);
    });
    return out;
}

export function extractDate(text, now = new Date()) {
    const re = /(\d{1,2})\s*[\/.\-]\s*(\d{1,2})\s*[\/.\-]\s*(\d{4}|\d{2})(?!\d)/g;
    const min = new Date(now.getFullYear() - 3, now.getMonth(), now.getDate());
    const max = new Date(now.getTime() + 24 * 3600 * 1000);
    let m;
    while ((m = re.exec(text)) !== null) {
        const d = parseInt(m[1], 10);
        const mo = parseInt(m[2], 10);
        let y = parseInt(m[3], 10);
        if (m[3].length === 2) y += 2000;
        if (mo < 1 || mo > 12 || d < 1 || d > 31) continue;
        const dt = new Date(y, mo - 1, d);
        if (dt.getMonth() !== mo - 1) continue;
        if (dt < min || dt > max) continue;
        return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    }
    return null;
}

const KNOWN_STORES = [
    ['E.Leclerc', /leclerc/], ['Carrefour', /carrefour/], ['Lidl', /\blidl\b/], ['Auchan', /auchan/],
    ['Intermarché', /intermarche/], ['Monoprix', /monoprix/], ['Franprix', /franprix/], ['Picard', /\bpicard\b/],
    ['Biocoop', /biocoop/], ['Casino', /\bcasino\b|\bspar\b|vival/], ['Aldi', /\baldi\b/], ['Grand Frais', /grand\s*frais/],
    ['Super U', /super\s*u\b|\bu express\b|hyper\s*u\b/], ['Cora', /\bcora\b/], ['Décathlon', /decathlon/],
    ['Leroy Merlin', /leroy\s*merlin/], ['Castorama', /castorama/], ['Ikea', /\bikea\b/], ['Action', /\baction\b/],
    ['Fnac', /\bfnac\b/], ['Pharmacie', /pharmacie/], ['Boulangerie', /boulanger/], ['SNCF', /sncf/],
    ['TBM', /\btbm\b/], ['Naturalia', /naturalia/], ['Bio c\' Bon', /bio\s*c.?\s*bon/], ['Primark', /primark/]
];

export function extractMerchant(text) {
    const norm = normalizeText(text);
    for (const [name, re] of KNOWN_STORES) {
        if (re.test(norm)) return name;
    }
    const lines = String(text || '').split(/\r?\n/).map(l => l.trim()).filter(Boolean).slice(0, 8);
    for (const line of lines) {
        const letters = (line.match(/[A-Za-zÀ-ÿ]/g) || []).length;
        if (letters < 3) continue;
        if (/^\d/.test(line)) continue;
        if (/^(ticket|facture|duplicata|client|tel|tél|siret|siren|www|http|merci|bienvenue|caisse|rue|avenue|bd|boulevard)/i.test(line)) continue;
        const clean = line.replace(/[^A-Za-zÀ-ÿ0-9 '&.\-]/g, ' ').replace(/\s+/g, ' ').trim();
        if (clean.length < 3) continue;
        const pretty = clean.toLowerCase().replace(/(^|[\s'\-])([a-zà-ÿ])/g, (m, p, c) => p + c.toUpperCase());
        return pretty.slice(0, 40);
    }
    return '';
}

export function extractTotal(text) {
    const lines = String(text || '').split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    const candidates = [];

    lines.forEach((line, idx) => {
        if (EXCLUDED_LINE_RE.test(line)) return;
        const amounts = findAmountsInLine(line);
        if (!amounts.length) return;
        let score = 0;
        if (TOTAL_STRONG_RE.test(line)) score = 3;
        else if (PAYMENT_RE.test(line)) score = 2;
        // les montants à droite : on prend le dernier de la ligne
        candidates.push({ value: amounts[amounts.length - 1], score, line, idx });
    });

    if (!candidates.length) return { total: null, confidence: 'none', candidates: [] };

    const best = Math.max(...candidates.map(c => c.score));
    if (best >= 2) {
        const pool = candidates.filter(c => c.score === best);
        // consensus : la valeur qui revient le plus (ex. TOTAL = CB), sinon la dernière du ticket
        const counts = new Map();
        candidates.filter(c => c.score >= 2).forEach(c => counts.set(c.value, (counts.get(c.value) || 0) + 1));
        let chosen = pool[pool.length - 1];
        let bestCount = 0;
        pool.forEach(c => {
            const n = counts.get(c.value) || 0;
            if (n > bestCount) { bestCount = n; chosen = c; }
        });
        const confidence = (best === 3 && bestCount >= 2) ? 'high' : (best === 3 ? 'medium' : 'low');
        return { total: chosen.value, confidence, candidates };
    }

    // aucun mot-clé : on prend le plus grand montant (confiance faible)
    const maxVal = Math.max(...candidates.map(c => c.value));
    return { total: maxVal, confidence: 'low', candidates };
}

export function parseReceipt(text, now = new Date()) {
    const { total, confidence, candidates } = extractTotal(text);
    return {
        total,
        confidence,
        date: extractDate(text, now),
        merchant: extractMerchant(text),
        candidates: candidates.map(c => c.value)
    };
}
