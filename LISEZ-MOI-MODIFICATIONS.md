# BudgetCraft — ce qui a changé

## Enveloppes (nouveau modèle)
- **Sur le compte** = solde de départ + entrées − sorties. **À répartir** = compte − argent dans les enveloppes.
- « Alimenter » / « Remplir les enveloppes » sort l'argent de « À répartir ». Une dépense rangée dans une enveloppe vide l'enveloppe (pas « À répartir »).
- Enveloppes **avec report** (provisions) : le solde se cumule automatiquement de mois en mois (plus de bouton « Clôturer »). Sans report : le reste retourne dans « À répartir ».
- Premier démarrage : « Régler sur mon solde réel », ajouter les revenus, puis « Remplir les enveloppes ».
- « Modèle de mon Excel » charge vos enveloppes (charges fixes, dépenses courantes, provisions = objectif annuel ÷ 12).

## Scan de ticket
- Cause de la panne : la bibliothèque OCR (v4) n'était pas initialisée → échec systématique. Passage à la v5.
- Lit maintenant la ligne **TOTAL** (et non plus « le plus gros chiffre »), la **date** et le **magasin**, puis propose l'enveloppe. L'appli retient vos choix magasin → enveloppe.
- Bouton « Prendre en photo » ouvre directement l'appareil photo du téléphone.
- Même correction pour les imports d'images (bulletin, tableau d'amortissement).

## Google Drive
- Bug : `normalizeStore` n'était pas importé dans drive.js → toute synchro avec un fichier Drive déjà existant échouait.
- Reconnexion automatique à l'ouverture et au retour sur l'appli ; l'indicateur « Drive ⚠ » signale une session expirée.

## Autres corrections
- Salaire : la mutuelle et les retenues étaient comptées en dépense en plus du net à payer (double comptage) → supprimé.
- Locatif : bouton « Envoyer au budget » (loyer perçu, crédit, charges, taxe foncière) → compté dans « Sur le compte ».
- Import CSV : doublons ignorés, enveloppe proposée automatiquement.
