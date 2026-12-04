<script setup lang="ts">
import { onMounted, ref, watch } from "vue";
import { RouterLink, useRoute } from "vue-router";
import type { Submission } from "@/repositories/submissionRepository";
import { submissionRepository } from "@/repositories/submissionRepository";

const route = useRoute();
const submission = ref<Submission | null>(null);
const isLoading = ref(true);
const error = ref("");

async function loadSubmission() {
  isLoading.value = true;
  error.value = "";
  const id = Number(route.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    error.value = "Identificador de submissão inválido.";
    isLoading.value = false;
    return;
  }

  const result = await submissionRepository.getSubmissionById(id, "answers,user");
  if (result.error) error.value = result.error;
  else submission.value = result.data ?? null;
  isLoading.value = false;
}

onMounted(loadSubmission);
watch(() => route.params.id, loadSubmission);
</script>

<template>
  <main class="page-gutter min-h-screen py-12 text-black">
    <RouterLink class="mb-6 inline-block text-[#1D3F69] underline" to="/classrooms">
      Voltar às turmas
    </RouterLink>
    <p v-if="isLoading" role="status">Carregando submissão...</p>
    <p v-else-if="error" class="text-red-700" role="alert">{{ error }}</p>
    <template v-else-if="submission">
      <header class="mb-8">
        <h1 class="text-3xl font-semibold">Submissão #{{ submission.id }}</h1>
        <p class="mt-2 text-gray-600">
          {{ submission.user?.name ?? `Usuário #${submission.user_id}` }}
          · {{ new Date(submission.created_at).toLocaleString() }}
        </p>
      </header>
      <section class="max-w-3xl rounded-xl bg-white p-5 shadow-sm">
        <h2 class="mb-4 text-xl font-medium">Respostas</h2>
        <p v-if="!submission.answers || submission.answers.length === 0" class="text-gray-600">
          Nenhuma resposta foi enviada.
        </p>
        <ol v-else class="space-y-3">
          <li
            v-for="answer in submission.answers ?? []"
            :key="answer.question_id"
            class="rounded-lg border border-gray-200 p-4"
          >
            Questão #{{ answer.question_id }} · Alternativa #{{ answer.option_id }}
          </li>
        </ol>
      </section>
    </template>
  </main>
</template>
