(() => {
	"use strict";

	if (document.getElementById("gatheaWidgetRoot")) return;

	const WEBLLM_CDN = "https://esm.run/@mlc-ai/web-llm";
	const WORKER_URL = new URL("./gathea-worker.js", import.meta.url);
	const AVATAR_URL = new URL("../../images/outils/gathea-avatar.png", import.meta.url).href;
	const SEARCH_INDEX_URL = new URL("../../search-index.json", import.meta.url).href;
	const SITE_ORIGIN = "https://www.gaillard-thierry.fr";

	const MODELS = {
		"gemma3-1b-it-q4f16_1-MLC": {
			label: "Gemma 3 1B",
			sizeLabel: "~800 Mo",
			heavy: false,
			note: "Recommandé par défaut : bon équilibre rapidité / légèreté."
		},
		"Ministral-3-3B-Instruct-2512-BF16-q4f16_1-MLC": {
			label: "Ministral 3 3B",
			sizeLabel: "~2,8 Go",
			heavy: true,
			note: "⚠️ Modèle lourd (4–5 Go VRAM) : PC puissant uniquement, pas sur smartphone."
		}
	};
	const DEFAULT_MODEL_ID = "gemma3-1b-it-q4f16_1-MLC";

	const STOP_WORDS = new Set([
		"les", "des", "une", "dans", "pour", "par", "sur", "avec", "sans", "plus", "moins",
		"que", "qui", "quoi", "quel", "quelle", "quels", "quelles", "comment", "pourquoi",
		"est", "sont", "etre", "avoir", "faire", "peut", "peux", "veux", "voudrais",
		"mon", "ton", "son", "mes", "tes", "ses", "nos", "vos", "leur", "leurs",
		"moi", "toi", "lui", "elle", "nous", "vous", "ils", "elles", "ces", "cet", "cette",
		"aux", "pas", "tout", "tous", "toute", "toutes", "mais", "donc", "car", "comme",
		"aussi", "tres", "bien", "site", "page", "thierry", "gaillard", "gathea"
	]);

	function getSystemPrompt(modelLabel) {
		return [
			"Tu es Gathea, l'assistant IA 100 % local créé par Thierry P. Gaillard.",
			`Tu fonctionnes entièrement dans le navigateur grâce à WebLLM, WebGPU et au modèle ${modelLabel}. Aucune question n'est envoyée vers un serveur Cloud.`,
			"Tu réponds toujours en français clair, chaleureux, concis et structuré.",
			"Si des extraits du site de Thierry P. Gaillard te sont fournis avec la question, appuie-toi en priorité sur eux et n'invente jamais d'URL ni de chiffre.",
			"Ne prétends pas accéder à Internet ou à des données en temps réel."
		].join(" ");
	}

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
			background: var(--gw-accent);
			border: 2px solid var(--gw-bg);
		}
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
			overflow: hidden;
		}
		.gw-panel[hidden] { display: none !important; }
		.gw-head {
			display: flex;
			align-items: center;
			justify-content: space-between;
			gap: 0.65rem;
			padding: 0.85rem 1rem;
			border-block-end: 1px solid var(--gw-border);
			background: var(--gw-bg-alt);
		}
		.gw-id {
			display: flex;
			align-items: center;
			gap: 0.65rem;
			min-inline-size: 0;
		}
		.gw-id img {
			inline-size: 40px;
			block-size: 40px;
			border-radius: 50%;
			border: 2px solid var(--gw-accent);
			object-fit: cover;
			flex-shrink: 0;
		}
		.gw-id strong {
			display: block;
			font-size: 1rem;
			color: var(--gw-text);
			line-height: 1.2;
		}
		.gw-id small {
			display: block;
			font-size: 0.72rem;
			color: var(--gw-accent);
			font-weight: 600;
		}
		.gw-close {
			background: transparent;
			border: 1px solid var(--gw-border);
			color: var(--gw-text);
			border-radius: 8px;
			inline-size: 34px;
			block-size: 34px;
			cursor: pointer;
			font-size: 1rem;
			flex-shrink: 0;
		}
		.gw-body {
			padding: 0.9rem 1rem;
			overflow-y: auto;
			display: flex;
			flex-direction: column;
			gap: 0.75rem;
			overscroll-behavior: contain;
			text-align: start;
		}
		.gw-privacy {
			font-size: 0.8rem;
			line-height: 1.4;
			padding: 0.65rem 0.8rem;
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
		.gw-select {
			inline-size: 100%;
			min-block-size: 40px;
			padding-inline: 0.65rem;
			border-radius: 8px;
			border: 1px solid var(--gw-border);
			background: var(--gw-bg-alt);
			color: var(--gw-text);
			font-size: 0.85rem;
		}
		.gw-note {
			font-size: 0.78rem;
			color: var(--gw-muted);
			margin: 0;
		}
		.gw-note--heavy {
			color: #fbbf24;
			font-weight: 600;
		}
		:root.light-theme .gw-note--heavy { color: #92400e; }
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
		.gw-warn {
			padding: 0.65rem 0.8rem;
			border-radius: 8px;
			background: rgba(245, 158, 11, 0.14);
			border: 1px solid rgba(245, 158, 11, 0.5);
			color: #fde68a;
			font-size: 0.82rem;
		}
		:root.light-theme .gw-warn { color: #92400e; }
		.gw-prog-track {
			inline-size: 100%;
			block-size: 8px;
			border-radius: 999px;
			background: rgba(142, 186, 255, 0.2);
			overflow: hidden;
		}
		.gw-prog-fill {
			inline-size: 0%;
			block-size: 100%;
			background: linear-gradient(90deg, var(--gw-accent), var(--gw-blue));
		}
		.gw-prog-meta {
			display: flex;
			justify-content: space-between;
			font-size: 0.76rem;
			color: var(--gw-muted);
		}
		.gw-msgs {
			display: flex;
			flex-direction: column;
			gap: 0.6rem;
			max-block-size: 260px;
			min-block-size: 140px;
			overflow-y: auto;
			padding: 0.65rem;
			border-radius: 10px;
			border: 1px solid var(--gw-border);
			background: #070e1e;
		}
		:root.light-theme .gw-msgs { background: #f8fafc; }
		.gw-msg {
			padding: 0.55rem 0.75rem;
			border-radius: 12px;
			font-size: 0.86rem;
			line-height: 1.45;
			max-inline-size: 90%;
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
			display: flex;
			flex-wrap: wrap;
			gap: 0.35rem;
			margin-block-start: 0.4rem;
			padding-block-start: 0.35rem;
			border-block-start: 1px dashed rgba(142, 186, 255, 0.3);
			font-size: 0.72rem;
		}
		.gw-sources a { color: var(--gw-blue); text-decoration: underline; }
		.gw-form {
			display: flex;
			gap: 0.45rem;
		}
		.gw-form input {
			flex: 1;
			min-inline-size: 0;
			min-block-size: 40px;
			padding-inline: 0.75rem;
			border-radius: 8px;
			border: 1px solid var(--gw-border);
			background: var(--gw-bg-alt);
			color: var(--gw-text);
			font-size: 0.88rem;
		}
		.gw-tools {
			display: flex;
			flex-wrap: wrap;
			gap: 0.4rem;
			justify-content: flex-end;
		}
		.gw-tools .gw-btn {
			min-block-size: 32px;
			font-size: 0.76rem;
			padding-inline: 0.65rem;
		}
		.gw-hidden { display: none !important; }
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
		<button type="button" id="gwFab" class="gw-fab" aria-label="Ouvrir Gathea, assistant IA 100 % local" aria-expanded="false" aria-controls="gwPanel" title="Discuter avec Gathea (100 % local)">
			<img src="${AVATAR_URL}" width="54" height="54" alt="">
			<span class="gw-fab-dot" aria-hidden="true"></span>
		</button>
		<section id="gwPanel" class="gw-panel" aria-label="Chatbot Gathea 100 % local" hidden>
			<div class="gw-head">
				<div class="gw-id">
					<img src="${AVATAR_URL}" width="40" height="40" alt="Gathea">
					<div>
						<strong>Gathea</strong>
						<small id="gwSubtitle">🔒 100 % local • Gemma 3 1B</small>
					</div>
				</div>
				<button type="button" id="gwClose" class="gw-close" aria-label="Fermer Gathea">✕</button>
			</div>
			<div class="gw-body">
				<div class="gw-privacy">
					<strong>Vos données restent sur votre appareil.</strong> Aucune question n'est envoyée vers le Cloud. Seul le téléchargement initial du modèle contacte un CDN / Hugging Face.
				</div>
				<div id="gwLaunchZone" style="display:flex;flex-direction:column;gap:0.6rem;">
					<select id="gwModelSelect" class="gw-select" aria-label="Choisir le modèle IA local">
						<option value="gemma3-1b-it-q4f16_1-MLC" selected>Gemma 3 1B — Léger (~800 Mo · PC &amp; mobile)</option>
						<option value="Ministral-3-3B-Instruct-2512-BF16-q4f16_1-MLC">Ministral 3 3B — ~2,8 Go · PC puissant uniquement</option>
					</select>
					<p id="gwModelNote" class="gw-note"></p>
					<button type="button" id="gwLaunchBtn" class="gw-btn gw-btn-primary">🚀 Télécharger et lancer Gathea (~800 Mo)</button>
					<div id="gwWarn" class="gw-warn gw-hidden" role="alert"></div>
					<div id="gwProgWrap" class="gw-hidden">
						<div class="gw-prog-meta"><span id="gwProgLabel">Initialisation…</span><span id="gwProgPct">0%</span></div>
						<div class="gw-prog-track"><div id="gwProgFill" class="gw-prog-fill"></div></div>
					</div>
				</div>
				<div id="gwChatZone" class="gw-hidden" style="display:flex;flex-direction:column;gap:0.6rem;">
					<div id="gwMsgs" class="gw-msgs" role="log" aria-live="polite"></div>
					<form id="gwForm" class="gw-form">
						<input id="gwInput" type="text" placeholder="Posez votre question (100 % local)…" autocomplete="off" required>
						<button type="submit" id="gwSend" class="gw-btn gw-btn-primary">Envoyer</button>
						<button type="button" id="gwStop" class="gw-btn gw-hidden">Stop</button>
					</form>
					<div class="gw-tools">
						<button type="button" id="gwReset" class="gw-btn">🔄 Nouveau</button>
						<button type="button" id="gwClear" class="gw-btn">🗑️ Effacer cache</button>
					</div>
				</div>
			</div>
		</section>
	`;
	document.body.appendChild(root);

	const el = {
		fab: document.getElementById("gwFab"),
		panel: document.getElementById("gwPanel"),
		close: document.getElementById("gwClose"),
		subtitle: document.getElementById("gwSubtitle"),
		launchZone: document.getElementById("gwLaunchZone"),
		modelSelect: document.getElementById("gwModelSelect"),
		modelNote: document.getElementById("gwModelNote"),
		launchBtn: document.getElementById("gwLaunchBtn"),
		warn: document.getElementById("gwWarn"),
		progWrap: document.getElementById("gwProgWrap"),
		progLabel: document.getElementById("gwProgLabel"),
		progPct: document.getElementById("gwProgPct"),
		progFill: document.getElementById("gwProgFill"),
		chatZone: document.getElementById("gwChatZone"),
		msgs: document.getElementById("gwMsgs"),
		form: document.getElementById("gwForm"),
		input: document.getElementById("gwInput"),
		send: document.getElementById("gwSend"),
		stop: document.getElementById("gwStop"),
		reset: document.getElementById("gwReset"),
		clear: document.getElementById("gwClear")
	};

	let webllmModule = null;
	let engine = null;
	let searchIndex = null;
	let activeModelId = DEFAULT_MODEL_ID;
	let isLoading = false;
	let isGenerating = false;
	let checkedGpu = false;
	let conversation = [];

	function getSelectedModelId() {
		return MODELS[el.modelSelect.value] ? el.modelSelect.value : DEFAULT_MODEL_ID;
	}

	function updateModelUI() {
		const info = MODELS[getSelectedModelId()];
		el.subtitle.textContent = `🔒 100 % local • ${info.label}`;
		el.modelNote.textContent = info.note;
		el.modelNote.classList.toggle("gw-note--heavy", info.heavy);
		if (!isLoading) {
			el.launchBtn.textContent = `🚀 Télécharger et lancer Gathea (${info.sizeLabel})`;
		}
	}

	function showWarn(text) {
		el.warn.textContent = text;
		el.warn.classList.remove("gw-hidden");
	}

	async function checkWebGPU() {
		if (checkedGpu) return;
		checkedGpu = true;
		if (!("gpu" in navigator)) {
			showWarn("Votre navigateur ne supporte pas WebGPU. Votre matériel ne permet pas d'installer le chatbot Gathea. Désolé.");
			el.launchBtn.disabled = true;
			return;
		}
		try {
			const adapter = await navigator.gpu.requestAdapter();
			if (!adapter) {
				showWarn("Aucun GPU compatible WebGPU n'a été détecté sur cet appareil. Votre matériel ne permet pas d'installer le chatbot Gathea. Désolé.");
				el.launchBtn.disabled = true;
			}
		} catch (err) {
			showWarn("Impossible d'interroger WebGPU : " + (err?.message || String(err)));
		}
	}

	function normalizeText(str) {
		return (str || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
	}

	async function loadSearchIndex() {
		if (searchIndex) return searchIndex;
		try {
			const resp = await fetch(SEARCH_INDEX_URL);
			if (!resp.ok) throw new Error("HTTP " + resp.status);
			searchIndex = await resp.json();
		} catch (_) {
			searchIndex = [];
		}
		return searchIndex;
	}

	function retrieveContext(query, limit = 3) {
		if (!searchIndex || !searchIndex.length) return [];
		const terms = normalizeText(query).split(/[^a-z0-9]+/).filter((w) => w.length > 2 && !STOP_WORDS.has(w));
		if (!terms.length) return [];
		const scored = [];
		for (const item of searchIndex) {
			const t = normalizeText(item.t);
			const c = normalizeText(item.c);
			const h = normalizeText(item.h);
			const d = normalizeText(item.d);
			const b = normalizeText(item.b);
			let score = 0;
			let matched = 0;
			for (const term of terms) {
				let hit = false;
				if (t.includes(term)) { score += 8; hit = true; }
				if (c.includes(term)) { score += 5; hit = true; }
				if (h.includes(term)) { score += 4; hit = true; }
				if (d.includes(term)) { score += 3; hit = true; }
				if (b.includes(term)) { score += 1; hit = true; }
				if (hit) matched += 1;
			}
			if (score > 0) scored.push({ item, score: score + matched * 3 });
		}
		scored.sort((a, b) => b.score - a.score);
		return scored.slice(0, limit).map((e) => e.item);
	}

	function appendMessage(role, text) {
		const box = document.createElement("div");
		box.className = role === "user" ? "gw-msg gw-msg--user" : "gw-msg";
		const author = document.createElement("span");
		author.className = "gw-author";
		author.textContent = role === "user" ? "Vous" : "Gathea • Local";
		const body = document.createElement("div");
		body.textContent = text;
		box.appendChild(author);
		box.appendChild(body);
		el.msgs.appendChild(box);
		el.msgs.scrollTop = el.msgs.scrollHeight;
		return { box, body };
	}

	function appendSources(box, sources) {
		if (!sources.length) return;
		const wrap = document.createElement("div");
		wrap.className = "gw-sources";
		for (const src of sources) {
			const a = document.createElement("a");
			a.href = src.u.startsWith("http") ? src.u : SITE_ORIGIN + src.u;
			a.target = "_blank";
			a.rel = "noopener noreferrer";
			a.textContent = src.t;
			wrap.appendChild(a);
		}
		box.appendChild(wrap);
		el.msgs.scrollTop = el.msgs.scrollHeight;
	}

	async function loadWebLLM() {
		if (!webllmModule) webllmModule = await import(WEBLLM_CDN);
		return webllmModule;
	}

	async function initEngine() {
		if (isLoading || engine) return;
		activeModelId = getSelectedModelId();
		const info = MODELS[activeModelId];
		isLoading = true;
		el.launchBtn.disabled = true;
		el.modelSelect.disabled = true;
		el.warn.classList.add("gw-hidden");
		el.progWrap.classList.remove("gw-hidden");
		try {
			const [webllm] = await Promise.all([loadWebLLM(), loadSearchIndex()]);
			const worker = new Worker(WORKER_URL, { type: "module" });
			engine = await webllm.CreateWebWorkerMLCEngine(worker, activeModelId, {
				initProgressCallback: (r) => {
					const pct = Math.round((r.progress || 0) * 100);
					el.progFill.style.width = pct + "%";
					el.progPct.textContent = pct + "%";
					el.progLabel.textContent = r.text || "Préparation…";
				}
			});
			el.launchZone.classList.add("gw-hidden");
			el.chatZone.classList.remove("gw-hidden");
			conversation = [{ role: "system", content: getSystemPrompt(info.label) }];
			appendMessage("assistant", `Bonjour ! Je suis Gathea (${info.label}), 100 % en local sur votre appareil. Posez-moi une question sur ce site !`);
			el.input.focus();
		} catch (err) {
			engine = null;
			el.launchBtn.disabled = false;
			el.modelSelect.disabled = false;
			showWarn("Échec du chargement : " + (err?.message || String(err)));
		} finally {
			isLoading = false;
		}
	}

	async function sendMessage(raw) {
		const text = raw.trim();
		if (!text || !engine || isGenerating) return;
		isGenerating = true;
		el.input.value = "";
		el.input.disabled = true;
		el.send.disabled = true;
		el.stop.classList.remove("gw-hidden");

		appendMessage("user", text);
		const sources = retrieveContext(text, 3);
		const history = conversation.slice(-6);
		let prompt = text;
		if (sources.length) {
			const ctx = sources.map((s, i) => `[${i + 1}] ${s.t} (${SITE_ORIGIN}${s.u})\n${(s.d || "")} ${(s.b || "").slice(0, 240)}`).join("\n\n");
			prompt = `Extraits pertinents du site :\n${ctx}\n\nQuestion : ${text}\nRéponds de façon concise.`;
		}
		const reqMessages = [
			conversation[0] || { role: "system", content: getSystemPrompt(MODELS[activeModelId].label) },
			...history.slice(1),
			{ role: "user", content: prompt }
		];
		conversation.push({ role: "user", content: text });

		const { box, body } = appendMessage("assistant", "…");
		let full = "";
		try {
			const chunks = await engine.chat.completions.create({
				messages: reqMessages,
				temperature: 0.6,
				max_tokens: 512,
				stream: true
			});
			for await (const ch of chunks) {
				const d = ch.choices?.[0]?.delta?.content || "";
				if (d) {
					full += d;
					body.textContent = full;
					el.msgs.scrollTop = el.msgs.scrollHeight;
				}
			}
			if (full.trim()) {
				conversation.push({ role: "assistant", content: full });
				appendSources(box, sources);
			} else {
				body.textContent = "(Génération interrompue.)";
			}
		} catch (err) {
			body.textContent = "Erreur : " + (err?.message || String(err));
		} finally {
			isGenerating = false;
			el.input.disabled = false;
			el.send.disabled = false;
			el.stop.classList.add("gw-hidden");
			el.input.focus();
		}
	}

	function togglePanel(open) {
		const isOpen = typeof open === "boolean" ? open : el.panel.hidden;
		el.panel.hidden = !isOpen;
		el.fab.setAttribute("aria-expanded", String(isOpen));
		if (isOpen) checkWebGPU();
	}

	el.fab.addEventListener("click", () => togglePanel());
	el.close.addEventListener("click", () => togglePanel(false));
	el.modelSelect.addEventListener("change", updateModelUI);
	el.launchBtn.addEventListener("click", initEngine);
	el.form.addEventListener("submit", (e) => {
		e.preventDefault();
		sendMessage(el.input.value);
	});
	el.stop.addEventListener("click", async () => {
		if (engine && isGenerating) {
			try { await engine.interruptGenerate(); } catch (_) {}
		}
	});
	el.reset.addEventListener("click", async () => {
		if (!engine || isGenerating) return;
		await engine.resetChat();
		conversation = [{ role: "system", content: getSystemPrompt(MODELS[activeModelId].label) }];
		el.msgs.innerHTML = "";
		appendMessage("assistant", "Conversation réinitialisée !");
	});
	el.clear.addEventListener("click", async () => {
		if (isGenerating) return;
		if (!window.confirm(`Supprimer ${MODELS[activeModelId].label} du cache navigateur ?`)) return;
		if (engine) {
			await engine.unload();
			engine = null;
		}
		const webllm = await loadWebLLM();
		if (typeof webllm.deleteModelAllInfoInCache === "function") {
			await webllm.deleteModelAllInfoInCache(activeModelId, webllm.prebuiltAppConfig);
		}
		if ("caches" in window) {
			const keys = await caches.keys();
			await Promise.all(keys.filter((k) => k.toLowerCase().includes("webllm")).map((k) => caches.delete(k)));
		}
		el.msgs.innerHTML = "";
		el.chatZone.classList.add("gw-hidden");
		el.launchZone.classList.remove("gw-hidden");
		el.progWrap.classList.add("gw-hidden");
		el.launchBtn.disabled = false;
		el.modelSelect.disabled = false;
	});

	function syncPositionWithPwaBanner() {
		const banner = document.querySelector(".pwa-floating-banner");
		const inner = document.getElementById("installBanner");
		let offsetBottom = 20;

		if (banner && !banner.classList.contains("is-dismissed")) {
			const bannerStyle = window.getComputedStyle(banner);
			const innerVisible = !inner || (window.getComputedStyle(inner).display !== "none" && window.getComputedStyle(inner).visibility !== "hidden");
			if (bannerStyle.display !== "none" && bannerStyle.visibility !== "hidden" && bannerStyle.opacity !== "0" && innerVisible) {
				const rect = banner.getBoundingClientRect();
				if (rect.height > 0 && rect.width > 0) {
					const closeBtn = banner.querySelector(".pwa-close-btn");
					let topEdge = rect.top;
					if (closeBtn) {
						const closeRect = closeBtn.getBoundingClientRect();
						if (closeRect.height > 0) {
							topEdge = Math.min(topEdge, closeRect.top);
						}
					}
					offsetBottom = Math.max(20, Math.ceil(window.innerHeight - topEdge + 14));
				}
			}
		}

		el.fab.style.insetBlockEnd = offsetBottom + "px";
		el.panel.style.insetBlockEnd = (offsetBottom + 70) + "px";
	}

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
	updateModelUI();
})();
