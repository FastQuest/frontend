<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import { RouterLink, useRoute } from "vue-router";
import type { ClassroomActivity } from "@/models/Classroom";
import { classroomActivityRepository } from "@/repositories/classroomActivityRepository";
import { submissionRepository } from "@/repositories/submissionRepository";

const route = useRoute();
const activity = ref<ClassroomActivity | null>(null);
const selectedOptions = ref<Record<number, number | null>>({});
const isLoading = ref(true);
const isSubmitting = ref(false);
const isSubmitted = ref(false);
const error = ref("");
const success = ref("");
const classroomId = computed(() => Number(route.params.classroomId));
const activityId = computed(() => Number(route.params.activityId));

async function loadActivity() {
  isLoading.value = true;
  error.value = "";
  success.value = "";
  isSubmitted.value = false;

  if (
    !Number.isInteger(classroomId.value) ||
    classroomId.value <= 0 ||
    !Number.isInteger(activityId.value) ||
    activityId.value <= 0
  ) {
    error.value = "Identificador de turma ou atividade inválido.";
    isLoading.value = false;
    return;
  }

  const result = await classroomActivityRepository.getActivities(classroomId.value);
  if (result.error) {
    error.value = result.error;
  } else {
    activity.value = result.data?.find((item) => item.id === activityId.value) ?? null;
    if (!activity.value) {
      error.value = "Atividade não encontrada nesta turma.";
    } else {
      selectedOptions.value = Object.fromEntries(
        activity.value.questions.map((question) => [question.id, null]),
      );
      if (activity.value.status !== "active") {
        error.value = "Esta atividade está encerrada e não aceita novas submissões.";
      }
    }
  }
  isLoading.value = false;
}

async function submitActivity() {
  if (!activity.value || isSubmitting.value || isSubmitted.value) return;
  isSubmitting.value = true;
  error.value = "";
  success.value = "";

  const answers = Object.entries(selectedOptions.value)
    .filter((entry): entry is [string, number] => typeof entry[1] === "number")
    .map(([questionId, optionId]) => ({
      question_id: Number(questionId),
      option_id: optionId,
    }));

  const result = await submissionRepository.createSubmission({
    activity_id: activity.value.id,
    answers,
  });
  if (result.error) {
    error.value =
      result.status === 409
        ? "Você já enviou uma submissão para esta atividade."
        : result.error;
    if (result.status === 409) isSubmitted.value = true;
  } else {
    isSubmitted.value = true;
    success.value = "Respostas enviadas com sucesso.";
  }
  isSubmitting.value = false;
}

onMounted(loadActivity);
watch(() => [route.params.classroomId, route.params.activityId], loadActivity);
</script>

<template>
  <main class="page-gutter min-h-screen py-12 text-black">
    <RouterLink
      class="mb-6 inline-block text-[#1D3F69] underline"
      :to="`/classrooms/${classroomId}`"
    >
      Voltar à turma
    </RouterLink>
    <p v-if="isLoading" role="status">Carregando atividade...</p>
    <template v-else-if="activity">
      <header class="mb-8">
        <h1 class="text-3xl font-semibold">{{ activity.title }}</h1>
        <p class="mt-2 text-gray-600">
          {{ activity.questions.length }} questão(ões) ·
          {{ activity.status === "active" ? "Ativa" : "Encerrada" }}
        </p>
      </header>

      <p v-if="error" class="mb-5 text-red-700" role="alert">{{ error }}</p>
      <p v-if="success" class="mb-5 text-green-700" role="status">{{ success }}</p>

      <form
        v-if="activity.status === 'active' && !isSubmitted"
        class="max-w-4xl space-y-5"
        @submit.prevent="submitActivity"
      >
        <fieldset
          v-for="question in activity.questions"
          :key="question.id"
          class="rounded-xl bg-white p-5 shadow-sm"
        >
          <legend class="mb-3 text-lg font-medium">
            {{ question.position }}. {{ question.statement }}
          </legend>
          <label
            v-for="option in question.options"
            :key="option.id"
            class="mb-2 flex cursor-pointer items-start gap-3 rounded-lg border border-gray-200 p-3 hover:bg-gray-50"
          >
            <input
              v-model="selectedOptions[question.id]"
              :name="`question-${question.id}`"
              :value="option.id"
              class="mt-1"
              type="radio"
            />
            <span>{{ option.text }}</span>
          </label>
        </fieldset>
        <button
          class="rounded-lg bg-[#1D3F69] px-5 py-3 text-white disabled:opacity-60"
          :disabled="isSubmitting"
          type="submit"
        >
          {{ isSubmitting ? "Enviando..." : "Enviar respostas" }}
        </button>
      </form>

      <RouterLink
        v-if="isSubmitted"
        class="inline-block rounded-lg border border-[#1D3F69] px-5 py-3 text-[#1D3F69]"
        :to="`/classrooms/${classroomId}`"
      >
        Voltar à turma
      </RouterLink>
    </template>
    <p v-else-if="error" class="text-red-700" role="alert">{{ error }}</p>
  </main>
</template>
