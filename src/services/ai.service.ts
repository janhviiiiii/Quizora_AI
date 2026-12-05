// Connect frontend to Edge Function

/*
What does this service do?
- Sends dynamic teacher inputs to your Supabase Edge Function.
- Uses the authenticated user's session.
- Receives generated questions from Gemini.
- Handles API errors.
- Keeps API-related logic separate from the UI.
You do not need to add your Gemini API key anywhere in the frontend.
*/
import { supabase } from "@/lib/supabase";

import type {
    GenerateQuizRequest,
    GenerateQuizResponse,
} from "@/types/quiz.types";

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
      },
    }
  );

  if (error) {
    if (error.name === "FunctionsFetchError") {
      throw new Error("Network error. Check your connection and try again.");
    }

    let message = error.message;

    try {
      const response = await error.context?.json();

      if (response?.error) {
        message = response.error;
      }
    } catch {
      // Use the original error message.
    }

    throw new Error(message);
  }

  if (!data?.success || !Array.isArray(data.questions)) {
    throw new Error("Invalid response from AI.");
  }

  return data as GenerateQuizResponse;
}