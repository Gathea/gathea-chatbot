import { bindings, defineConfig } from "cf/config";

export default defineConfig({
	worker: {
		name: "gathea-chatbot-api",
		compatibilityDate: "2026-12-01",
		entrypoint: "src/index.js",
		env: {
			AI: bindings.ai({}),
		},
	},
});
