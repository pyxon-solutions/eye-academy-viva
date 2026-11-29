import OpenAI from "openai";
import { zodTextFormat } from "openai/helpers/zod";
import type { z } from "zod";

/**
 * Model choices, in one place so the write-up and the code agree.
 * - reasoning: intent parsing, the follow-up question and the revision point.
 *   gpt-4.1-mini: strict structured output, low latency, cheap enough for a demo.
 * - transcribe: speech-to-text for the trainee's turn.
 * - revision: the end-of-viva revision point. gpt-4.1: it has to judge which gap
 *   in the answer matters most (labelling candidates reliably); mini mislabelled
 *   the safety issue. Runs once per viva, so the extra latency and cost are small.
 * - tts: the examiner's voice; steerable tone via `instructions`, streams MP3.
 */
export const MODELS = {
	reasoning: "gpt-4.1-mini",
	revision: "gpt-4.1",
	transcribe: "gpt-4o-transcribe",
	tts: "gpt-4o-mini-tts",
} as const;

let client: OpenAI | undefined;
export const openai = () => {
	client ??= new OpenAI(); // reads OPENAI_API_KEY
	return client;
};

/** A structured-output call. Injected into the viva logic so tests can stub it. */
export type StructuredLLM = <S extends z.ZodType>(args: {
	name: string;
	schema: S;
	instructions: string;
	input: string;
	/** Defaults to MODELS.reasoning. */
	model?: string;
}) => Promise<z.infer<S>>;

export const openaiStructured: StructuredLLM = async ({
	name,
	schema,
	instructions,
	input,
	model = MODELS.reasoning,
}) => {
	const res = await openai().responses.parse({
		model,
		instructions,
		input,
		temperature: 0.2,
		text: { format: zodTextFormat(schema, name) },
	});
	if (!res.output_parsed) throw new Error(`No structured output for ${name}`);
	return res.output_parsed as z.infer<typeof schema>;
};

/** Biases the decoder towards the vocabulary trainees actually use. */
export const STT_PROMPT =
	"Ophthalmology viva. Terms: intraocular pressure, IOP, gonioscopy, Van Herick, RAPD, fundus, cup-to-disc, OCT, axial length, acetazolamide, pilocarpine, iridotomy, LPI.";

const words = (s: string) =>
	s
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, " ")
		.trim();

/**
 * On silent or unclear audio the transcription model can return its own prompt
 * (sometimes wrapped as "context: ### … ###") instead of what was said. Treat
 * that as nothing heard, so the client asks the trainee to try again rather
 * than sending the prompt to the examiner as their turn.
 */
export function cleanTranscript(text: string): string {
	const t = text.trim();
	return words(t).includes(words(STT_PROMPT.slice(0, 40))) ? "" : t;
}

export async function transcribe(audio: File): Promise<string> {
	const res = await openai().audio.transcriptions.create({
		model: MODELS.transcribe,
		file: audio,
		language: "en",
		prompt: STT_PROMPT,
	});
	return cleanTranscript(res.text);
}
