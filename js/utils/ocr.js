import { openTransactionModal } from '../modules/budget.js';
import { ocrImage, setOcrProgress } from './tesseract.js';
import { parseReceipt } from '../modules/receiptParser.js';

export function openScanModal() {
    document.getElementById('ocr-status').classList.add('hidden');
    document.getElementById('scan-result').classList.add('hidden');
    document.getElementById('scan-file-camera').value = '';
    document.getElementById('scan-file-gallery').value = '';
    document.getElementById('modal-scan').classList.remove('hidden');
}

export function closeScanModal() {
    document.getElementById('modal-scan').classList.add('hidden');
}

function setStatus(text) {
    const el = document.getElementById('ocr-status');
    el.textContent = text;
    el.classList.remove('hidden');
}

// Appelé par les deux boutons (appareil photo du téléphone / galerie)
export async function processImageFile(event) {
    const file = event.target.files[0];
    if (!file) return;

    setOcrProgress(m => {
        if (m.status === 'recognizing text') setStatus(`Lecture du ticket… ${Math.round((m.progress || 0) * 100)} %`);
        else if (m.status && /load|init/.test(m.status)) setStatus('Préparation de la lecture (1re fois : quelques secondes)…');
    });
    setStatus('Préparation de l\'image…');

    try {
        const text = await ocrImage(file, { psm: '4' });
        const parsed = parseReceipt(text);
        console.log('Texte du ticket :\n', text, '\nAnalyse :', parsed);
        closeScanModal();

        openTransactionModal(parsed.total, parsed.merchant || 'Achat scanné', {
            date: parsed.date,
            notice: parsed.total === null
                ? "Aucun total détecté : saisissez le montant. Astuce : cadrez le ticket entier, bien à plat, avec de la lumière."
                : (parsed.confidence === 'low'
                    ? "Total incertain (aucune ligne « TOTAL » claire) : vérifiez le montant avant d'enregistrer."
                    : 'Ticket lu : vérifiez le montant, la date et l\'enveloppe puis enregistrez.')
        });
    } catch (err) {
        console.error(err);
        document.getElementById('ocr-status').classList.add('hidden');
        const box = document.getElementById('scan-result');
        box.textContent = `La lecture a échoué : ${err.message || err}. Vous pouvez saisir la dépense à la main.`;
        box.classList.remove('hidden');
    } finally {
        setOcrProgress(null);
    }
}
