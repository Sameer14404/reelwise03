type Options = { signal?: AbortSignal; /** Answers in about 2 seconds instead of 7 or more. For simple questions only. */ quick?: boolean; /** Lets the AI search the web. It decides itself whether to. */ search?: boolean; /** Called with the text so far each time a piece of the answer arrives. Nothing arrives while the AI is thinking. */ onText?: (text: string) => void };

/** Asks Gemini for JSON and returns its text. */
export async function geminiJson(
  { apiKey, model }: { apiKey: string; model: string },
  prompt: string,
  { signal, quick = false, search = false, onText }: Options = {},
): Promise<string> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:${onText ? 'streamGenerateContent?alt=sse' : 'generateContent'}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'x-goog-api-key': apiKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      ...(search && { tools: [{ google_search: {} }] }),
      generationConfig: {
        responseMimeType: 'application/json',
        temperature: 0.7,
        ...(quick && { thinkingConfig: { thinkingLevel: 'low' } }),
      },
    }),
    signal,
  });
  if (!res.ok) {
    throw new Error(`Gemini (${model}) returned ${res.status}: ${(await res.text()).slice(0, 300)}`);
  }
  const text = onText ? await readStream(res, onText) : textOf(await res.json());
  if (!text) throw new Error('Gemini returned an empty response');
  return text;
}

type Chunk = { candidates?: Array<{ content?: { parts?: Array<{ text?: string; thought?: boolean }> } }> };
const textOf = (chunk: Chunk) => (chunk.candidates?.[0]?.content?.parts ?? []).map((p) => (p.thought ? '' : (p.text ?? ''))).join('');

/** The answer comes in pieces, each on a line that starts with "data:". */
async function readStream(res: Response, onText: (text: string) => void): Promise<string> {
  let text = '';
  let rest = '';
  const read = (line: string) => {
    if (!line.startsWith('data:')) return;
    const piece = textOf(JSON.parse(line.slice(5)) as Chunk);
    if (!piece) return;
    text += piece;
    onText(text);
  };
  for await (const part of res.body!.pipeThrough(new TextDecoderStream())) {
    const lines = (rest + part).split(/\r?\n/);
    rest = lines.pop()!;
    lines.forEach(read);
  }
  read(rest);
  return text;
}

export function safeJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return { __invalidJson: text.slice(0, 200) };
  }
}
