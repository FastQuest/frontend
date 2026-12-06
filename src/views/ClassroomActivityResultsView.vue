<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import { RouterLink, useRoute } from "vue-router";
import BaseButton from "@/components/ui/BaseButton.vue";
import type {
  Classroom,
  ClassroomActivity,
  ClassroomActivityResultParticipant,
  ClassroomActivityResultStatus,
  ClassroomActivityResults,
  ClassroomActivityResultSubmission,
} from "@/models/Classroom";
import { useAuthStore } from "@/stores/authStore";
import { classroomActivityRepository } from "@/repositories/classroomActivityRepository";
import { classroomRepository } from "@/repositories/classroomRepository";

interface ActivityResultRow {
  userId: number;
  name: string;
  email: string;
  status: ClassroomActivityResultStatus;
  submissions: ClassroomActivityResultSubmission[];
  latestSubmission?: ClassroomActivityResultSubmission;
}

const route = useRoute();
const authStore = useAuthStore();
const classroom = ref<Classroom | null>(null);
const activity = ref<ClassroomActivity | null>(null);
const activityResults = ref<ClassroomActivityResults | null>(null);
const isLoading = ref(true);
const isSaving = ref(false);
const error = ref("");
const success = ref("");

function parseId(value: unknown): number | null {
  if (typeof value !== "string") return null;
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
}

const resultRows = computed<ActivityResultRow[]>(() =>
  (activityResults.value?.participants ?? []).map(
    (participant: ClassroomActivityResultParticipant) => {
      const participantSubmissions = [...participant.submissions].sort(
        (a, b) =>
          new Date(b.submitted_at).getTime() - new Date(a.submitted_at).getTime(),
      );
      return {
        userId: participant.user_id,
        name: participant.name,
        email: participant.email,
        status: participant.status,
        submissions: participantSubmissions,
        latestSubmission: participantSubmissions[0],
      };
    },
  ),
);
const onTimeCount = computed(() =>
  resultRows.value.reduce(
    (total, row) =>
      total + row.submissions.filter((submission) => submission.status === "on_time").length,
    0,
  ),
);
const lateCount = computed(() =>
  resultRows.value.reduce(
    (total, row) =>
      total + row.submissions.filter((submission) => submission.status === "late").length,
    0,
  ),
);
const noDeadlineCount = computed(() =>
  resultRows.value.reduce(
    (total, row) =>
      total +
      row.submissions.filter((submission) => submission.status === "no_deadline").length,
    0,
  ),
);
const pendingCount = computed(
  () => resultRows.value.filter((row) => row.status === "pending").length,
);
const deadlineLabel = computed(() => {
  const deadline = activityResults.value?.deadline_at ?? activity.value?.deadline_at;
  return deadline ? `Prazo: ${formatDate(deadline)}` : "Sem prazo definido";
});

function participantName(row: ActivityResultRow): string {
  return row.name || `Usuário #${row.userId}`;
}

function submissionScore(submission?: ClassroomActivityResultSubmission): string {
  return submission
    ? `${submission.correct_count} / ${submission.answers_count}`
    : "—";
}

function submissionStatus(row: ActivityResultRow): string {
  if (row.status === "pending") return "Pendente";
  switch (row.latestSubmission?.status) {
    case "on_time":
      return "No prazo";
    case "late":
      return "Atrasado";
    case "no_deadline":
      return "Sem prazo";
    default:
      return "Entregue";
  }
}

function submissionStatusClass(row: ActivityResultRow): string {
  if (row.status === "pending") {
    return "bg-amber-100 text-amber-800";
  }
  switch (row.latestSubmission?.status) {
    case "late":
      return "bg-red-100 text-red-800";
    case "no_deadline":
      return "bg-blue-100 text-blue-800";
    default:
      return "bg-emerald-100 text-emerald-800";
  }
}

function formatDate(value?: string): string {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleString("pt-BR");
}

