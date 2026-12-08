// Connect frontend to Edge Function
//
// - Sends teacher inputs to the generate-quiz Edge Function with the user's session.
// - The Gemini API key lives only on the server; all AI limits are enforced there.
// - Reads the user's remaining daily AI generations.
import { supabase } from "@/lib/supabase";

import type {
  AiQuota,
  GenerateQuizRequest,
  GenerateQuizResponse,
} from "@/types/quiz.types";

// Error carrying the latest quota the server reported, if any.
export class AiGenerationError extends Error {
  quota?: AiQuota;
  constructor(message: string, quota?: AiQuota) {
    super(message);
    this.name = "AiGenerationError";
    this.quota = quota;
  }
}

export async function generateQuiz(
  request: GenerateQuizRequest
): Promise<GenerateQuizResponse> {
  const { data, error } = await supabase.functions.invoke(
    "generate-quiz",
    {
      body: {
        topic: request.topic.trim(),
        subtopics: request.subtopics?.trim() ?? "",
        difficulty: request.difficulty,
        count: request.count,
        fresh: request.fresh === true,
        ...(request.instructions?.trim() ? { instructions: request.instructions.trim() } : {}),
        ...(request.focus?.length ? { focus: request.focus } : {}),
      },
    }
  );

  if (error) {
    if (error.name === "FunctionsFetchError") {
      throw new AiGenerationError("Network error. Check your connection and try again.");
    }

    let message = error.message;
    let quota: AiQuota | undefined;

    try {
      const response = await error.context?.json();

      if (response?.error) {
        message = response.error;
      }
      if (response?.quota) {
        quota = response.quota as AiQuota;
      }
    } catch {
      // Use the original error message.
    }

    throw new AiGenerationError(message, quota);
  }

  if (!data?.success || !Array.isArray(data.questions)) {
    throw new AiGenerationError("Invalid response from AI.");
  }

  return data as GenerateQuizResponse;
}

// Remaining AI generations today; null when quota tracking is not set up yet.
export async function getMyAiQuota(): Promise<AiQuota | null> {
  const { data, error } = await supabase.rpc("get_my_ai_quota");
  if (error || !data) return null;
  return data as AiQuota;
}
