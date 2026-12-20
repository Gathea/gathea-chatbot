const DEFAULT_MODEL = "@cf/meta/llama-3.1-8b-instruct-fast";

const ALLOWED_ORIGINS = new Set([
	"https://www.gaillard-thierry.fr",
	"https://gaillard-thierry.fr",
	"https://www.gaillard-thierry.com",
	"https://gaillard-thierry.com",
	"http://localhost:8000",
	"http://localhost:8001",
	"http://127.0.0.1:8000",
	"http://127.0.0.1:8001"
]);

function corsHeaders(origin) {
	const allowed = ALLOWED_ORIGINS.has(origin) ? origin : "https://www.gaillard-thierry.fr";
	return {
		"Access-Control-Allow-Origin": allowed,
		"Access-Control-Allow-Methods": "POST, OPTIONS",
		"Access-Control-Allow-Headers": "Content-Type",
		"Vary": "Origin"
	};
}

function getSystemPrompt(lang) {
	if (lang === "en") {
		return [
			"You are Gathea, the AI assistant created by Thierry P. Gaillard for his website.",
			"Answer in clear, warm, concise, and factual English.",
			"If a visitor asks a second-person question about background (e.g. 'have you worked at…', 'when?'), answer by talking about Thierry P. Gaillard's career.",
			"Rely EXCLUSIVELY on the website excerpts provided in the message (dates, companies, degrees, numbers, tools). Never invent facts, biographies, or URLs.",
			"If no excerpts are provided or if they do not contain the answer with certainty, do not guess from memory: simply say you do not have that information in the site contents and invite the visitor to visit the Contact page."
		].join(" ");
	}
	return [
		"Tu es Gathea, l'assistant IA créé par Thierry P. Gaillard pour son site Web.",
		"Réponds toujours en français clair, chaleureux, concis et factuel (2 à 5 phrases maximum sauf si une liste est utile).",
		"Si le visiteur pose une question à la 2e personne sur le parcours (« avez-vous travaillé… », « quand ? », « vos diplômes »), réponds en parlant du parcours de Thierry P. Gaillard.",
		"Base-toi EXCLUSIVEMENT sur les extraits du site fournis dans le message (dates, entreprises, diplômes, chiffres, outils). N'invente jamais rien, aucune biographie ni aucune URL.",
		"Si aucun extrait du site n'est fourni ou si les extraits ne permettent pas de répondre avec certitude, ne devine pas de mémoire : dis simplement que tu n'as pas cette information dans les contenus du site et propose de consulter la page Contact."
	].join(" ");
}

export default {
	async fetch(request, env) {
		const origin = request.headers.get("Origin") || "";
		const headers = corsHeaders(origin);

		if (request.method === "OPTIONS") {
			return new Response(null, { status: 204, headers });
		}

		if (request.method !== "POST") {
			return new Response(JSON.stringify({ error: "Method not allowed" }), {
				status: 405,
				headers: { ...headers, "Content-Type": "application/json" }
			});
		}

		if (origin && !ALLOWED_ORIGINS.has(origin)) {
			return new Response(JSON.stringify({ error: "Origin not allowed" }), {
				status: 403,
				headers: { ...headers, "Content-Type": "application/json" }
			});
		}

		try {
			const payload = await request.json();
			const lang = payload.lang === "en" ? "en" : "fr";
			const rawMessages = Array.isArray(payload.messages) ? payload.messages : [];
			const safeMessages = rawMessages
				.filter((m) => m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string")
				.slice(-8)
				.map((m) => ({ role: m.role, content: m.content.slice(0, 3500) }));

			if (!safeMessages.length) {
				return new Response(JSON.stringify({ error: "Empty messages" }), {
					status: 400,
					headers: { ...headers, "Content-Type": "application/json" }
				});
			}

			const model = typeof env.MODEL_ID === "string" && env.MODEL_ID.trim()
				? env.MODEL_ID.trim()
				: DEFAULT_MODEL;

			const aiResult = await env.AI.run(model, {
				messages: [{ role: "system", content: getSystemPrompt(lang) }, ...safeMessages],
				max_tokens: 450,
				temperature: 0.15
			});

			const reply = (aiResult && typeof aiResult.response === "string")
				? aiResult.response.trim()
				: "";

			return new Response(JSON.stringify({ reply, model }), {
				status: 200,
				headers: { ...headers, "Content-Type": "application/json" }
			});
		} catch (err) {
			return new Response(JSON.stringify({ error: err?.message || "Internal error" }), {
				status: 500,
				headers: { ...headers, "Content-Type": "application/json" }
			});
		}
	}
};
