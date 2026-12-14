import { STORAGE_KEY, DRIVE_CONFIG, store, replaceStore, saveData, normalizeStore } from './state.js';

const LINK_KEY = 'budget_craft_drive_linked';
function isLinked() {
    try { return localStorage.getItem(LINK_KEY) === '1'; } catch { return false; }
}
function setLinked(on) {
    try { if (on) localStorage.setItem(LINK_KEY, '1'); else localStorage.removeItem(LINK_KEY); } catch { /* ignore */ }
}

let driveAccessToken = null;
let driveTokenExpiresAt = 0;
let driveFileId = null;
let driveTokenClient = null;
let driveSyncTimer = null;
let silentReconnectAttempted = false;

export function hasValidDriveToken() {
    return Boolean(driveAccessToken && Date.now() < driveTokenExpiresAt - 10000);
}

export function scheduleDriveSync() {
    if (!hasValidDriveToken()) return;
    clearTimeout(driveSyncTimer);
    driveSyncTimer = setTimeout(() => {
        syncWithGoogleDrive(false);
    }, 900);
}

export function updateDriveUI(statusMsg = null, syncedAt = null) {
    const label = document.getElementById('drive-auth-label');
    const statusEl = document.getElementById('drive-status-text');
    const syncEl = document.getElementById('drive-last-sync');
    const connected = hasValidDriveToken();

    if (label) label.textContent = connected ? 'Drive OK' : (isLinked() ? 'Drive ⚠' : 'Drive');
    if (statusEl && statusMsg) {
        statusEl.textContent = statusMsg;
    } else if (statusEl) {
        if (connected) {
            statusEl.textContent = `Connecté — fichier "${DRIVE_CONFIG.fileName}" actif sur Google Drive.`;
        } else if (isLinked()) {
            statusEl.textContent = "Session Google expirée : cliquez sur « Drive » ou « Connecter Google Drive » pour reconnecter.";
        } else {
            statusEl.textContent = 'Non connecté — les données restent en local sur cet appareil.';
        }
    }
    if (syncEl && syncedAt) {
        syncEl.textContent = `Synchro : ${syncedAt}`;
    }
}

function ensureTokenClient(silent = false) {
    if (window.location.protocol === 'file:') {
        if (!silent) {
            alert("Google Drive ne peut pas fonctionner en ouverture directe file://. Utilisez Live Server (http://127.0.0.1:5500) ou votre lien GitHub Pages (https://...).");
        }
        updateDriveUI("Erreur : Google Drive nécessite http://localhost ou https:// (pas file://).");
        return null;
    }
    if (!window.google || !google.accounts || !google.accounts.oauth2) {
        if (silent) return null;
        alert("Le SDK Google Identity n'est pas encore chargé. Vérifiez votre connexion internet ou votre bloqueur de publicités.");
        return null;
    }
    if (!DRIVE_CONFIG.clientId || DRIVE_CONFIG.clientId.includes('VOTRE_GOOGLE_CLIENT_ID')) {
        if (silent) return null;
        alert("Configurez d'abord votre Client ID Google OAuth dans DRIVE_CONFIG.clientId.");
        return null;
    }
    if (!driveTokenClient) {
        driveTokenClient = google.accounts.oauth2.initTokenClient({
            client_id: DRIVE_CONFIG.clientId,
            scope: DRIVE_CONFIG.scope,
            callback: async (resp) => {
                if (resp.error) {
                    const detail = resp.error_description || resp.error;
                    updateDriveUI(`Erreur connexion Drive : ${detail}`);
                    return;
                }
                setLinked(true);
                driveAccessToken = resp.access_token;
                driveTokenExpiresAt = Date.now() + (Number(resp.expires_in || 3600) * 1000);
                updateDriveUI('Connexion réussie, synchronisation...');
                await syncWithGoogleDrive(false);
            },
            error_callback: (err) => {
                const origin = window.location.origin;
                const reason = err?.type === 'popup_closed'
                    ? 'Fenêtre Google fermée avant la fin.'
                    : `Connexion refusée (${err?.type || 'origine non autorisée'}). Vérifiez que "${origin}" est bien ajouté dans Google Cloud Console > Authorized JavaScript origins.`;
                updateDriveUI(reason);
            }
        });
    }
    return driveTokenClient;
}

export function connectGoogleDrive() {
    const client = ensureTokenClient(false);
    if (!client) return;
    client.requestAccessToken({ prompt: isLinked() ? '' : 'consent' });
}

export function handleDriveAuthClick() {
    if (hasValidDriveToken()) {
        syncWithGoogleDrive(true);
    } else {
        connectGoogleDrive();
    }
}

export function disconnectGoogleDrive() {
    if (driveAccessToken && window.google && google.accounts && google.accounts.oauth2) {
        google.accounts.oauth2.revoke(driveAccessToken, () => {});
    }
    driveAccessToken = null;
    driveTokenExpiresAt = 0;
    driveFileId = null;
    setLinked(false);
    updateDriveUI('Déconnecté de Google Drive.');
}

