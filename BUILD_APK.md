# Générer le fichier APK — Simulateur Crédit Agricole Saba

Le projet **Capacitor Android** (`android/`) est déjà prêt et configuré (`com.saba.simulateurcredit`).

---

## Méthode A — Sans installer Android Studio (via GitHub Actions, gratuit)

1. Créez un dépôt sur GitHub et envoyez ce dossier (`git init`, `git add .`, `git commit -m "Initial"`, `git push`).
2. Sur GitHub, ouvrez l'onglet **Actions** → workflow **Build Android APK**.
   - Il se lance automatiquement à chaque `push` (ou manuellement via **Run workflow**).
3. Une fois terminé (environ 2–3 minutes), téléchargez l'artefact **`simulateur-credit-saba-apk`** contenant **`simulateur-credit-saba.apk`**.
4. Copiez le `.apk` sur votre téléphone Android et installez-le (autorisez *« Installer des applications inconnues »* si demandé).

---

## Méthode B — En local avec Android Studio

1. Installez **Android Studio** (qui inclut Java JDK et Android SDK).
2. À chaque modification des fichiers web (`index.html`, `styles.css`, `app.js`, `engine.js`), synchronisez vers Android :
   ```powershell
   npm run cap:sync
   ```
3. Ouvrez le dossier `android/` dans Android Studio :
   - Menu **Build → Build Bundle(s) / APK(s) → Build APK(s)**.
   - Ou en ligne de commande dans `android/` :
     ```powershell
     .\gradlew.bat assembleDebug
     ```
4. L'APK est généré dans :
   `android/app/build/outputs/apk/debug/app-debug.apk`