async function loadActivityResults() {
  isLoading.value = true;
  error.value = "";
  success.value = "";
  classroom.value = null;
  activity.value = null;
  activityResults.value = null;

  try {
    const classroomId = parseId(route.params.classroomId);
    const activityId = parseId(route.params.activityId);
    if (classroomId === null || activityId === null) {
      error.value = "Identificador de turma ou atividade inválido.";
      return;
    }
    if (!authStore.isAuthenticated || !authStore.user) {
      error.value = "Entre na sua conta para consultar os resultados.";
      return;
    }

    const [classroomsResult, activitiesResult] = await Promise.all([
      classroomRepository.getClassrooms(),
      classroomActivityRepository.getActivities(classroomId),
    ]);
    if (classroomsResult.error) {
      error.value = classroomsResult.error;
      return;
    }

    const currentClassroom = classroomsResult.data?.find(
      (item) => item.id === classroomId,
    );
    if (!currentClassroom) {
      error.value = "Turma não encontrada.";
      return;
    }

    if (activitiesResult.error) {
      error.value = activitiesResult.error;
      return;
    }

    const currentActivity = activitiesResult.data?.find(
      (item) => item.id === activityId,
    );
    if (!currentActivity) {
      error.value = "Atividade não encontrada nesta turma.";
      return;
    }

    const resultsResult = await classroomActivityRepository.getActivityResults(
      classroomId,
      activityId,
    );
    if (resultsResult.error || !resultsResult.data) {
      error.value =
        resultsResult.status === 403
          ? "Apenas o responsável, colaboradores ou Admin podem consultar os resultados."
          : resultsResult.error ?? "Não foi possível carregar os resultados.";
      return;
    }

    classroom.value = currentClassroom;
    activity.value = currentActivity;
    activityResults.value = resultsResult.data;
  } finally {
    isLoading.value = false;
  }
}

async function toggleActivityStatus() {
  if (!activity.value || isSaving.value) return;
  isSaving.value = true;
  error.value = "";
  success.value = "";

  const nextStatus = activity.value.status === "active" ? "inactive" : "active";
  const result = await classroomActivityRepository.updateStatus(
    activity.value.classroom_id,
    activity.value.id,
    nextStatus,
  );
  if (result.error) {
    error.value = result.error;
  } else {
    activity.value.status = nextStatus;
    success.value =
      nextStatus === "active" ? "Atividade reaberta." : "Atividade encerrada.";
  }
  isSaving.value = false;
}

onMounted(loadActivityResults);
watch(
  () => [route.params.classroomId, route.params.activityId],
  loadActivityResults,
);
</script>

