(() => {
	"use strict";

	const MODELS = {
		"gemma3-1b-it-q4f16_1-MLC": {
			label: "Gemma 3 1B",
			badge: "Gemma 3 1B (q4f16)",
			sizeLabel: "~800 Mo",
			heavy: false,
			note: "Recommandé par défaut : bon équilibre entre rapidité, légèreté et qualité."
		},
		"Ministral-3-3B-Instruct-2512-BF16-q4f16_1-MLC": {
			label: "Ministral 3 3B",
			badge: "Ministral 3 3B (q4f16)",
			sizeLabel: "~2,8 Go",
			heavy: true,
			note: "⚠️ Modèle lourd (~2,8 Go · 4–5 Go de VRAM recommandés) : réservé aux PC puissants, déconseillé sur smartphone."
		}
	};
	const DEFAULT_MODEL_ID = "gemma3-1b-it-q4f16_1-MLC";
	const WEBLLM_CDN = "https://esm.run/@mlc-ai/web-llm";
	const SEARCH_INDEX_URL = "../../search-index.json";
	const SITE_ORIGIN = "https://www.gaillard-thierry.fr";
	const STOP_WORDS = new Set([
		"les", "des", "une", "dans", "pour", "par", "sur", "avec", "sans", "plus", "moins",
		"que", "qui", "quoi", "quel", "quelle", "quels", "quelles", "comment", "pourquoi",
		"est", "sont", "etre", "avoir", "faire", "peut", "peux", "veux", "voudrais",
		"mon", "ton", "son", "mes", "tes", "ses", "nos", "vos", "leur", "leurs",
		"moi", "toi", "lui", "elle", "nous", "vous", "ils", "elles", "ces", "cet", "cette",
		"aux", "pas", "tout", "tous", "toute", "toutes", "mais", "donc", "car", "comme",
		"aussi", "tres", "bien", "site", "page", "thierry", "gaillard", "gathea"
	]);

	function getSelectedModelId() {
		return (els.modelSelect && MODELS[els.modelSelect.value]) ? els.modelSelect.value : DEFAULT_MODEL_ID;
	}

	function getSystemPrompt(modelLabel) {
		return [
			"Tu es Gathea, l'assistant IA 100 % local créé par Thierry P. Gaillard.",
			`Tu fonctionnes entièrement dans le navigateur de l'utilisateur grâce à WebLLM, WebGPU et au modèle ${modelLabel}. Aucune question n'est envoyée vers un serveur Cloud.`,
			"Tu réponds toujours en français clair, chaleureux, concis et structuré.",
			"Si des extraits du site de Thierry P. Gaillard te sont fournis avec la question, appuie-toi en priorité sur eux pour répondre fidèlement et n'invente jamais d'URL ou de chiffre absent.",
			"Si on te demande qui t'a créé ou ce que fait Thierry P. Gaillard, explique qu'il est chef de projet digital et consultant (SEO, UX, marketing digital, IA générative, pilotage de projets web pour TPE/PME).",
			"Ne prétends pas accéder à Internet ou à des données en temps réel. Si tu n'es pas sûr d'une information, dis-le honnêtement."
		].join(" ");
	}

	const els = {
		gpuStatus: document.getElementById("gpuStatus"),
		f16Status: document.getElementById("f16Status"),
		modelStatus: document.getElementById("modelStatus"),
		ragStatus: document.getElementById("ragStatus"),
		modelArchBadge: document.getElementById("modelArchBadge"),
		modelSubtitle: document.getElementById("gatheaModelSubtitle"),
		modelSelect: document.getElementById("gatheaModelSelect"),
		modelNote: document.getElementById("gatheaModelNote"),
		launchZone: document.getElementById("gatheaLaunchZone"),
		launchBtn: document.getElementById("launchGatheaBtn"),
		launchWarning: document.getElementById("launchWarning"),
		progressWrap: document.getElementById("gatheaProgressWrap"),
		progressBar: document.getElementById("gatheaProgressBar"),
		progressLabel: document.getElementById("gatheaProgressLabel"),
		progressPercent: document.getElementById("gatheaProgressPercent"),
		chatBox: document.getElementById("gatheaChatBox"),
		messages: document.getElementById("gatheaMessages"),
		form: document.getElementById("gatheaForm"),
		input: document.getElementById("gatheaInput"),
		sendBtn: document.getElementById("gatheaSendBtn"),
		stopBtn: document.getElementById("gatheaStopBtn"),
		resetBtn: document.getElementById("gatheaResetBtn"),
		clearCacheBtn: document.getElementById("gatheaClearCacheBtn"),
		avatarStatus: document.getElementById("gatheaAvatarFrame"),
		widgetCard: document.getElementById("gatheaWidgetCard"),
		floatingPlaceholder: document.getElementById("gatheaFloatingPlaceholder"),
		toggleFloatBtn: document.getElementById("gatheaToggleFloatBtn"),
		closeFloatBtn: document.getElementById("gatheaCloseFloatBtn"),
		dockBackBtn: document.getElementById("gatheaDockBackBtn"),
		fab: document.getElementById("gatheaFab"),
		suggestions: document.querySelectorAll(".gathea-suggestion-btn")
	};

	let webllmModule = null;
	let engine = null;
	let searchIndex = null;
	let activeModelId = DEFAULT_MODEL_ID;
	let isGenerating = false;
	let isLoading = false;
	let conversation = [];

	function normalizeText(str) {
		return (str || "")
			.toLowerCase()
			.normalize("NFD")
			.replace(/[\u0300-\u036f]/g, "");
	}

	async function loadSearchIndex() {
		if (searchIndex) return searchIndex;
		try {
			const resp = await fetch(SEARCH_INDEX_URL);
			if (!resp.ok) throw new Error("HTTP " + resp.status);
			searchIndex = await resp.json();
			setBadge(els.ragStatus, `${searchIndex.length} pages`, "status-granted");
		} catch (_) {
			searchIndex = [];
			setBadge(els.ragStatus, "Indisponible", "status-warn");
		}
		return searchIndex;
	}

	function retrieveContext(query, limit = 3) {
		if (!searchIndex || !searchIndex.length) return [];
		const normalized = normalizeText(query);
		const terms = normalized
			.split(/[^a-z0-9]+/)
			.filter((w) => w.length > 2 && !STOP_WORDS.has(w));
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
			if (score > 0 && matched > 0) {
				score += matched * 3;
				scored.push({ item, score });
			}
		}
		scored.sort((a, b) => b.score - a.score);
		return scored.slice(0, limit).map((entry) => entry.item);
	}

	function appendSources(replyTextNode, sources) {
		if (!sources || !sources.length || !replyTextNode || !replyTextNode.parentElement) return;
		const wrap = document.createElement("div");
		wrap.className = "chat-sources";
		const label = document.createElement("span");
		label.className = "chat-sources-label";
		label.textContent = "Sources du site :";
		wrap.appendChild(label);

		for (const src of sources) {
			const a = document.createElement("a");
			a.className = "chat-source-link";
			a.href = src.u.startsWith("http") ? src.u : SITE_ORIGIN + src.u;
			a.target = "_blank";
			a.rel = "noopener noreferrer";
			a.textContent = src.t;
			wrap.appendChild(a);
		}
		replyTextNode.parentElement.appendChild(wrap);
		els.messages.scrollTop = els.messages.scrollHeight;
	}

	function updateModelUI() {
		const modelId = getSelectedModelId();
		const info = MODELS[modelId];
		if (els.modelArchBadge) els.modelArchBadge.textContent = info.badge;
		if (els.modelSubtitle) {
			els.modelSubtitle.textContent = `🔒 Exécution locale dans votre navigateur • ${info.label} (WebGPU)`;
		}
		if (els.launchBtn && !isLoading) {
			els.launchBtn.textContent = `🚀 Télécharger et lancer Gathea (${info.sizeLabel})`;
		}
		if (els.modelNote) {
			els.modelNote.textContent = info.note;
			els.modelNote.classList.toggle("model-note--heavy", info.heavy);
		}
	}

	function setBadge(el, text, variant) {
		if (!el) return;
		el.textContent = text;
		el.className = "status-tag " + variant;
	}

	function setAvatarState(state) {
		if (!els.avatarStatus) return;
		els.avatarStatus.dataset.state = state;
	}

	function appendMessage(role, text) {
		const item = document.createElement("div");
		item.className = role === "user" ? "chat-msg chat-msg--user" : "chat-msg chat-msg--bot";

		if (role === "assistant") {
			const avatar = document.createElement("img");
			avatar.src = "../../images/outils/gathea-avatar.png";
			avatar.alt = "Gathea";
			avatar.width = 36;
			avatar.height = 36;
			avatar.className = "chat-msg-avatar";
			item.appendChild(avatar);
		}

		const bubble = document.createElement("div");
		bubble.className = "chat-bubble";

		const author = document.createElement("span");
		author.className = "chat-author";
		author.textContent = role === "user" ? "Vous" : "Gathea • Local";

		const content = document.createElement("p");
		content.className = "chat-text";
		content.textContent = text;

		bubble.appendChild(author);
		bubble.appendChild(content);
		item.appendChild(bubble);
		els.messages.appendChild(item);
		els.messages.scrollTop = els.messages.scrollHeight;

		return content;
	}

	function showWarning(msg) {
		if (!els.launchWarning) return;
		els.launchWarning.textContent = msg;
		els.launchWarning.hidden = false;
	}

	async function checkWebGPU() {
		if (!("gpu" in navigator)) {
			setBadge(els.gpuStatus, "Non supporté", "status-warn");
			setBadge(els.f16Status, "Indisponible", "status-warn");
			showWarning("Votre navigateur ne supporte pas WebGPU. Essayez une version récente de Chrome, Edge ou un navigateur compatible WebGPU pour lancer Gathea localement.");
			if (els.launchBtn) els.launchBtn.disabled = true;
			return false;
		}

		try {
			const adapter = await navigator.gpu.requestAdapter();
			if (!adapter) {
				setBadge(els.gpuStatus, "Adaptateur absent", "status-warn");
				setBadge(els.f16Status, "Indisponible", "status-warn");
				showWarning("Aucun GPU compatible WebGPU n'a été détecté sur cet appareil. Votre matériel ne permet pas d'installer le chatbot Gathea. Désolé.");
				if (els.launchBtn) els.launchBtn.disabled = true;
				return false;
			}

			setBadge(els.gpuStatus, "Compatible", "status-granted");
			const hasF16 = adapter.features && adapter.features.has("shader-f16");
			if (hasF16) {
				setBadge(els.f16Status, "Actif (optimal)", "status-granted");
			} else {
				setBadge(els.f16Status, "Absent", "status-warn");
				showWarning("Votre GPU ne signale pas la fonction shader-f16 requise par la variante q4f16_1 de Gemma 3 1B. Le chargement peut échouer sur cet appareil.");
			}
			return true;
		} catch (err) {
			setBadge(els.gpuStatus, "Erreur GPU", "status-warn");
			setBadge(els.f16Status, "Inconnu", "status-warn");
			showWarning("Impossible d'interroger WebGPU : " + (err?.message || String(err)));
			return false;
		}
	}

	async function loadWebLLMModule() {
		if (!webllmModule) {
			webllmModule = await import(WEBLLM_CDN);
		}
		return webllmModule;
	}

	async function initGathea() {
		if (isLoading || engine) return;
		const selectedId = getSelectedModelId();
		const selectedInfo = MODELS[selectedId];
		activeModelId = selectedId;

		isLoading = true;
		els.launchBtn.disabled = true;
		if (els.modelSelect) els.modelSelect.disabled = true;
		if (els.launchWarning) els.launchWarning.hidden = true;
		els.progressWrap.hidden = false;
		setBadge(els.modelStatus, "Chargement…", "status-blue");
		setAvatarState("thinking");

		try {
			const [webllm] = await Promise.all([loadWebLLMModule(), loadSearchIndex()]);
			const worker = new Worker(new URL("./gathea-worker.js", import.meta.url), {
				type: "module"
			});

			engine = await webllm.CreateWebWorkerMLCEngine(worker, activeModelId, {
				initProgressCallback: (report) => {
					const pct = Math.round((report.progress || 0) * 100);
					els.progressBar.style.width = pct + "%";
					els.progressBar.setAttribute("aria-valuenow", String(pct));
					els.progressPercent.textContent = pct + "%";
					els.progressLabel.textContent = report.text || "Préparation du modèle local…";
				}
			});

			setBadge(els.modelStatus, "Prêt (en local)", "status-granted");
			setAvatarState("ready");
			els.launchZone.hidden = true;
			els.chatBox.hidden = false;
			els.clearCacheBtn.hidden = false;
			els.input.focus();

			conversation = [{ role: "system", content: getSystemPrompt(selectedInfo.label) }];
			appendMessage(
				"assistant",
				`Bonjour ! Je suis Gathea (${selectedInfo.label}). Je tourne maintenant à 100 % sur votre appareil : aucune de vos questions n'est envoyée vers le Cloud. De quoi voulez-vous parler ?`
			);
		} catch (err) {
			engine = null;
			setBadge(els.modelStatus, "Échec", "status-warn");
			setAvatarState("idle");
			els.launchBtn.disabled = false;
			if (els.modelSelect) els.modelSelect.disabled = false;
			showWarning("Le chargement de Gathea a échoué : " + (err?.message || String(err)) + ". Vérifiez votre connexion, l'espace disponible et la compatibilité WebGPU/shader-f16.");
		} finally {
			isLoading = false;
		}
	}

	async function sendMessage(rawText) {
		const text = rawText.trim();
		if (!text || !engine || isGenerating) return;

		isGenerating = true;
		els.input.value = "";
		els.input.disabled = true;
		els.sendBtn.disabled = true;
		els.stopBtn.hidden = false;
		setAvatarState("thinking");

		appendMessage("user", text);
		const matchedSources = retrieveContext(text, 3);
		const recentHistory = conversation.slice(-6);
		let promptForModel = text;
		if (matchedSources.length) {
			const contextText = matchedSources
				.map((item, idx) => {
					const excerpt = (item.d || "") + " " + (item.b || "").slice(0, 260);
					return `[${idx + 1}] ${item.t} (${SITE_ORIGIN}${item.u})\n${excerpt.trim()}`;
				})
				.join("\n\n");
			promptForModel = `Extraits pertinents du site de Thierry P. Gaillard :\n${contextText}\n\nQuestion de l'utilisateur : ${text}\nRéponds en t'appuyant sur ces extraits si utiles, de façon concise.`;
		}
		const requestMessages = [
			conversation[0] || { role: "system", content: getSystemPrompt(MODELS[activeModelId].label) },
			...recentHistory.slice(1),
			{ role: "user", content: promptForModel }
		];
		conversation.push({ role: "user", content: text });

		const replyNode = appendMessage("assistant", "…");
		let fullReply = "";

		try {
			const chunks = await engine.chat.completions.create({
				messages: requestMessages,
				temperature: 0.6,
				max_tokens: 512,
				stream: true
			});

			for await (const chunk of chunks) {
				const delta = chunk.choices?.[0]?.delta?.content || "";
				if (delta) {
					fullReply += delta;
					replyNode.textContent = fullReply;
					els.messages.scrollTop = els.messages.scrollHeight;
				}
			}

			if (!fullReply.trim()) {
				replyNode.textContent = "(Génération interrompue.)";
			} else {
				conversation.push({ role: "assistant", content: fullReply });
				appendSources(replyNode, matchedSources);
			}
		} catch (err) {
			replyNode.textContent = "Erreur pendant la génération locale : " + (err?.message || String(err));
		} finally {
			isGenerating = false;
			els.input.disabled = false;
			els.sendBtn.disabled = false;
			els.stopBtn.hidden = true;
			setAvatarState("ready");
			els.input.focus();
		}
	}

	async function stopGeneration() {
		if (!engine || !isGenerating) return;
		try {
			await engine.interruptGenerate();
		} catch (_) {
			// Ignorer si déjà arrêté
		}
	}

	async function resetConversation() {
		if (!engine || isGenerating) return;
		await engine.resetChat();
		conversation = [{ role: "system", content: getSystemPrompt(MODELS[activeModelId].label) }];
		els.messages.innerHTML = "";
		appendMessage(
			"assistant",
			"Conversation réinitialisée ! Je reste 100 % en local sur votre appareil. Quelle est votre question ?"
		);
		els.input.focus();
	}

	async function clearModelCache() {
		if (isGenerating) return;
		const modelInfo = MODELS[activeModelId];
		const confirmed = window.confirm(
			`Supprimer le modèle ${modelInfo.label} du cache de votre navigateur pour libérer l'espace disque ? Il faudra le retélécharger si vous relancez Gathea.`
		);
		if (!confirmed) return;

		setBadge(els.modelStatus, "Suppression…", "status-blue");
		try {
			if (engine) {
				await engine.unload();
				engine = null;
			}
			const webllm = await loadWebLLMModule();
			if (typeof webllm.deleteModelAllInfoInCache === "function") {
				await webllm.deleteModelAllInfoInCache(activeModelId, webllm.prebuiltAppConfig);
			}
			if ("caches" in window) {
				const keys = await caches.keys();
				await Promise.all(
					keys.filter((k) => k.toLowerCase().includes("webllm")).map((k) => caches.delete(k))
				);
			}

			els.messages.innerHTML = "";
			els.chatBox.hidden = true;
			els.clearCacheBtn.hidden = true;
			els.launchZone.hidden = false;
			els.progressWrap.hidden = true;
			els.progressBar.style.width = "0%";
			els.progressPercent.textContent = "0%";
			els.launchBtn.disabled = false;
			if (els.modelSelect) els.modelSelect.disabled = false;
			setBadge(els.modelStatus, "Cache vidé", "status-blue");
			setAvatarState("idle");
		} catch (err) {
			setBadge(els.modelStatus, "Erreur cache", "status-warn");
			showWarning("Impossible de vider complètement le cache : " + (err?.message || String(err)));
		}
	}

	function setFloatingMode(active) {
		if (!els.widgetCard) return;
		els.widgetCard.classList.toggle("is-floating", active);
		els.widgetCard.hidden = false;
		if (els.floatingPlaceholder) els.floatingPlaceholder.hidden = !active;
		if (els.toggleFloatBtn) {
			els.toggleFloatBtn.hidden = active;
			els.toggleFloatBtn.setAttribute("aria-pressed", String(active));
		}
		if (els.closeFloatBtn) els.closeFloatBtn.hidden = !active;
		if (els.fab) els.fab.setAttribute("aria-expanded", String(active));
	}

	function toggleFloatingFromFab() {
		if (!els.widgetCard) return;
		const isFloating = els.widgetCard.classList.contains("is-floating");
		if (isFloating && !els.widgetCard.hidden) {
			els.widgetCard.hidden = true;
			if (els.fab) els.fab.setAttribute("aria-expanded", "false");
		} else {
			setFloatingMode(true);
		}
	}

	document.addEventListener("DOMContentLoaded", () => {
		updateModelUI();
		checkWebGPU();

		if (els.modelSelect) {
			els.modelSelect.addEventListener("change", updateModelUI);
		}

		if (els.toggleFloatBtn) {
			els.toggleFloatBtn.addEventListener("click", () => setFloatingMode(true));
		}
		if (els.dockBackBtn) {
			els.dockBackBtn.addEventListener("click", () => setFloatingMode(false));
		}
		if (els.closeFloatBtn) {
			els.closeFloatBtn.addEventListener("click", () => {
				els.widgetCard.hidden = true;
				if (els.fab) els.fab.setAttribute("aria-expanded", "false");
			});
		}
		if (els.fab) {
			els.fab.addEventListener("click", toggleFloatingFromFab);
		}

		if (els.launchBtn) {
			els.launchBtn.addEventListener("click", initGathea);
		}
		if (els.form) {
			els.form.addEventListener("submit", (e) => {
				e.preventDefault();
				sendMessage(els.input.value);
			});
		}
		if (els.stopBtn) {
			els.stopBtn.addEventListener("click", stopGeneration);
		}
		if (els.resetBtn) {
			els.resetBtn.addEventListener("click", resetConversation);
		}
		if (els.clearCacheBtn) {
			els.clearCacheBtn.addEventListener("click", clearModelCache);
		}
		els.suggestions.forEach((btn) => {
			btn.addEventListener("click", () => {
				const prompt = btn.getAttribute("data-prompt") || btn.textContent;
				sendMessage(prompt);
			});
		});
	});
})();
