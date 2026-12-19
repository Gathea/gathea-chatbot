# Gathea Chatbot

Assistant IA démonstrateur **100 % local** exécuté directement dans le navigateur grâce à **WebLLM**, **WebGPU** et **Web Worker** — zéro serveur backend, zéro clé API, vos conversations ne quittent jamais votre appareil.

- **Démo FR** : https://www.gaillard-thierry.fr/outils/gathea-chatbot/
- **Démo EN** : https://www.gaillard-thierry.com/tools/gathea-chatbot/

## Fichiers inclus

- `index.html` : page de démonstration complète (présentation, diagnostic WebGPU en direct, sélecteur de modèle, chat intégré + mode bulle flottante).
- `gathea-chatbot.js` : logique du chatbot sur la page dédiée (lazy loading, streaming, mini-RAG sur `search-index.json`, sources cliquables, gestion du cache).
- `gathea-widget.js` : widget flottant autonome en bulle ronde (réutilisable en une ligne `<script type="module" src="/outils/gathea-chatbot/gathea-widget.js"></script>`), avec positionnement automatique au-dessus d'une bannière PWA éventuelle.
- `gathea-worker.js` : Web Worker dédié (`WebWorkerMLCEngineHandler`) pour garder l'interface fluide pendant la génération.

## Modèles IA pris en charge

- **Gemma 3 1B** (`gemma3-1b-it-q4f16_1-MLC`) — par défaut (~800 Mo en cache navigateur, adapté aux PC et smartphones récents compatibles WebGPU).
- **Ministral 3 3B** (`Ministral-3-3B-Instruct-2512-BF16-q4f16_1-MLC`) — option (~2,8 Go, 4–5 Go VRAM recommandés, PC puissant uniquement).

## Test en local

Les Web Workers ES Modules et WebGPU nécessitent une origine HTTP/HTTPS (pas `file://`) :

```bash
python -m http.server 8000
```

Puis ouvrez `http://localhost:8000/`.

## Confidentialité

Aucune question n'est envoyée vers un serveur Cloud. Seul le **téléchargement initial** des poids du modèle contacte un CDN / Hugging Face (ensuite mis en cache dans le navigateur et effaçable en un clic).