<template>
  <main class="page-gutter min-h-screen bg-white py-12 text-black">
    <p v-if="isLoading" class="py-12 text-center text-gray-600" role="status">
      Carregando resultados...
    </p>
    <p v-else-if="error && !activity" class="rounded-lg bg-red-50 px-4 py-3 text-red-700" role="alert">
      {{ error }}
    </p>
    <template v-else-if="classroom && activity">
      <RouterLink
        class="mb-5 inline-flex items-center gap-2 text-sm text-gray-600 hover:text-black"
        :to="{ name: 'classroom-detail', params: { id: classroom.id } }"
      >
        <svg aria-hidden="true" class="h-4 w-4" fill="none" viewBox="0 0 20 20">
          <path d="M12.5 4 6.5 10l6 6" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.7" />
        </svg>
        Voltar à turma
      </RouterLink>

      <header class="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p class="mb-2 text-sm text-gray-500">
            {{ classroom.name }} ·
            {{ activity.status === "active" ? "Ativa" : "Encerrada" }} ·
            {{ deadlineLabel }}
          </p>
          <h1 class="text-3xl font-semibold text-[#142744] md:text-4xl">
            {{ activity.title }}
          </h1>
          <p class="mt-2 text-sm text-gray-500">Versão {{ activity.version_id }}</p>
        </div>
        <BaseButton
          :variant="activity.status === 'active' ? 'danger' : 'secondary'"
          :disabled="isSaving"
          class="px-4 py-2.5 text-sm font-medium"
          type="button"
          @click="toggleActivityStatus"
        >
          {{ activity.status === "active" ? "Encerrar atividade" : "Reabrir atividade" }}
        </BaseButton>
      </header>

      <p v-if="error" class="mb-4 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700" role="alert">
        {{ error }}
      </p>
      <p v-if="success" class="mb-4 text-sm text-green-700" role="status">
        {{ success }}
      </p>

      <section class="mb-6 flex items-start gap-3 rounded-xl border border-blue-100 bg-blue-50 p-4 text-[#173456]">
        <svg aria-hidden="true" class="mt-0.5 h-5 w-5 shrink-0" fill="none" viewBox="0 0 24 24">
          <path d="M12 2.75v2.5m0 13.5v2.5m9.25-9.25h-2.5m-13.5 0h-2.5m15.79-6.54-1.77 1.77M7.23 16.77l-1.77 1.77m13.08 0-1.77-1.77M7.23 7.23 5.46 5.46M16.5 12a4.5 4.5 0 1 1-9 0 4.5 4.5 0 0 1 9 0Z" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" />
        </svg>
        <p class="text-sm">
          <strong>Versão congelada.</strong>
          Questões, alternativas e ordem foram preservadas desde a atribuição.
          Para alterar o conteúdo, crie uma nova atividade.
        </p>
      </section>

      <section class="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <article class="rounded-xl border border-gray-200 bg-white p-5">
          <p class="text-sm text-gray-500">Dentro do prazo</p>
          <p class="mt-2 text-3xl font-semibold text-emerald-700">{{ onTimeCount }}</p>
        </article>
        <article class="rounded-xl border border-gray-200 bg-white p-5">
          <p class="text-sm text-gray-500">Após o prazo</p>
          <p class="mt-2 text-3xl font-semibold text-red-700">{{ lateCount }}</p>
        </article>
        <article class="rounded-xl border border-gray-200 bg-white p-5">
          <p class="text-sm text-gray-500">Sem prazo</p>
          <p class="mt-2 text-3xl font-semibold text-blue-700">{{ noDeadlineCount }}</p>
        </article>
        <article class="rounded-xl border border-gray-200 bg-white p-5">
          <p class="text-sm text-gray-500">Pendentes</p>
          <p class="mt-2 text-3xl font-semibold text-amber-700">{{ pendingCount }}</p>
        </article>
      </section>

      <section class="overflow-x-auto rounded-xl border border-gray-200 bg-white">
        <table class="w-full text-left text-sm">
          <thead class="border-b bg-gray-50 text-xs uppercase tracking-wide text-gray-500">
            <tr>
              <th class="px-5 py-3 font-medium">Participante</th>
              <th class="px-3 py-3 font-medium">Situação</th>
              <th class="px-3 py-3 font-medium">Resultado</th>
              <th class="px-3 py-3 font-medium">Tentativas</th>
              <th class="px-5 py-3 font-medium">Enviado</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="row in resultRows"
              :key="row.userId"
              class="border-b last:border-0"
            >
              <td class="px-5 py-3">
                <p class="font-medium text-[#142744]">{{ participantName(row) }}</p>
                <p v-if="row.email" class="text-xs text-gray-500">
                  {{ row.email }}
                </p>
              </td>
              <td class="px-3 py-3">
                <span
                  class="rounded-full px-2.5 py-1 text-xs font-medium"
                  :class="submissionStatusClass(row)"
                >
                  {{ submissionStatus(row) }}
                </span>
              </td>
              <td class="px-3 py-3">{{ submissionScore(row.latestSubmission) }}</td>
              <td class="px-3 py-3 text-gray-500">
                {{ row.submissions.length || "—" }}
              </td>
              <td class="px-5 py-3 text-gray-500">
                {{ formatDate(row.latestSubmission?.submitted_at) }}
              </td>
            </tr>
            <tr v-if="resultRows.length === 0">
              <td colspan="5" class="px-5 py-10 text-center text-gray-500">
                Ainda não há participantes nesta turma.
              </td>
            </tr>
          </tbody>
        </table>
      </section>
    </template>
  </main>
</template>
