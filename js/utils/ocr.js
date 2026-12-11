import { openTransactionModal } from '../modules/budget.js';

let cameraStream = null;

export function openScanModal() {
    document.getElementById('ocr-status').classList.add('hidden');
    document.getElementById('modal-scan').classList.remove('hidden');
}

export function closeScanModal() {
    stopCamera();
    document.getElementById('modal-scan').classList.add('hidden');
}

export function stopCamera() {
    if (cameraStream) {
        cameraStream.getTracks().forEach(track => track.stop());
        cameraStream = null;
    }
    const video = document.getElementById('scan-video');
    const placeholder = document.getElementById('scan-placeholder');
    const btn = document.getElementById('btn-ocr-process');
    if (video) video.classList.add('hidden');
    if (placeholder) placeholder.classList.remove('hidden');
    if (btn) btn.classList.add('hidden');
}

export async function startCamera() {
    try {
        stopCamera();
        cameraStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
        const video = document.getElementById('scan-video');
        video.srcObject = cameraStream;
        video.classList.remove('hidden');
        document.getElementById('scan-placeholder').classList.add('hidden');
        document.getElementById('btn-ocr-process').classList.remove('hidden');
    } catch (err) {
        console.error(err);
        alert("Impossible d'accéder à la caméra. Utilisez « Charger Image ».");
    }
}

function extractPriceFromOcrText(text) {
    const matches = text.match(/\d+[.,]\d{2}/g);
    if (!matches || !matches.length) return null;
    const nums = matches.map(m => parseFloat(m.replace(',', '.'))).filter(n => !isNaN(n) && n > 0);
    if (!nums.length) return null;
    return Math.max(...nums);
}

async function runOcrOnSource(source) {
    const statusEl = document.getElementById('ocr-status');
    statusEl.classList.remove('hidden');
    try {
        const worker = await Tesseract.createWorker('fra');
        const ret = await worker.recognize(source);
        await worker.terminate();
        const price = extractPriceFromOcrText(ret.data.text || '');
        closeScanModal();
        if (price !== null) {
            openTransactionModal(price, 'Achat scanné');
        } else {
            alert("Aucun montant détecté sur l'image.");
            openTransactionModal(null, 'Achat scanné');
        }
    } catch (err) {
        console.error(err);
        alert("Erreur lors de l'analyse OCR.");
    } finally {
        statusEl.classList.add('hidden');
    }
}

export async function captureAndScan() {
    const video = document.getElementById('scan-video');
    const canvas = document.getElementById('scan-canvas');
    if (!video || !video.videoWidth) return;
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext('2d').drawImage(video, 0, 0);
    await runOcrOnSource(canvas);
}

export async function processImageFile(event) {
    const file = event.target.files[0];
    if (!file) return;
    await runOcrOnSource(file);
}
