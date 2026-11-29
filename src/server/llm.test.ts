import { describe, expect, it } from "vitest";
import { cleanTranscript, STT_PROMPT } from "./llm";

describe("cleanTranscript", () => {
	it("keeps what the trainee said", () => {
		expect(cleanTranscript("  What are the intraocular pressures? ")).toBe(
			"What are the intraocular pressures?",
		);
	});

	it("drops the prompt echoed back on silent audio", () => {
		expect(cleanTranscript(STT_PROMPT)).toBe("");
		expect(cleanTranscript(`context: ###\n${STT_PROMPT}\n###`)).toBe("");
	});

	it("keeps a turn that only uses the prompt's vocabulary", () => {
		expect(cleanTranscript("Can I have the gonioscopy and the IOP?")).toBe(
			"Can I have the gonioscopy and the IOP?",
		);
	});
});
