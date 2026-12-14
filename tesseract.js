// Aide commune à tous les modules qui lisent une image (ticket, bulletin, tableau d'amortissement).
// Nécessite tesseract.js v5 (chargé dans index.html). Avec la v4, createWorker('fra') n'initialisait
// pas le moteur et chaque scan échouait.

let workerPromise = null;
let progressHandler = null;

export function setOcrProgress(fn) {
    progressHandler = fn;
}

async function getWorker() {
    if (!window.Tesseract) throw new Error("Bibliothèque OCR non chargée (vérifiez votre connexion internet).");
    if (!workerPromise) {
        workerPromise = Tesseract.createWorker('fra', 1, {
            logger: m => { if (progressHandler) progressHandler(m); }
        }).catch(err => {
            workerPromise = null;
            throw err;
        });
    }
    return workerPromise;
}

// Charge une image (fichier ou canvas) en canvas, en respectant l'orientation EXIF des photos de téléphone.
async function toCanvas(source) {
    if (source instanceof HTMLCanvasElement) return source;
    let bitmap;
    try {
        bitmap = await createImageBitmap(source, { imageOrientation: 'from-image' });
    } catch {
        bitmap = await new Promise((resolve, reject) => {
            const url = URL.createObjectURL(source);
            const img = new Image();
            img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
            img.onerror = reject;
            img.src = url;
        });
    }
    const w = bitmap.width || bitmap.naturalWidth;
    const h = bitmap.height || bitmap.naturalHeight;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    canvas.getContext('2d').drawImage(bitmap, 0, 0, w, h);
    return canvas;
}

// Redimensionne (photos 12 Mpx trop lourdes / petites images trop floues), niveaux de gris, contraste.
export function enhanceCanvas(src) {
    const targetW = Math.min(1700, Math.max(1100, src.width));
    const scale = targetW / src.width;
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(src.width * scale);
    canvas.height = Math.round(src.height * scale);
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(src, 0, 0, canvas.width, canvas.height);

    const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const d = img.data;
    const hist = new Uint32Array(256);
    for (let i = 0; i < d.length; i += 4) {
        const g = Math.round(0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]);
        d[i] = d[i + 1] = d[i + 2] = g;
        hist[g]++;
    }
    const total = canvas.width * canvas.height;
    let lo = 0, hi = 255, acc = 0;
    for (let v = 0; v < 256; v++) { acc += hist[v]; if (acc > total * 0.01) { lo = v; break; } }
    acc = 0;
    for (let v = 255; v >= 0; v--) { acc += hist[v]; if (acc > total * 0.01) { hi = v; break; } }
    const range = Math.max(40, hi - lo);
    for (let i = 0; i < d.length; i += 4) {
        const v = Math.max(0, Math.min(255, ((d[i] - lo) * 255) / range));
        d[i] = d[i + 1] = d[i + 2] = v;
    }
    ctx.putImageData(img, 0, 0);
    return canvas;
}

// psm : '4' = une colonne (tickets), '3' = automatique (documents)
export async function ocrImage(source, { psm = '3' } = {}) {
    const worker = await getWorker();
    const canvas = enhanceCanvas(await toCanvas(source));
    await worker.setParameters({ tessedit_pageseg_mode: psm, preserve_interword_spaces: '1' });
    const ret = await worker.recognize(canvas);
    return ret.data.text || '';
}
