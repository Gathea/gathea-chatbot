# Gathea Chatbot (Cloudflare Workers AI + RAG)

Assistant IA léger, rapide et sans téléchargement (**0 Mo** côté visiteur) pour sites statiques HTML/CSS/JS, propulsé par **Cloudflare Workers AI** (`@cf/meta/llama-3.1-8b-instruct-fast`) et un index **RAG** JSON complet généré en Python pur.

Démo en ligne : [gaillard-thierry.fr/outils/gathea-chatbot/](https://www.gaillard-thierry.fr/outils/gathea-chatbot/) · [gaillard-thierry.com/tools/gathea-chatbot/](https://www.gaillard-thierry.com/tools/gathea-chatbot/)

---

## Contenu du dépôt

| Fichier | Rôle |
| :--- | :--- |
| `worker/src/index.js` | Proxy Cloudflare Worker sécurisé par CORS qui appelle `@cf/meta/llama-3.1-8b-instruct-fast` avec un prompt système strict anti-hallucination. |
| `worker/cloudflare.config.ts` | Configuration Cloudflare Workers (binding `AI`). |
| `worker/package.json` | Dépendances de développement (`cf` / `wrangler`) pour le déploiement. |
| `python/build-gathea-rag.py` | Script Python (stdlib pure, zéro dépendance) qui parcourt vos pages HTML, supprime le bruit (header/nav/footer/boutons) et génère `gathea-rag-index.json`. |
| `gathea-widget.js` | Widget flottant autonome (bulle en bas à droite + panneau de chat, thèmes sombre/clair, chargement paresseux du RAG au clic). |
| `gathea-chatbot.js` | Script pour une page dédiée avec mode intégré et bascule vers le mode flottant. |

---

## Installation & adaptation à votre site (5 étapes)

### 1. Générer votre index RAG
Placez vos dossiers de site dans la configuration de `python/build-gathea-rag.py` (fonction `main()`), puis lancez :

```bash
python python/build-gathea-rag.py
```

Cela produit un fichier `gathea-rag-index.json` découpé en extraits propres (`{ u, t, s, x }` : URL, titre, sous-titre de section, texte). **À relancer à chaque nouvelle page ou mise à jour** — aucun redéploiement du Worker n'est nécessaire.

### 2. Configurer le Worker Cloudflare
Dans `worker/src/index.js`, adaptez :
- `ALLOWED_ORIGINS` : ajoutez votre domaine (ex. `https://www.votre-site.fr`) et vos ports locaux (`http://localhost:8000`).
- `getSystemPrompt(lang)` : remplacez l'identité de Gathea / Thierry P. Gaillard par la vôtre.

### 3. Déployer le Worker (palier gratuit : 10 000 neurones / jour)
```bash
npm install -g cf
cf auth login
cd worker
npm install
cf deploy
```
Notez l'URL renvoyée (`https://gathea-chatbot-api.<votre-sous-domaine>.workers.dev`).

### 4. Brancher le front-end
Dans `gathea-widget.js` (et/ou `gathea-chatbot.js`), adaptez :
- `WORKER_API_URL` : l'URL de votre Worker déployé.
- `SITE_ORIGIN` : l'URL de votre site (ex. `https://www.votre-site.fr`).
- `AVATAR_URL` : le chemin vers votre avatar.
- Les questions suggérées, les filtres (`isAboutThierryQuery`, `isProfileQuery`, `isContactQuery`) et les variables CSS (`--gw-*`).

Puis ajoutez cette unique ligne dans `<head>` des pages où vous voulez afficher la bulle :

```html
<script type="module" src="/chemin/vers/gathea-widget.js"></script>
```

### 5. Autoriser le Worker dans votre CSP (`.htaccess`)
Si votre site utilise une **Content-Security-Policy**, ajoutez uniquement l'URL de votre Worker à la directive `connect-src` :

```apache
connect-src 'self' https://gathea-chatbot-api.<votre-sous-domaine>.workers.dev;
```

Aucune autre permission (`'wasm-unsafe-eval'`, CDN tiers, Hugging Face, etc.) n'est nécessaire.

---

## Confidentialité & bonnes pratiques
- Aucun fichier lourd n'est téléchargé par le visiteur (**0 Mo**).
- Les questions transitent via HTTPS vers votre Worker uniquement pour générer la réponse.
- Conservez la mention invitant les visiteurs à ne pas saisir de données personnelles/confidentielles et à vérifier les réponses de l'IA.
- **Licence** : MIT.