export function trySilentDriveReconnect() {
    if (!isLinked() || hasValidDriveToken() || silentReconnectAttempted) return;
    silentReconnectAttempted = true;
    let tries = 0;
    const wait = setInterval(() => {
        tries++;
        if (window.google && google.accounts && google.accounts.oauth2) {
            clearInterval(wait);
            const client = ensureTokenClient(true);
            if (client) {
                try {
                    client.requestAccessToken({ prompt: '' });
                } catch {
                    updateDriveUI();
                }
            }
        } else if (tries > 20) {
            clearInterval(wait);
        }
    }, 500);
}

export function initDriveAutoSync() {
    updateDriveUI();
    trySilentDriveReconnect();
    document.addEventListener('visibilitychange', () => {
        if (!document.hidden && hasValidDriveToken()) {
            syncWithGoogleDrive(false);
        }
    });
}

async function findDriveDatabaseFile() {
    const q = encodeURIComponent(`name='${DRIVE_CONFIG.fileName}' and trashed=false`);
    const url = `https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name,modifiedTime)&spaces=drive`;
    const res = await fetch(url, {
        headers: { Authorization: `Bearer ${driveAccessToken}` }
    });
    if (!res.ok) throw new Error(`Recherche Drive échouée (${res.status})`);
    const data = await res.json();
    return data.files && data.files.length ? data.files[0] : null;
}

async function readDriveDatabaseFile(fileId) {
    const url = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`;
    const res = await fetch(url, {
        headers: { Authorization: `Bearer ${driveAccessToken}` }
    });
    if (!res.ok) throw new Error(`Lecture Drive échouée (${res.status})`);
    return await res.json();
}

async function writeDriveDatabaseFile(fileId, payloadObj) {
    const jsonStr = JSON.stringify(payloadObj, null, 2);
    if (fileId) {
        const url = `https://www.googleapis.com/upload/drive/v3/files/${encodeURIComponent(fileId)}?uploadType=media`;
        const res = await fetch(url, {
            method: 'PATCH',
            headers: {
                Authorization: `Bearer ${driveAccessToken}`,
                'Content-Type': 'application/json'
            },
            body: jsonStr
        });
        if (!res.ok) throw new Error(`Mise à jour Drive échouée (${res.status})`);
        return fileId;
    } else {
        const boundary = '-------BudgetCraftBoundary' + Date.now();
        const metadata = JSON.stringify({
            name: DRIVE_CONFIG.fileName,
            mimeType: 'application/json'
        });
        const body =
            `--${boundary}\r\n` +
            `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
            `${metadata}\r\n` +
            `--${boundary}\r\n` +
            `Content-Type: application/json\r\n\r\n` +
            `${jsonStr}\r\n` +
            `--${boundary}--`;

        const res = await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart', {
            method: 'POST',
            headers: {
                Authorization: `Bearer ${driveAccessToken}`,
                'Content-Type': `multipart/related; boundary=${boundary}`
            },
            body
        });
        if (!res.ok) throw new Error(`Création fichier Drive échouée (${res.status})`);
        const created = await res.json();
        return created.id;
    }
}

export async function syncWithGoogleDrive(notifyUser = false) {
    if (!hasValidDriveToken()) {
        if (notifyUser) connectGoogleDrive();
        return;
    }
    try {
        updateDriveUI('Synchronisation avec Google Drive...');
        const existing = await findDriveDatabaseFile();
        if (existing) {
            driveFileId = existing.id;
            const remoteRaw = await readDriveDatabaseFile(existing.id);
            const remoteStore = normalizeStore(remoteRaw);
            const localTs = Number(store.updatedAt) || 0;
            const remoteTs = Number(remoteStore.updatedAt) || 0;

            if (remoteTs > localTs) {
                replaceStore(remoteStore);
                saveData({ skipDriveSync: true, touchTimestamp: false });
                if (notifyUser) alert('Données mises à jour depuis Google Drive (version plus récente).');
            } else if (localTs > remoteTs) {
                if (!store.updatedAt) store.updatedAt = Date.now();
                await writeDriveDatabaseFile(driveFileId, store);
                localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
                if (notifyUser) alert('Données locales envoyées vers Google Drive.');
            } else if (notifyUser) {
                alert('Votre base est déjà synchronisée avec Google Drive.');
            }
        } else {
            if (!store.updatedAt) store.updatedAt = Date.now();
            driveFileId = await writeDriveDatabaseFile(null, store);
            localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
            if (notifyUser) alert(`Fichier "${DRIVE_CONFIG.fileName}" créé sur votre Google Drive.`);
        }

        const nowTime = new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
        updateDriveUI(null, nowTime);
    } catch (err) {
        console.error(err);
        updateDriveUI(`Erreur synchro Drive : ${err.message}`);
        if (notifyUser) alert(`Erreur de synchronisation Google Drive : ${err.message}`);
    }
}
