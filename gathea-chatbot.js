(() => {
	"use strict";

	// Remplacez par l'URL de votre Cloudflare Worker une fois déployé :
	// ex. "https://gathea-chatbot-api.votre-compte.workers.dev"
	const WORKER_API_URL = "https://gathea-chatbot-api.gathea69.workers.dev";

	const RAG_INDEX_URL = "./gathea-rag-index.json";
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

	const els = {
		apiStatus: document.getElementById("apiStatus"),
		ragStatus: document.getElementById("ragStatus"),
		messages: document.getElementById("gatheaMessages"),
		form: document.getElementById("gatheaForm"),
		input: document.getElementById("gatheaInput"),
		sendBtn: document.getElementById("gatheaSendBtn"),
		resetBtn: document.getElementById("gatheaResetBtn"),
		avatarFrame: document.getElementById("gatheaAvatarFrame"),
		widgetCard: document.getElementById("gatheaWidgetCard"),
		floatingPlaceholder: document.getElementById("gatheaFloatingPlaceholder"),
		toggleFloatBtn: document.getElementById("gatheaToggleFloatBtn"),
		closeFloatBtn: document.getElementById("gatheaCloseFloatBtn"),
		dockBackBtn: document.getElementById("gatheaDockBackBtn"),
		fab: document.getElementById("gatheaFab"),
		suggestions: document.querySelectorAll(".gathea-suggestion-btn")
	};

	let ragIndex = null;
	let isBusy = false;
	let conversation = [];
	let lastTopicTerms = [];

	function normalizeText(str) {
		return (str || "")
			.toLowerCase()
			.normalize("NFD")
			.replace(/[\u0300-\u036f]/g, "");
	}

	function setBadge(el, text, variant) {
		if (!el) return;
		el.textContent = text;
		el.className = "status-tag " + variant;
	}

	function setAvatarState(state) {
		if (els.avatarFrame) els.avatarFrame.dataset.state = state;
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

	async function loadRagIndex() {
		if (ragIndex) return ragIndex;
		try {
			const resp = await fetch(RAG_INDEX_URL);
			if (!resp.ok) throw new Error("HTTP " + resp.status);
			ragIndex = await resp.json();
			setBadge(els.ragStatus, `${ragIndex.length} extraits`, "status-granted");
		} catch (_) {
			ragIndex = [];
			setBadge(els.ragStatus, "Indisponible", "status-warn");
		}
		return ragIndex;
	}

	function hasWord(haystack, term) {
		if (term.length <= 2) {
			return new RegExp(`(^|[^a-z0-9])${term}([^a-z0-9]|$)`).test(haystack);
		}
		return haystack.includes(term);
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

		// Suivi de conversation : si la question est courte (« Quand ? », « Où ? »), réutiliser le sujet précédent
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

			if (terms.length >= 2 && (x.includes(phrase) || s.includes(phrase) || t.includes(phrase))) {
				score += 22;
			}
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
			if (prioritizeProfile && item.u && item.u.startsWith("/a-propos/")) {
				score += 20;
			}
			if (score >= 9) {
				scored.push({ item, score: score + matched * 2 });
			}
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
		const item = document.createElement("div");
		item.className = role === "user" ? "chat-msg chat-msg--user" : "chat-msg chat-msg--bot";

		const bubble = document.createElement("div");
		bubble.className = "chat-bubble";

		const author = document.createElement("span");
		author.className = "chat-author";
		author.textContent = role === "user" ? "Vous" : "Gathea";

		const content = document.createElement("p");
		content.className = "chat-text";
		content.textContent = text;

		bubble.appendChild(author);
		bubble.appendChild(content);
		item.appendChild(bubble);
		els.messages.appendChild(item);
		if (role === "user") {
			els.messages.scrollTop = els.messages.scrollHeight;
		} else {
			scrollToMessageTop(item);
		}

		return content;
	}

	function scrollToMessageTop(msgEl) {
		if (!els.messages || !msgEl) return;
		els.messages.scrollTop = Math.max(0, msgEl.offsetTop - 8);
	}

	function isFallbackContactReply(text) {
		return /n['’]ai\s+pas\s+cette\s+information|ne\s+dispose\s+pas\s+de\s+cette\s+information|consulter\s+la\s+page\s+contact/i.test(text || "");
	}

	function appendBestSource(replyTextNode, sources) {
		if (!sources.length || !replyTextNode || !replyTextNode.parentElement) return;
		const best = sources[0];
		if (!best || best.score < 16) return;
		const wrap = document.createElement("div");
		wrap.className = "chat-sources";
		const label = document.createElement("span");
		label.className = "chat-sources-label";
		label.textContent = "En savoir plus :";
		wrap.appendChild(label);

		const a = document.createElement("a");
		a.className = "chat-source-link";
		a.href = best.item.u.startsWith("http") ? best.item.u : SITE_ORIGIN + best.item.u;
		a.target = "_blank";
		a.rel = "noopener noreferrer";
		a.textContent = best.item.t;
		wrap.appendChild(a);
		replyTextNode.parentElement.appendChild(wrap);
	}

	async function sendMessage(rawText) {
		const text = rawText.trim();
		if (!text || isBusy) return;

		isBusy = true;
		els.input.value = "";
		els.input.disabled = true;
		els.sendBtn.disabled = true;
		setAvatarState("thinking");

		appendMessage("user", text);

		if (isIdentityOrGreeting(text)) {
			const intro = "Bonjour ! Je suis Gathea, l'assistant IA du site de Thierry P. Gaillard. Posez-moi vos questions sur son parcours, ses expériences (ex. American Express, Stradige), ses compétences en IA/SEO ou ses outils.";
			appendMessage("assistant", intro);
			conversation.push({ role: "user", content: text }, { role: "assistant", content: intro });
			isBusy = false;
			els.input.disabled = false;
			els.sendBtn.disabled = false;
			setAvatarState("ready");
			els.input.focus();
			return;
		}

		if (isContactQuery(text)) {
			const contactReply = "Pour contacter Thierry P. Gaillard, vous pouvez utiliser le formulaire disponible sur sa page Contact.";
			const contactNode = appendMessage("assistant", contactReply);
			appendBestSource(contactNode, [{ item: { u: "/contact.html", t: "Contacter Thierry P. Gaillard" }, score: 100 }]);
			conversation.push({ role: "user", content: text }, { role: "assistant", content: contactReply });
			isBusy = false;
			els.input.disabled = false;
			els.sendBtn.disabled = false;
			setAvatarState("ready");
			els.input.focus();
			return;
		}

		await loadRagIndex();
		const sources = retrieveContext(text, 4);
		let prompt = text;
		if (sources.length) {
			const ctx = sources
				.map((e, i) => {
					const s = e.item;
					const heading = s.s ? ` — ${s.s}` : "";
					return `[${i + 1}] ${s.t}${heading}\n${s.x}`;
				})
				.join("\n\n");
			prompt = `Extraits exacts du site de Thierry P. Gaillard :\n${ctx}\n\nQuestion du visiteur : ${text}`;
		}

		const payloadMessages = [
			...conversation.slice(-6),
			{ role: "user", content: prompt }
		];

		const replyNode = appendMessage("assistant", "Réflexion…");

		if (!WORKER_API_URL) {
			replyNode.textContent = "L'API Cloudflare Workers AI n'est pas encore connectée (renseignez WORKER_API_URL dans gathea-chatbot.js après déploiement du Worker).";
			if (sources.length) appendBestSource(replyNode, sources);
			isBusy = false;
			els.input.disabled = false;
			els.sendBtn.disabled = false;
			setAvatarState("ready");
			els.input.focus();
			return;
		}

		try {
			const resp = await fetch(WORKER_API_URL, {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ lang: "fr", messages: payloadMessages })
			});
			const data = await resp.json();
			if (!resp.ok || !data.reply) {
				throw new Error(data.error || "HTTP " + resp.status);
			}
			replyNode.textContent = data.reply;
			conversation.push({ role: "user", content: text }, { role: "assistant", content: data.reply });
			if (isFallbackContactReply(data.reply)) {
				appendBestSource(replyNode, [{ item: { u: "/contact.html", t: "Contacter Thierry P. Gaillard" }, score: 100 }]);
			} else {
				appendBestSource(replyNode, sources);
			}
			scrollToMessageTop(replyNode.closest(".chat-msg"));
		} catch (err) {
			replyNode.textContent = "Impossible de joindre Gathea pour le moment : " + (err?.message || String(err));
		} finally {
			isBusy = false;
			els.input.disabled = false;
			els.sendBtn.disabled = false;
			setAvatarState("ready");
			els.input.focus();
		}
	}

	function resetConversation() {
		if (isBusy) return;
		conversation = [];
		lastTopicTerms = [];
		els.messages.innerHTML = "";
		els.input.focus();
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
		if (WORKER_API_URL) {
			setBadge(els.apiStatus, "Connectée", "status-granted");
			setAvatarState("ready");
		} else {
			setBadge(els.apiStatus, "En attente URL Worker", "status-warn");
		}
		loadRagIndex();

		if (els.form) {
			els.form.addEventListener("submit", (e) => {
				e.preventDefault();
				sendMessage(els.input.value);
			});
		}
		if (els.resetBtn) {
			els.resetBtn.addEventListener("click", resetConversation);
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
		els.suggestions.forEach((btn) => {
			btn.addEventListener("click", () => {
				const prompt = btn.getAttribute("data-prompt") || btn.textContent;
				sendMessage(prompt);
			});
		});

		function syncPositionWithPwaBanner() {
			const banner = document.querySelector(".pwa-floating-banner");
			let offsetBottom = 20;
			if (banner && !banner.classList.contains("is-dismissed")) {
				const st = window.getComputedStyle(banner);
				if (st.display !== "none" && st.visibility !== "hidden" && st.opacity !== "0") {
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
			if (els.fab) els.fab.style.insetBlockEnd = offsetBottom + "px";
			if (els.widgetCard && els.widgetCard.classList.contains("is-floating")) {
				els.widgetCard.style.insetBlockEnd = (offsetBottom + 72) + "px";
			} else if (els.widgetCard) {
				els.widgetCard.style.insetBlockEnd = "";
			}
		}

		const pwaObserver = new MutationObserver(syncPositionWithPwaBanner);
		pwaObserver.observe(document.body, { childList: true, attributes: true, attributeFilter: ["class", "style"], subtree: true });
		window.addEventListener("resize", syncPositionWithPwaBanner);
		setTimeout(syncPositionWithPwaBanner, 150);
		setTimeout(syncPositionWithPwaBanner, 600);
		syncPositionWithPwaBanner();
	});
})();
