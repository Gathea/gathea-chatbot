(() => {
	"use strict";

	if (document.getElementById("gatheaWidgetRoot")) return;

	// Remplacez par l'URL de votre Cloudflare Worker une fois déployé :
	// ex. "https://gathea-chatbot-api.votre-compte.workers.dev"
	const WORKER_API_URL = "https://gathea-chatbot-api.gathea69.workers.dev";

	const AVATAR_URL = new URL("../../images/outils/gathea-avatar.png", import.meta.url).href;
	const RAG_INDEX_URL = new URL("./gathea-rag-index.json", import.meta.url).href;
	const SITE_ORIGIN = "https://www.gaillard-thierry.fr";

	const SHORT_TERMS = new Set(["ia", "ai", "ux", "ui", "bi", "it", "rh", "cv", "js"]);
	const STOP_WORDS = new Set([
		"les", "des", "une", "dans", "pour", "par", "sur", "avec", "sans", "plus", "moins",
		"que", "qui", "quoi", "quel", "quelle", "quels", "quelles", "comment", "pourquoi",
		"quand", "combien", "est", "sont", "etre", "avoir", "avez", "faire", "fait", "peut",
		"peux", "veux", "voudrais", "bonjour", "salut", "merci", "presente", "presenter",
		"parle", "parler", "travaille", "travailler", "connais", "connaissez", "savez", "sais",
		"dire", "chez", "mon", "ton", "son", "mes", "tes", "ses", "nos", "vos", "leur", "leurs",
		"moi", "toi", "lui", "elle", "nous", "vous", "ils", "elles", "ces", "cet", "cette",
		"aux", "pas", "tout", "tous", "toute", "toutes", "mais", "donc", "car", "comme",
		"aussi", "tres", "bien", "site", "page", "thierry", "gaillard", "gathea", "etais",
		"etait", "ete", "as", "ai", "avons", "ont", "matiere", "experience",
		"puis", "depuis", "alors", "encore", "avant", "apres"
	]);

	const style = document.createElement("style");
	style.textContent = `
		.gw-root {
			--gw-bg: #0c1428;
			--gw-bg-alt: #131e3a;
			--gw-accent: #F7BF3E;
			--gw-blue: #8ebaff;
			--gw-text: #f8fafc;
			--gw-muted: #cbd5e1;
			--gw-border: #1c2b4c;
			font-family: -apple-system, BlinkMacSystemFont, Roboto, Arial, sans-serif;
		}
		:root.light-theme .gw-root {
			--gw-bg: #ffffff;
			--gw-bg-alt: #eef2f6;
			--gw-accent: #00355F;
			--gw-blue: #0056b3;
			--gw-text: #10192f;
			--gw-muted: #475569;
			--gw-border: #cbd5e1;
		}
		.gw-fab {
			position: fixed;
			inset-block-end: 20px;
			inset-inline-end: 20px;
			inline-size: 60px;
			block-size: 60px;
			padding: 3px;
			border-radius: 50%;
			border: 2px solid var(--gw-accent);
			background: var(--gw-bg);
			box-shadow: 0 10px 28px rgba(0, 0, 0, 0.45);
			cursor: pointer;
			z-index: 9990;
			transition: transform 0.2s ease, inset-block-end 0.25s ease;
		}
		.gw-fab:hover { transform: scale(1.06); }
		.gw-fab img {
			display: block;
			inline-size: 100%;
			block-size: 100%;
			border-radius: 50%;
			object-fit: cover;
		}
		.gw-fab-dot {
			position: absolute;
			inset-block-end: 2px;
			inset-inline-end: 2px;
			inline-size: 14px;
			block-size: 14px;
			border-radius: 50%;
			background: #4ade80;
			border: 2px solid var(--gw-bg);
		}
		:root.light-theme .gw-fab-dot { background: #22c55e; }
		.gw-panel {
			position: fixed;
			inset-block-end: 90px;
			inset-inline-end: 20px;
			inline-size: min(390px, calc(100vw - 24px));
			max-block-size: min(76dvh, 620px);
			display: flex;
			flex-direction: column;
			background: var(--gw-bg);
			color: var(--gw-text);
			border: 1.5px solid var(--gw-accent);
			border-radius: 16px;
			box-shadow: 0 18px 48px rgba(0, 0, 0, 0.55);
			z-index: 9990;
			overflow: visible;
		}
		.gw-panel[hidden] { display: none !important; }
		.gw-head {
			position: relative;
			display: flex;
			align-items: flex-start;
			justify-content: space-between;
			gap: 0.6rem;
			padding: 0.85rem 0.9rem;
			border-block-end: 1px solid var(--gw-border);
			border-start-start-radius: 14px;
			border-start-end-radius: 14px;
			background: var(--gw-bg-alt);
		}
		.gw-id {
			display: flex;
			align-items: flex-start;
			gap: 0.65rem;
			min-inline-size: 0;
			flex: 1 1 auto;
		}
		.gw-id img {
			inline-size: 40px;
			block-size: 40px;
			border-radius: 50%;
			border: 2px solid var(--gw-accent);
			object-fit: cover;
			flex-shrink: 0;
		}
		.gw-speech {
			position: relative;
			background: var(--gw-bg);
			border: 1px solid var(--gw-border);
			border-radius: 12px;
			padding: 0.5rem 0.7rem;
			margin-inline-start: 6px;
			font-size: 0.86rem;
			font-weight: 400;
			color: var(--gw-text);
			line-height: 1.38;
			min-inline-size: 0;
		}
		.gw-speech::before,
		.gw-speech::after {
			content: "";
			position: absolute;
			inset-block-start: 12px;
			inline-size: 0;
			block-size: 0;
			border-style: solid;
		}
		.gw-speech::before {
			inset-inline-start: -8px;
			border-width: 7px 8px 7px 0;
			border-color: transparent var(--gw-border) transparent transparent;
		}
		.gw-speech::after {
			inset-inline-start: -6px;
			border-width: 6px 7px 6px 0;
			border-color: transparent var(--gw-bg) transparent transparent;
		}
		.gw-close {
			position: absolute;
			inset-block-start: -10px;
			inset-inline-end: -10px;
			display: inline-flex;
			align-items: center;
			justify-content: center;
			background: var(--gw-bg);
			border: 1.5px solid var(--gw-accent);
			border-radius: 50%;
			color: var(--gw-accent);
			box-shadow: 0 4px 12px rgba(0, 0, 0, 0.35);
			inline-size: 28px;
			block-size: 28px;
			padding: 0;
			cursor: pointer;
			line-height: 1;
			transition: background-color 0.2s ease, color 0.2s ease, transform 0.2s ease;
		}
		.gw-close svg { display: block; inline-size: 12px; block-size: 12px; }
		.gw-close:hover {
			background: var(--gw-accent);
			color: var(--gw-bg);
			transform: scale(1.08);
		}
		.gw-body {
			padding: 0.75rem 0.9rem;
			overflow: hidden;
			display: flex;
			flex-direction: column;
			gap: 0.6rem;
			flex: 1 1 auto;
			min-block-size: 0;
			text-align: start;
		}
		.gw-privacy {
			font-size: 0.78rem;
			line-height: 1.4;
			padding: 0.6rem 0.75rem;
			border-radius: 10px;
			background: rgba(247, 191, 62, 0.12);
			border: 1px solid rgba(247, 191, 62, 0.45);
			color: var(--gw-muted);
		}
		:root.light-theme .gw-privacy {
			background: rgba(0, 53, 95, 0.08);
			border-color: rgba(0, 53, 95, 0.35);
		}
		.gw-privacy strong { color: var(--gw-accent); }
		.gw-msgs {
			position: relative;
			display: flex;
			flex-direction: column;
			gap: 0.6rem;
			flex: 1 1 auto;
			min-block-size: 110px;
			overflow-y: auto;
			padding: 0.65rem;
			border-radius: 10px;
			border: 1px solid var(--gw-border);
			background: #070e1e;
		}
		:root.light-theme .gw-msgs { background: #f8fafc; }
		.gw-msgs:empty,
		.gw-msgs:empty ~ .gw-tools { display: none; }
		.gw-msg {
			padding: 0.55rem 0.75rem;
			border-radius: 12px;
			font-size: 0.86rem;
			line-height: 1.45;
			max-inline-size: 92%;
			background: var(--gw-bg-alt);
			border: 1px solid var(--gw-border);
			color: var(--gw-text);
			white-space: pre-wrap;
			overflow-wrap: break-word;
		}
		.gw-msg--user {
			align-self: flex-end;
			background: rgba(142, 186, 255, 0.18);
			border-color: rgba(142, 186, 255, 0.45);
		}
		.gw-author {
			display: block;
			font-size: 0.68rem;
			font-weight: 700;
			text-transform: uppercase;
			color: var(--gw-accent);
			margin-block-end: 0.15rem;
		}
		.gw-msg--user .gw-author { color: var(--gw-blue); }
		.gw-sources {
			margin-block-start: 0.4rem;
			padding-block-start: 0.35rem;
			border-block-start: 1px dashed rgba(142, 186, 255, 0.3);
			font-size: 0.74rem;
			color: var(--gw-muted);
		}
		.gw-sources a {
			color: var(--gw-text);
			text-decoration: underline var(--gw-accent);
			text-decoration-thickness: 2px;
			text-underline-offset: 2px;
			transition: color 0.25s ease;
		}
		.gw-sources a:hover { color: var(--gw-accent); text-decoration: none; }
		.gw-form { display: flex; flex-wrap: nowrap; gap: 0.5rem; flex-shrink: 0; }
		.gw-form input {
			flex: 1 1 auto;
			min-inline-size: 0;
			min-block-size: 42px;
			padding-inline: 0.8rem;
			border-radius: 8px;
			border: 1.5px solid var(--gw-blue);
			background: #20325f;
			color: #f8fafc;
			font-size: 0.9rem;
		}
		.gw-form input::placeholder { color: #cbd5e1; opacity: 1; }
		:root.light-theme .gw-form input {
			background: #dfe7fd;
			color: #10192f;
			border-color: #0056b3;
		}
		:root.light-theme .gw-form input::placeholder { color: #334155; }
		.gw-form button { flex-shrink: 0; }
		.gw-btn {
			min-block-size: 40px;
			padding-inline: 0.9rem;
			border-radius: 10px;
			border: 1px solid var(--gw-border);
			background: var(--gw-bg-alt);
			color: var(--gw-text);
			font-size: 0.88rem;
			font-weight: 600;
			cursor: pointer;
		}
		.gw-btn-primary {
			background: var(--gw-accent);
			color: #000102;
			border-color: var(--gw-accent);
		}
		:root.light-theme .gw-btn-primary { color: #ffffff; }
		.gw-btn:disabled { opacity: 0.55; cursor: not-allowed; }
		.gw-tools { display: flex; justify-content: flex-end; }
		.gw-tools .gw-btn { min-block-size: 32px; font-size: 0.76rem; padding-inline: 0.65rem; }
		.gw-disclaimer {
			margin: 0;
			font-size: 0.72rem;
			line-height: 1.4;
			color: var(--gw-muted);
			text-align: center;
			flex-shrink: 0;
		}
		.gw-disclaimer a {
			color: var(--gw-text);
			text-decoration: underline var(--gw-accent);
			text-decoration-thickness: 2px;
			text-underline-offset: 2px;
			transition: color 0.25s ease;
		}
		.gw-disclaimer a:hover { color: var(--gw-accent); text-decoration: none; }
		@media (max-width: 600px) {
			.gw-panel {
				inset-inline: 12px;
				inset-block-end: 86px;
				inline-size: auto;
				max-block-size: 74dvh;
			}
		}
	`;
	document.head.appendChild(style);

	const root = document.createElement("div");
	root.id = "gatheaWidgetRoot";
	root.className = "gw-root";
	root.innerHTML = `
		<button type="button" id="gwFab" class="gw-fab" aria-label="Ouvrir Gathea" aria-expanded="false" aria-controls="gwPanel" title="Discuter avec Gathea">
			<img src="${AVATAR_URL}" width="54" height="54" alt="">
			<span class="gw-fab-dot" aria-hidden="true"></span>
		</button>
		<section id="gwPanel" class="gw-panel" aria-label="Chatbot Gathea" hidden>
			<div class="gw-head">
				<div class="gw-id">
					<img src="${AVATAR_URL}" width="40" height="40" alt="Gathea">
					<div class="gw-speech">
						Bonjour, je m'appelle Gathea et je suis l'assistant IA de Thierry P. Gaillard.
					</div>
				</div>
				<button type="button" id="gwClose" class="gw-close" aria-label="Fermer Gathea" title="Fermer">
					<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true" focusable="false">
						<path d="M5 5l14 14M19 5L5 19" />
					</svg>
				</button>
			</div>
			<div class="gw-body">
				<div class="gw-privacy">
					<strong>0 Mo à télécharger.</strong> Vos questions sont traitées par Cloudflare Workers AI pour générer la réponse. Ne saisissez pas de données personnelles ou confidentielles.
				</div>
				<div id="gwMsgs" class="gw-msgs" role="log" aria-live="polite"></div>
				<form id="gwForm" class="gw-form">
					<input id="gwInput" type="text" placeholder="Posez votre question…" autocomplete="off" required>
					<button type="submit" id="gwSend" class="gw-btn gw-btn-primary">Envoyer</button>
				</form>
				<div class="gw-tools">
					<button type="button" id="gwReset" class="gw-btn">🔄 Nouvelle conversation</button>
				</div>
				<p class="gw-disclaimer">
					Vérifiez les réponses de l'IA, car elle peut faire des erreurs.<br>
					En savoir + sur <a href="https://www.gaillard-thierry.fr/outils/gathea-chatbot/">ce chatbot</a>
				</p>
			</div>
		</section>
	`;
	document.body.appendChild(root);

	const el = {
		fab: document.getElementById("gwFab"),
		panel: document.getElementById("gwPanel"),
		close: document.getElementById("gwClose"),
		msgs: document.getElementById("gwMsgs"),
		form: document.getElementById("gwForm"),
		input: document.getElementById("gwInput"),
		send: document.getElementById("gwSend"),
		reset: document.getElementById("gwReset")
	};

	let ragIndex = null;
	let isBusy = false;
	let conversation = [];
	let lastTopicTerms = [];

	function normalizeText(str) {
		return (str || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
	}

	function extractTerms(query) {
		const clean = normalizeText(query).replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
		return clean.split(" ").filter((w) => (w.length > 2 || SHORT_TERMS.has(w)) && !STOP_WORDS.has(w));
	}

	function isIdentityOrGreeting(text) {
		const n = normalizeText(text).replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
		if (!n) return false;
		if (/^(bonjour|salut|coucou|hello|hi|hey|bonsoir)(\s+gathea)?$/.test(n)) return true;
		if (/^(presente\s+toi|presentez\s+vous|qui\s+es\s+tu|qui\s+etes\s+vous|tu\s+es\s+qui|c\s+est\s+quoi\s+gathea|parle\s+moi\s+de\s+toi)$/.test(n)) return true;
		return false;
	}

	function hasWord(haystack, term) {
		if (term.length <= 2) {
			return new RegExp(`(^|[^a-z0-9])${term}([^a-z0-9]|$)`).test(haystack);
		}
		return haystack.includes(term);
	}

	async function loadRagIndex() {
		if (ragIndex) return ragIndex;
		try {
			const resp = await fetch(RAG_INDEX_URL);
			if (!resp.ok) throw new Error("HTTP " + resp.status);
			ragIndex = await resp.json();
		} catch (_) {
			ragIndex = [];
		}
		return ragIndex;
	}

	function isAboutThierryQuery(query) {
		const n = normalizeText(query).replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
		return /\b(qui\s+est(\s+thierry|\s+t\s+il|\s+il)|present(e|ez|ation)\s+(de\s+)?(thierry|lui)|parle\s*(moi\s+)?de\s+(thierry|lui)|a\s+propos(\s+de\s+thierry)?)\b/.test(n);
	}

	function isContactQuery(query) {
		const n = normalizeText(query).replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
		return /\b(contact|contacter|joindre|email|e\s*mail|mail|courriel|telephone|tel|ecrire|message|coordonnees|numero)\b/.test(n);
	}

	function isProfileQuery(query) {
		const n = normalizeText(query).replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
		return /\b(competence|competences|experience|experiences|diplome|diplomes|certification|certifications|parcours|biographie|bio|cv|formation|formations|portfolio|american\s+express|stradige)\b/.test(n);
	}

	function getAboutExcerpts(limit = 4) {
		const primary = ragIndex.filter((item) => item.u === "/a-propos/presentation-thierry-p-gaillard.html");
		const fallback = ragIndex.filter((item) => item.u === "/a-propos/");
		const pool = primary.length ? primary : fallback;
		return pool.slice(0, limit).map((item) => ({ item, score: 25 }));
	}

	function retrieveContext(query, limit = 4) {
		if (!ragIndex || !ragIndex.length) return [];
		if (isAboutThierryQuery(query)) {
			lastTopicTerms = ["presentation", "parcours"];
			return getAboutExcerpts(limit);
		}
		let terms = extractTerms(query);
		if (terms.length === 0 && lastTopicTerms.length > 0) {
			terms = [...lastTopicTerms];
		} else if (terms.length === 1 && query.trim().length <= 22 && lastTopicTerms.length > 0) {
			terms = Array.from(new Set([...lastTopicTerms, ...terms]));
		}
		if (!terms.length) return [];
		lastTopicTerms = terms.slice(0, 4);

		const phrase = terms.join(" ");
		const docFreq = new Map();
		for (const term of terms) {
			let df = 0;
			for (const item of ragIndex) {
				const hay = normalizeText((item.s || "") + " " + (item.x || "") + " " + (item.t || ""));
				if (hasWord(hay, term)) df += 1;
			}
			docFreq.set(term, df);
		}

		const total = ragIndex.length;
		const prioritizeProfile = isProfileQuery(query);
		const scored = [];
		for (const item of ragIndex) {
			const t = normalizeText(item.t);
			const s = normalizeText(item.s);
			const x = normalizeText(item.x);
			let score = 0;
			let matched = 0;
			if (terms.length >= 2 && (x.includes(phrase) || s.includes(phrase) || t.includes(phrase))) score += 22;
			for (const term of terms) {
				const df = docFreq.get(term) || 1;
				if (df > total * 0.45) continue;
				const idf = Math.log((total + 1) / (df + 1)) + 1;
				let hit = false;
				if (hasWord(s, term)) { score += 5 * idf; hit = true; }
				if (hasWord(t, term)) { score += 3.5 * idf; hit = true; }
				if (hasWord(x, term)) { score += 2.2 * idf; hit = true; }
				if (hit) matched += 1;
			}
			if (matched === 0) continue;
			if (terms.length >= 2 && matched < 2 && score < 14) continue;
			if (prioritizeProfile && item.u && item.u.startsWith("/a-propos/")) score += 20;
			if (score >= 9) scored.push({ item, score: score + matched * 2 });
		}
		scored.sort((a, b) => b.score - a.score);
		const picked = [];
		const usedUrls = new Set();
		for (const entry of scored) {
			if (picked.length >= limit) break;
			if (usedUrls.has(entry.item.u) && picked.length >= 2) continue;
			picked.push(entry);
			usedUrls.add(entry.item.u);
		}
		return picked;
	}

	function appendMessage(role, text) {
		const box = document.createElement("div");
		box.className = role === "user" ? "gw-msg gw-msg--user" : "gw-msg";
		const author = document.createElement("span");
		author.className = "gw-author";
		author.textContent = role === "user" ? "Vous" : "Gathea";
		const body = document.createElement("div");
		body.textContent = text;
		box.appendChild(author);
		box.appendChild(body);
		el.msgs.appendChild(box);
		if (role === "user") {
			el.msgs.scrollTop = el.msgs.scrollHeight;
		} else {
			scrollToMessageTop(box);
		}
		return { box, body };
	}

	function scrollToMessageTop(msgEl) {
		if (!el.msgs || !msgEl) return;
		el.msgs.scrollTop = Math.max(0, msgEl.offsetTop - 8);
	}

	function isFallbackContactReply(text) {
		return /n['’]ai\s+pas\s+cette\s+information|ne\s+dispose\s+pas\s+de\s+cette\s+information|consulter\s+la\s+page\s+contact/i.test(text || "");
	}

	function appendBestSource(box, sources) {
		if (!sources.length) return;
		const best = sources[0];
		if (!best || best.score < 16) return;
		const wrap = document.createElement("div");
		wrap.className = "gw-sources";
		const label = document.createElement("span");
		label.textContent = "En savoir plus : ";
		wrap.appendChild(label);
		const a = document.createElement("a");
		a.href = best.item.u.startsWith("http") ? best.item.u : SITE_ORIGIN + best.item.u;
		a.target = "_blank";
		a.rel = "noopener noreferrer";
		a.textContent = best.item.t;
		wrap.appendChild(a);
		box.appendChild(wrap);
	}

	async function sendMessage(raw) {
		const text = raw.trim();
		if (!text || isBusy) return;
		isBusy = true;
		el.input.value = "";
		el.input.disabled = true;
		el.send.disabled = true;

		appendMessage("user", text);
		if (isIdentityOrGreeting(text)) {
			const intro = "Bonjour ! Je suis Gathea, l'assistant IA de Thierry P. Gaillard. Posez-moi vos questions sur son parcours, ses expériences (ex. American Express, Stradige), son expertise en IA/SEO ou ses outils.";
			appendMessage("assistant", intro);
			conversation.push({ role: "user", content: text }, { role: "assistant", content: intro });
			isBusy = false;
			el.input.disabled = false;
			el.send.disabled = false;
			el.input.focus();
			return;
		}

		if (isContactQuery(text)) {
			const contactReply = "Pour contacter Thierry P. Gaillard, vous pouvez utiliser le formulaire disponible sur sa page Contact.";
			const { box } = appendMessage("assistant", contactReply);
			appendBestSource(box, [{ item: { u: "/contact.html", t: "Contacter Thierry P. Gaillard" }, score: 100 }]);
			conversation.push({ role: "user", content: text }, { role: "assistant", content: contactReply });
			isBusy = false;
			el.input.disabled = false;
			el.send.disabled = false;
			el.input.focus();
			return;
		}

		await loadRagIndex();
		const sources = retrieveContext(text, 4);
		let prompt = text;
		if (sources.length) {
			const ctx = sources.map((e, i) => `[${i + 1}] ${e.item.t}${e.item.s ? " — " + e.item.s : ""}\n${e.item.x}`).join("\n\n");
			prompt = `Extraits exacts du site de Thierry P. Gaillard :\n${ctx}\n\nQuestion du visiteur : ${text}`;
		}

		const { box, body } = appendMessage("assistant", "Réflexion…");
		if (!WORKER_API_URL) {
			body.textContent = "L'API Cloudflare Workers AI n'est pas encore connectée (renseignez WORKER_API_URL dans gathea-widget.js après déploiement du Worker).";
			appendBestSource(box, sources);
			isBusy = false;
			el.input.disabled = false;
			el.send.disabled = false;
			el.input.focus();
			return;
		}

		try {
			const resp = await fetch(WORKER_API_URL, {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					lang: "fr",
					messages: [...conversation.slice(-6), { role: "user", content: prompt }]
				})
			});
			const data = await resp.json();
			if (!resp.ok || !data.reply) throw new Error(data.error || "HTTP " + resp.status);
			body.textContent = data.reply;
			conversation.push({ role: "user", content: text }, { role: "assistant", content: data.reply });
			if (isFallbackContactReply(data.reply)) {
				appendBestSource(box, [{ item: { u: "/contact.html", t: "Contacter Thierry P. Gaillard" }, score: 100 }]);
			} else {
				appendBestSource(box, sources);
			}
			scrollToMessageTop(box);
		} catch (err) {
			body.textContent = "Erreur : " + (err?.message || String(err));
		} finally {
			isBusy = false;
			el.input.disabled = false;
			el.send.disabled = false;
			el.input.focus();
		}
	}

	function syncPositionWithPwaBanner() {
		const banner = document.querySelector(".pwa-floating-banner");
		const inner = document.getElementById("installBanner");
		let offsetBottom = 20;
		if (banner && !banner.classList.contains("is-dismissed")) {
			const st = window.getComputedStyle(banner);
			const innerVis = !inner || (window.getComputedStyle(inner).display !== "none" && window.getComputedStyle(inner).visibility !== "hidden");
			if (st.display !== "none" && st.visibility !== "hidden" && st.opacity !== "0" && innerVis) {
				const rect = banner.getBoundingClientRect();
				if (rect.height > 0 && rect.width > 0) {
					const closeBtn = banner.querySelector(".pwa-close-btn");
					let topEdge = rect.top;
					if (closeBtn) {
						const cr = closeBtn.getBoundingClientRect();
						if (cr.height > 0) topEdge = Math.min(topEdge, cr.top);
					}
					offsetBottom = Math.max(20, Math.ceil(window.innerHeight - topEdge + 14));
				}
			}
		}
		el.fab.style.insetBlockEnd = offsetBottom + "px";
		el.panel.style.insetBlockEnd = (offsetBottom + 70) + "px";
	}

	function togglePanel(open) {
		const isOpen = typeof open === "boolean" ? open : el.panel.hidden;
		el.panel.hidden = !isOpen;
		el.fab.setAttribute("aria-expanded", String(isOpen));
		if (isOpen) {
			loadRagIndex();
		}
	}

	el.fab.addEventListener("click", () => togglePanel());
	el.close.addEventListener("click", () => togglePanel(false));
	el.form.addEventListener("submit", (e) => { e.preventDefault(); sendMessage(el.input.value); });
	el.reset.addEventListener("click", () => {
		if (isBusy) return;
		conversation = [];
		lastTopicTerms = [];
		el.msgs.innerHTML = "";
	});

	const pwaObserver = new MutationObserver(syncPositionWithPwaBanner);
	const observedBanner = document.querySelector(".pwa-floating-banner");
	if (observedBanner) {
		pwaObserver.observe(observedBanner, { attributes: true, attributeFilter: ["class", "style"], subtree: true });
	}
	window.addEventListener("resize", syncPositionWithPwaBanner);
	window.addEventListener("load", syncPositionWithPwaBanner);
	setTimeout(syncPositionWithPwaBanner, 150);
	setTimeout(syncPositionWithPwaBanner, 600);
	syncPositionWithPwaBanner();
})();
