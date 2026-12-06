<script setup lang="ts">
import { onMounted, ref } from "vue";
import { RouterLink } from "vue-router";
import BaseButton from "@/components/ui/BaseButton.vue";
import { useAuthStore } from "@/stores/authStore";
import type { Classroom } from "@/models/Classroom";
import { classroomActivityRepository } from "@/repositories/classroomActivityRepository";
import { classroomRepository } from "@/repositories/classroomRepository";
import { submissionRepository } from "@/repositories/submissionRepository";

type ClassroomRole = "Criador" | "Colaborador" | "Participante" | "Admin";

interface ClassroomCard {
  classroom: Classroom;
  role: ClassroomRole;
  participantCount: number | null;
  activityCount: number | null;
  pendingDeliveryCount: number | null;
}

const authStore = useAuthStore();
const classroomCards = ref<ClassroomCard[]>([]);
const name = ref("");
const isLoading = ref(true);
const isCreating = ref(false);
const isCreateDialogOpen = ref(false);
const error = ref("");
const success = ref("");

function isAdmin() {
  return (
    authStore.user?.is_admin === true ||
    authStore.user?.role?.toLowerCase() === "admin"
  );
}

async function loadClassroomCard(classroom: Classroom): Promise<ClassroomCard> {
  const [activitiesResult, collaboratorsResult, participantsResult] = await Promise.all([
    classroomActivityRepository.getActivities(classroom.id),
    classroomRepository.getCollaborators(classroom.id),
    classroomRepository.getParticipants(classroom.id),
  ]);
  const currentUserId = authStore.user?.id;
  const isCreator = classroom.creator_id === currentUserId;
  const isCollaborator = collaboratorsResult.data?.some(
    (collaborator) => collaborator.user_id === currentUserId,
  ) ?? false;
  const admin = isAdmin();
  const hasManagementAccess =
    isCreator || admin || collaboratorsResult.data !== undefined;
  const activities = activitiesResult.data ?? [];
  const participantCount = hasManagementAccess
    ? participantsResult.data?.length ?? null
    : null;
  const activeActivities = activities.filter((activity) => activity.status === "active");
  let pendingDeliveryCount: number | null = null;

  if (classroom.status === "active" && participantCount !== null) {
    if (activeActivities.length === 0) {
      pendingDeliveryCount = 0;
    } else {
      const submissionResults = await Promise.all(
        activeActivities.map((activity) =>
          submissionRepository.getClassroomSubmissions(classroom.id, {
            activityId: activity.id,
            page: 1,
            perPage: 1,
          }),
        ),
      );
      if (submissionResults.every((result) => result.data !== undefined)) {
        const submittedCount = submissionResults.reduce(
          (total, result) => total + (result.data?.pagination.total ?? 0),
          0,
        );
        pendingDeliveryCount = Math.max(
          0,
          participantCount * activeActivities.length - submittedCount,
        );
      }
    }
  }

  const role: ClassroomRole = isCreator
    ? "Criador"
    : isCollaborator
      ? "Colaborador"
      : admin
        ? "Admin"
        : "Participante";

  return {
    classroom,
    role,
    participantCount,
    activityCount: activitiesResult.data?.length ?? null,
    pendingDeliveryCount,
  };
}

async function loadClassrooms() {
  isLoading.value = true;
  error.value = "";
  const result = await classroomRepository.getClassrooms();
  if (result.error) {
    error.value = result.error;
    classroomCards.value = [];
  } else {
    classroomCards.value = await Promise.all(
      (result.data ?? []).map(loadClassroomCard),
    );
  }
  isLoading.value = false;
}

async function createClassroom() {
  const classroomName = name.value.trim();
  if (!classroomName || isCreating.value) return;

  isCreating.value = true;
  error.value = "";
  success.value = "";
  const result = await classroomRepository.createClassroom({ name: classroomName });
  if (result.error) {
    error.value = result.error;
  } else if (result.data) {
    name.value = "";
    isCreateDialogOpen.value = false;
    success.value = "Turma criada.";
    await loadClassrooms();
  }
  isCreating.value = false;
}

onMounted(loadClassrooms);
</script>

