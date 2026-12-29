type Options = { signal?: AbortSignal; /** Answers in about 2 seconds instead of 7 or more. For simple questions only. */ quick?: boolean };

/** Asks Gemini for JSON and returns its text. */
export async function geminiJson(
  { apiKey, model }: { apiKey: string; model: string },
  prompt: string,
  { signal, quick = false }: Options = {},
): Promise<string> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'x-goog-api-key': apiKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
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
  const data = (await res.json()) as { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }> };
  const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('');
  if (!text) throw new Error('Gemini returned an empty response');
  return text;
}

export function safeJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return { __invalidJson: text.slice(0, 200) };
  }
}
