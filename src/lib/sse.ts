// SSE 流解析工具
export async function parseSSEStream(
  response: Response,
  onDelta: (content: string) => void,
  onSessionId?: (id: string) => void
): Promise<string> {
  const reader = response.body?.getReader();
  if (!reader) throw new Error("No response body");

  const decoder = new TextDecoder();
  let fullContent = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    const chunk = decoder.decode(value, { stream: true });
    const lines = chunk.split("\n");

    for (const line of lines) {
      if (line.startsWith("event: session")) continue;

      if (line.startsWith("data: ")) {
        const data = line.slice(6);
        if (data === "[DONE]") continue;

        try {
          const parsed = JSON.parse(data);

          // Session ID
          if (parsed.sessionId && onSessionId) {
            onSessionId(parsed.sessionId);
            continue;
          }

          // Delta content
          if (parsed.choices?.[0]?.delta?.content) {
            const delta = parsed.choices[0].delta.content;
            fullContent += delta;
            onDelta(delta);
          }
        } catch {
          // Skip non-JSON lines
        }
      }
    }
  }

  return fullContent;
}

// 调用 Chat API 并获取完整响应
export async function chatComplete(
  message: string,
  systemPrompt?: string,
  playerContext?: { playerId: string; gameId: string }
): Promise<string> {
  const response = await fetch("/api/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ message, systemPrompt, ...playerContext }),
  });

  if (!response.ok) throw new Error("Chat request failed");

  return parseSSEStream(response, () => {});
}

// 调用 Act API 并解析 JSON 结果
export async function actJudge<T>(
  message: string,
  actionControl: string,
  playerContext?: { playerId: string; gameId: string }
): Promise<T> {
  const response = await fetch("/api/act", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ message, actionControl, ...playerContext }),
  });

  if (!response.ok) throw new Error("Act request failed");

  const content = await parseSSEStream(response, () => {});
  return JSON.parse(content) as T;
}
