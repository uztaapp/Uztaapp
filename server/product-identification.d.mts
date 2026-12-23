export function createIdentification(options?: {
  transport?: typeof fetch;
  env?: Record<string, string | undefined>;
  identify?: (
    input: { photo: string; farmId: string; language: string },
    prompt: string,
  ) => Promise<{ output_text?: string }>;
}): (request: Request) => Promise<Response>;
