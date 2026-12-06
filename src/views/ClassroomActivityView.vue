<script setup lang="ts">
import { onMounted, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import QuestionSetGrade from "@/components/questionset/QuestionSetGrade.vue";
import TheCard from "@/components/ui/TheCard.vue";
import { useAuthStore } from "@/stores/authStore";
import type { Classroom, ClassroomActivity } from "@/models/Classroom";
import { classroomActivityRepository } from "@/repositories/classroomActivityRepository";
import { classroomRepository } from "@/repositories/classroomRepository";

const route = useRoute();
const router = useRouter();
const authStore = useAuthStore();
const classroom = ref<Classroom | null>(null);
const activity = ref<ClassroomActivity | null>(null);
const hasSubmitted = ref(false);
const isLoading = ref(true);
const error = ref("");

function isAdmin() {
  return (
    authStore.user?.is_admin === true ||
    authStore.user?.role?.toLowerCase() === "admin"
  );
}

function parseId(value: unknown): number | null {
  if (typeof value !== "string") return null;
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
}

async function loadActivity() {
  isLoading.value = true;
  error.value = "";
  classroom.value = null;
  activity.value = null;

  const classroomId = parseId(route.params.classroomId);
  const activityId = parseId(route.params.activityId);
  if (classroomId === null || activityId === null) {
    error.value = "Identificador de turma ou atividade inválido.";
    isLoading.value = false;
    return;
  }
  if (!authStore.isAuthenticated || !authStore.user) {
    error.value = "Entre na sua conta para acessar esta atividade.";
    isLoading.value = false;
    return;
  }

  const classroomsResult = await classroomRepository.getClassrooms();
  if (classroomsResult.error) {
    error.value = classroomsResult.error;
    isLoading.value = false;
    return;
  }
  const currentClassroom = classroomsResult.data?.find(
    (item) => item.id === classroomId,
  );
  if (!currentClassroom) {
    error.value = "Você não tem acesso a esta turma.";
    isLoading.value = false;
    return;
  }
  if (currentClassroom.creator_id === authStore.user.id || isAdmin()) {
    error.value = "Esta visualização está disponível apenas para participantes.";
    isLoading.value = false;
    return;
  }

  const collaboratorsResult =
    await classroomRepository.getCollaborators(classroomId);
  if (collaboratorsResult.data) {
    error.value = "Esta visualização está disponível apenas para participantes.";
    isLoading.value = false;
    return;
  }
  if (collaboratorsResult.status !== 403) {
    error.value =
      collaboratorsResult.error ??
      "Não foi possível verificar seu papel nesta turma.";
    isLoading.value = false;
    return;
  }

  const activitiesResult =
    await classroomActivityRepository.getActivities(classroomId);
  if (activitiesResult.error) {
    error.value = activitiesResult.error;
    isLoading.value = false;
    return;
  }
  const currentActivity = activitiesResult.data?.find(
    (item) => item.id === activityId,
  );
  if (!currentActivity) {
    error.value = "Atividade não encontrada nesta turma.";
    isLoading.value = false;
    return;
  }

  classroom.value = currentClassroom;
  activity.value = currentActivity;
  hasSubmitted.value = Boolean(
    localStorage.getItem(`activity-submission-${currentActivity.id}`) ||
      localStorage.getItem(`activity-result-${currentActivity.id}`),
  );
  isLoading.value = false;
}

function answerActivity() {
  if (!classroom.value || !activity.value) return;
  const routeName = hasSubmitted.value ? "checkanswer" : "answer";
  router.push({
    name: routeName,
    params: { id: activity.value.question_set_id },
    query: {
      classroom_id: String(classroom.value.id),
      activity_id: String(activity.value.id),
    },
  });
}

onMounted(loadActivity);
watch(
  () => [route.params.classroomId, route.params.activityId],
  loadActivity,
);
</script>

<template>
  <main class="page-gutter flex flex-col w-full py-16 gap-8 relative overflow-hidden">
    <img class="absolute -mx-[var(--page-gutter)] h-full -z-10" src="/public/imgs/questions/bg-1.svg" alt="">
    <img class="absolute right-0 -mx-[var(--page-gutter)] h-full -z-10" src="/public/imgs/questions/bg-2.svg" alt="">
    <p v-if="isLoading" class="text-center text-gray-600" role="status">
      Carregando atividade...
    </p>
    <p v-else-if="error" class="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700" role="alert">
      {{ error }}
    </p>
    <template v-else-if="classroom && activity">
      <section class="flex w-full gap-16">
        <TheCard :title="activity.title" class="flex-1" inside-class="gap-8" inside-pd="md">
          <div class="flex text-black justify-between items-center">
            <ul class="text-lg font-light">
              <li><b>Turma: </b>{{ classroom.name }}</li>
              <li><b>Versão: </b>{{ activity.version_id }}</li>
              <li><b>Número de questões: </b>{{ activity.questions.length }} questões</li>
            </ul>
            <img class="h-36" src="/public/imgs/list/list_file_1.png" alt="">
          </div>
        </TheCard>
        <QuestionSetGrade
          :question-set-id="activity.question_set_id"
          :activity-id="activity.id"
        />
      </section>
      <section class="w-full rounded-2xl shadow-2xl/30 bg-[#FAFAFA] p-10">
        <ul class="text-lg flex flex-col gap-8">
          <li
            v-for="(question, i) in activity.questions"
            :key="question.id"
            class="flex flex-col justify-around bg-white text-black gap-4 p-6 rounded-xl shadow-lg/10 h-min"
          >
            <h2 class="text-xl leading-snug">Questão {{ i + 1 }}</h2>
            <span class="w-full h-[1px] block bg-[#D9D9D9] rounded"></span>
            <p class="font-light text-lg leading-6">{{ question.statement }}</p>
          </li>
        </ul>
      </section>
      <button
        v-if="activity.status === 'active' || hasSubmitted"
        @click="answerActivity"
        class="fixed right-8 bottom-8 text-white px-10 py-3 text-2xl rounded-lg hover:cursor-pointer bg-black shadow-lg/30"
      >
        {{ hasSubmitted ? "Ver gabarito" : "Responder" }}
      </button>
    </template>
  </main>
</template>
