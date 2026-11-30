import { useState } from "react";

import {
    ActivityIndicator,
    ScrollView,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from "react-native";

import { Ionicons } from "@expo/vector-icons";

import { generateQuiz } from "@/services/ai.service";

import type { Difficulty, MCQQuestion } from "@/types/quiz.types";

import { styles } from "./generate.styles";

const difficulties: Difficulty[] = ["easy", "medium", "hard"];

const questionCounts = [3, 5, 10, 15, 20];

export default function GenerateQuizScreen() {
  const [topic, setTopic] = useState("");
  const [difficulty, setDifficulty] = useState<Difficulty>("medium");

  const [count, setCount] = useState(5);

  const [questions, setQuestions] = useState<MCQQuestion[]>([]);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  // Generate questions using AI
  const handleGenerate = async () => {
    if (loading) return;

    if (!topic.trim()) {
      setError("Please enter a topic.");
      return;
    }

    if (topic.trim().length > 300) {
      setError("Topic cannot exceed 300 characters.");
      return;
    }

    try {
      setLoading(true);
      setError("");

      const response = await generateQuiz({
        topic,
        difficulty,
        count,
      });

      setQuestions(response.questions);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to generate questions.",
      );
    } finally {
      setLoading(false);
    }
  };

  // Edit question text
  const updateQuestion = (index: number, value: string) => {
    setQuestions((previous) =>
      previous.map((question, i) =>
        i === index ? { ...question, question_text: value } : question,
      ),
    );
  };

  // Edit question option
  const updateOption = (
    questionIndex: number,
    optionIndex: number,
    value: string,
  ) => {
    setQuestions((previous) =>
      previous.map((question, i) =>
        i === questionIndex
          ? {
              ...question,
              options: question.options.map((option, j) =>
                j === optionIndex ? value : option,
              ),
            }
          : question,
      ),
    );
  };

  // Change correct answer
  const updateCorrectAnswer = (questionIndex: number, answerIndex: number) => {
    setQuestions((previous) =>
      previous.map((question, i) =>
        i === questionIndex
          ? {
              ...question,
              correct_answer: answerIndex,
            }
          : question,
      ),
    );
  };

  // Edit explanation
  const updateExplanation = (index: number, value: string) => {
    setQuestions((previous) =>
      previous.map((question, i) =>
        i === index ? { ...question, explanation: value } : question,
      ),
    );
  };

  // Remove unwanted question
  const removeQuestion = (index: number) => {
    setQuestions((previous) => previous.filter((_, i) => i !== index));
  };

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.container}
      keyboardShouldPersistTaps="handled"
    >
      {/* Page Heading */}

      <View style={styles.headingContainer}>
        <Text style={styles.heading}>Generate AI Quiz</Text>

        <Text style={styles.subtitle}>
          Create customized MCQs using artificial intelligence.
        </Text>
      </View>

      {/* Quiz Generation Form */}

      <View style={styles.card}>
        <Text style={styles.label}>Topic / Subject</Text>

        <TextInput
          style={styles.input}
          placeholder="Enter a topic"
          placeholderTextColor="#777777"
          value={topic}
          onChangeText={setTopic}
          maxLength={300}
          editable={!loading}
        />

        <Text style={styles.label}>Difficulty Level</Text>

        <View style={styles.selectionRow}>
          {difficulties.map((level) => (
            <TouchableOpacity
              key={level}
              disabled={loading}
              style={[
                styles.selectionButton,
                difficulty === level && styles.selectedButton,
              ]}
              onPress={() => setDifficulty(level)}
            >
              <Text
                style={[
                  styles.selectionText,
                  difficulty === level && styles.selectedText,
                ]}
              >
                {level.charAt(0).toUpperCase() + level.slice(1)}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        <Text style={styles.label}>Number of Questions</Text>

        <View style={styles.selectionRow}>
          {questionCounts.map((number) => (
            <TouchableOpacity
              key={number}
              disabled={loading}
              style={[
                styles.selectionButton,
                count === number && styles.selectedButton,
              ]}
              onPress={() => setCount(number)}
            >
              <Text
                style={[
                  styles.selectionText,
                  count === number && styles.selectedText,
                ]}
              >
                {number}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {error ? <Text style={styles.errorText}>{error}</Text> : null}

        <TouchableOpacity
          style={[styles.primaryButton, loading && styles.disabledButton]}
          disabled={loading}
          onPress={handleGenerate}
        >
          {loading ? (
            <ActivityIndicator color="#0B0B0B" />
          ) : (
            <Ionicons name="sparkles-outline" size={20} color="#0B0B0B" />
          )}

          <Text style={styles.primaryButtonText}>
            {loading ? "Generating Questions..." : "Generate MCQs"}
          </Text>
        </TouchableOpacity>
      </View>

      {/* Generated Questions */}

      {questions.length > 0 && (
        <View style={styles.resultsContainer}>
          <Text style={styles.sectionHeading}>
            Generated Questions ({questions.length})
          </Text>

          <Text style={styles.subtitle}>
            Review the questions and select the correct answers before saving.
          </Text>

          {questions.map((question, index) => (
            <View key={index} style={styles.questionCard}>
              <View style={styles.questionHeader}>
                <Text style={styles.questionNumber}>Question {index + 1}</Text>

                <TouchableOpacity
                  disabled={loading}
                  onPress={() => removeQuestion(index)}
                >
                  <Ionicons name="trash-outline" size={21} color="#F87171" />
                </TouchableOpacity>
              </View>

              <TextInput
                style={[styles.input, styles.multilineInput]}
                multiline
                editable={!loading}
                value={question.question_text}
                onChangeText={(value) => updateQuestion(index, value)}
              />

              <Text style={styles.label}>Answer Options</Text>

              {question.options.map((option, optionIndex) => {
                const isCorrect = question.correct_answer === optionIndex;

                return (
                  <View
                    key={optionIndex}
                    style={[
                      styles.optionRow,
                      isCorrect && styles.correctOption,
                    ]}
                  >
                    <TouchableOpacity
                      disabled={loading}
                      accessibilityLabel={
                        "Mark option " +
                        String.fromCharCode(65 + optionIndex) +
                        " as correct"
                      }
                      onPress={() => updateCorrectAnswer(index, optionIndex)}
                    >
                      <Ionicons
                        name={
                          isCorrect ? "checkmark-circle" : "ellipse-outline"
                        }
                        size={23}
                        color={isCorrect ? "#4ADE80" : "#AAAAAA"}
                      />
                    </TouchableOpacity>

                    <Text style={styles.optionLetter}>
                      {String.fromCharCode(65 + optionIndex)}.
                    </Text>

                    <TextInput
                      style={styles.optionInput}
                      multiline
                      editable={!loading}
                      value={option}
                      onChangeText={(value) =>
                        updateOption(index, optionIndex, value)
                      }
                    />
                  </View>
                );
              })}

              <Text style={styles.label}>Explanation</Text>

              <TextInput
                style={[styles.input, styles.multilineInput]}
                multiline
                editable={!loading}
                value={question.explanation}
                onChangeText={(value) => updateExplanation(index, value)}
              />
            </View>
          ))}
        </View>
      )}
    </ScrollView>
  );
}