<template>
  <main class="page-gutter w-full min-h-screen py-16 gap-16 relative overflow-hidden text-black">
    <div class="absolute inset-0 -z-10 flex flex-col">
      <img
        class="block w-full h-auto shrink-0 mt-5"
        width="1920" height="793"
        src="/public/imgs/classroom/bg.svg"
        alt=""
      >
      <span class="block grow bg-[#540D1B] -mt-px"></span>
    </div>
    <header class="mb-9 flex flex-wrap items-center justify-between gap-5">
      <h1 class="classroom-serif text-4xl tracking-tight md:text-5xl">Minhas turmas</h1>
      <BaseButton
        class="inline-flex items-center gap-3 rounded-2xl bg-black px-5 py-3 text-base font-semibold text-white shadow-sm transition hover:bg-[#173456] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D3F69]"
        variant="primary"
        type="button"
        @click="isCreateDialogOpen = true"
      >
        <svg aria-hidden="true" class="h-5 w-5" fill="none" viewBox="0 0 24 24">
          <path d="M12 5v14M5 12h14" stroke="currentColor" stroke-linecap="round" stroke-width="2" />
        </svg>
        Nova turma
      </BaseButton>
    </header>

    <p v-if="error && !isCreateDialogOpen" class="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-red-800" role="alert">
      {{ error }}
    </p>
    <p v-if="success" class="mb-5 text-green-800" role="status">{{ success }}</p>
    <p v-if="isLoading" class="py-12 text-center text-[#52657D]" role="status">
      Carregando suas turmas...
    </p>

    <section
      v-else-if="classroomCards.length === 0 && !error"
      class="rounded-3xl border border-dashed border-[#D8CEBF] bg-white px-6 py-16 text-center"
    >
      <h2 class="classroom-serif text-2xl">Você ainda não participa de nenhuma turma</h2>
      <p class="mt-2 text-[#52657D]">Crie uma turma para começar a organizar suas atividades.</p>
      <BaseButton
        class="mt-6 rounded-xl px-5 py-3 font-semibold"
        variant="secondary"
        type="button"
        @click="isCreateDialogOpen = true"
      >
        Criar minha primeira turma
      </BaseButton>
    </section>

    <ul v-else class="grid grid-cols-1 gap-5 lg:grid-cols-2 xl:grid-cols-3">
      <li v-for="card in classroomCards" :key="card.classroom.id">
        <RouterLink
          :to="`/classrooms/${card.classroom.id}`"
          class="group flex h-full min-h-60 flex-col rounded-[20px] border border-[#E3DACE] bg-white p-6 shadow-[0_3px_8px_rgba(27,39,55,0.06)] transition duration-200 hover:-translate-y-0.5 hover:border-[#C8BBA8] hover:shadow-[0_8px_20px_rgba(27,39,55,0.09)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D3F69]"
        >
          <div class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
            <span
              class="rounded-full px-3 py-1 text-sm font-medium"
              :class="{
                'bg-[#E8E8E9] text-[#173456]': card.role === 'Criador' || card.role === 'Admin',
                'bg-[#FFD5C2] text-[#9F351B]': card.role === 'Colaborador',
                'bg-[#E8EEF4] text-[#52657D]': card.role === 'Participante',
              }"
            >
              {{ card.role }}
            </span>
            <span class="inline-flex items-center gap-1.5 text-sm text-[#52657D]">
              <svg aria-hidden="true" class="h-4 w-4" fill="none" viewBox="0 0 20 20">
                <rect height="8" rx="1.5" stroke="currentColor" stroke-width="1.5" width="12" x="4" y="9" />
                <path d="M6.5 9V6.5a3.5 3.5 0 0 1 7 0V9" stroke="currentColor" stroke-width="1.5" />
              </svg>
              {{ card.classroom.is_private ? "Privada" : "Pública" }} ·
              {{ card.classroom.status === "active" ? "Ativa" : "Encerrada" }}
            </span>
          </div>

          <h2 class="classroom-serif mt-5 text-2xl leading-tight text-[#142744] transition group-hover:text-[#1D3F69] md:text-[1.75rem]">
            {{ card.classroom.name }}
          </h2>

          <div class="mt-7 flex flex-wrap items-center gap-x-6 gap-y-3 text-[#52657D]">
            <span v-if="card.participantCount !== null" class="inline-flex items-center gap-2">
              <svg aria-hidden="true" class="h-5 w-5" fill="none" viewBox="0 0 24 24">
                <path d="M16 20v-1.5a4.5 4.5 0 0 0-4.5-4.5h-3A4.5 4.5 0 0 0 4 18.5V20m6-10a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Zm10 10v-1.5a4.5 4.5 0 0 0-3.5-4.38M16 3.14a3.5 3.5 0 0 1 0 6.72" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.7" />
              </svg>
              {{ card.participantCount }}
            </span>
            <span v-if="card.activityCount !== null" class="inline-flex items-center gap-2">
              <svg aria-hidden="true" class="h-5 w-5" fill="none" viewBox="0 0 24 24">
                <rect height="16" rx="2" stroke="currentColor" stroke-width="1.7" width="14" x="5" y="5" />
                <path d="M9 9h6M9 13h6M9 17h3M9 3v4m6-4v4" stroke="currentColor" stroke-linecap="round" stroke-width="1.7" />
              </svg>
              {{ card.activityCount }} {{ card.activityCount === 1 ? "atividade" : "atividades" }}
            </span>
            <span v-if="card.participantCount === null && card.activityCount === null" class="text-sm">
              Detalhes da turma
            </span>
          </div>

          <div class="mt-auto pt-5">
            <div class="mb-4 border-t border-[#E3DACE]"></div>
            <p v-if="card.classroom.status === 'archived'" class="text-[#52657D]">
              Histórico disponível
            </p>
            <p v-else-if="card.pendingDeliveryCount !== null" class="text-[#AA4243]">
              {{ card.pendingDeliveryCount }}
              {{ card.pendingDeliveryCount === 1 ? "entrega pendente" : "entregas pendentes" }}
            </p>
            <p v-else class="text-[#52657D]">Atividades em andamento</p>
          </div>
        </RouterLink>
      </li>
    </ul>

    <div
      v-if="isCreateDialogOpen"
      class="fixed inset-0 z-50 flex items-center justify-center bg-[#10223B]/55 p-4"
      role="presentation"
      @click.self="isCreateDialogOpen = false"
    >
      <section
        aria-labelledby="create-classroom-title"
        aria-modal="true"
        class="w-full max-w-lg rounded-3xl border border-[#E3DACE] bg-white p-6 shadow-2xl md:p-8"
        role="dialog"
      >
        <div class="mb-6 flex items-start justify-between gap-4">
          <div>
            <h2 id="create-classroom-title" class="classroom-serif text-3xl">Nova turma</h2>
            <p class="mt-2 text-[#52657D]">Dê um nome para sua nova turma.</p>
          </div>
          <BaseButton
            aria-label="Fechar"
            class="rounded-full p-2 text-[#52657D] hover:bg-[#F0ECE5]"
            variant="ghost"
            type="button"
            @click="isCreateDialogOpen = false"
          >
            <svg aria-hidden="true" class="h-5 w-5" fill="none" viewBox="0 0 20 20">
              <path d="m5 5 10 10M15 5 5 15" stroke="currentColor" stroke-linecap="round" stroke-width="1.8" />
            </svg>
          </BaseButton>
        </div>

        <form class="flex flex-col gap-5" @submit.prevent="createClassroom">
          <label class="flex flex-col gap-2 font-medium" for="classroom-name">
            Nome da turma
            <input
              id="classroom-name"
              v-model="name"
              autofocus
              class="rounded-xl border border-[#D8CEBF] bg-white px-4 py-3 font-normal outline-none transition focus:border-[#1D3F69] focus:ring-2 focus:ring-[#1D3F69]/15"
              maxlength="120"
              placeholder="Ex.: Física — 3º Ano A"
              required
            />
          </label>
          <p v-if="error" class="text-sm text-red-700" role="alert">{{ error }}</p>
          <div class="flex justify-end gap-3">
            <BaseButton
              class="rounded-xl border-[#D8CEBF] px-4 py-3 text-[#52657D] hover:bg-[#F0ECE5]"
              variant="outline"
              type="button"
              @click="isCreateDialogOpen = false"
            >
              Cancelar
            </BaseButton>
            <BaseButton
              class="rounded-xl px-5 py-3 font-semibold hover:bg-[#173456] disabled:cursor-not-allowed disabled:opacity-60"
              variant="secondary"
              :disabled="isCreating || !name.trim()"
              type="submit"
            >
              {{ isCreating ? "Criando..." : "Criar turma" }}
            </BaseButton>
          </div>
        </form>
      </section>
    </div>
  </main>
</template>

