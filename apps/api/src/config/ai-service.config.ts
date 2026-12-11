export type AiServiceSettings = Readonly<{ baseURL: string; token: string }>;

export function readAiServiceSettings(
  read: (name: string) => string | undefined,
): AiServiceSettings | null {
  const baseURL = read('AI_SERVICE_URL')?.trim();
  const token = read('AI_SERVICE_TOKEN')?.trim();
  return baseURL && token ? { baseURL, token } : null;
}
