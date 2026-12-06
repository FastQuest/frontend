<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import { RouterLink, useRoute, useRouter } from "vue-router";
import BaseButton from "@/components/ui/BaseButton.vue";
import { useAuthStore } from "@/stores/authStore";
import type {
  ClassroomActivity,
  Classroom,
  ClassroomCollaborator,
  ClassroomParticipant,
} from "@/models/Classroom";
import { classroomRepository } from "@/repositories/classroomRepository";
import { classroomActivityRepository } from "@/repositories/classroomActivityRepository";
import { questionSetRepository } from "@/repositories/questionSetRepository";
import type { List } from "@/models/List";
import type { Pagination } from "@/models/Pagination";
import {
  submissionRepository,
  type Submission,
} from "@/repositories/submissionRepository";

type ClassroomPanelTab = "Atividades" | "Participantes" | "Resultados";

interface ClassroomMember {
  userId: number;
  name: string;
  email?: string;
  status: "active" | "inactive";
  role: "Participante" | "Colaborador";
}

const route = useRoute();
const router = useRouter();
const authStore = useAuthStore();
const classroom = ref<Classroom | null>(null);
const participants = ref<ClassroomParticipant[]>([]);
const collaborators = ref<ClassroomCollaborator[]>([]);
const activities = ref<ClassroomActivity[]>([]);
const questionSets = ref<List[]>([]);
const submissions = ref<Submission[]>([]);
const submissionsPagination = ref<Pagination>({
  current_page: 1,
  last_page: 1,
  per_page: 10,
  total: 0,
});
const activitySubmissionCounts = ref<Record<number, number>>({});
const activeTab = ref<ClassroomPanelTab>("Atividades");
const isActivityFormOpen = ref(false);
const participantId = ref("");
const collaboratorId = ref("");
const invitationUserId = ref("");
const isLoading = ref(true);
const isSaving = ref(false);
const error = ref("");
const participantNotice = ref("");
const activityError = ref("");
const submissionsError = ref("");
const submissionStatsError = ref("");
const success = ref("");
const activityTitle = ref("");
const questionSetId = ref("");
const activityDeadline = ref("");
const resultActivityId = ref("");
const invitationId = ref<number | null>(null);
const hasManagementAccess = ref(false);
const isOwner = computed(() => classroom.value?.creator_id === authStore.user?.id);
const isAdmin = computed(
  () =>
    authStore.user?.is_admin === true ||
    authStore.user?.role?.toLowerCase() === "admin",
);
const canManage = computed(() => isOwner.value || hasManagementAccess.value);
const canManageCollaborators = computed(() => isOwner.value || isAdmin.value);
const roleLabel = computed(() =>
  isOwner.value
    ? "Criador"
    : isAdmin.value
      ? "Admin"
      : hasManagementAccess.value
        ? "Colaborador"
        : "Participante",
);
const members = computed<ClassroomMember[]>(() => [
  ...participants.value.map((participant) => ({
    userId: participant.user_id,
    name:
      participant.name ||
      (authStore.user?.id === participant.user_id ? authStore.user.name : "") ||
      `Usuário #${participant.user_id}`,
    email: participant.email,
    status: participant.status ?? "active",
    role: "Participante" as const,
  })),
  ...collaborators.value.map((collaborator) => ({
    userId: collaborator.user_id,
    name:
      collaborator.name ||
      (authStore.user?.id === collaborator.user_id ? authStore.user.name : "") ||
      `Usuário #${collaborator.user_id}`,
    email: collaborator.email,
    status: collaborator.status === "inactive" ? "inactive" as const : "active" as const,
    role: "Colaborador" as const,
  })),
]);
const expectedSubmissionCount = computed(
  () => participants.value.length * activities.value.length,
);
const submittedSubmissionCount = computed(() =>
  Object.values(activitySubmissionCounts.value).reduce((total, count) => total + count, 0),
);
const submissionStatsAvailable = computed(
  () =>
    canManage.value &&
    activities.value.every(
      (activity) => activitySubmissionCounts.value[activity.id] !== undefined,
    ),
);
const completionRate = computed(() =>
  expectedSubmissionCount.value > 0
    ? Math.min(
        100,
        Math.round((submittedSubmissionCount.value / expectedSubmissionCount.value) * 100),
      )
    : 0,
);
const pendingActiveSubmissions = computed(() =>
  activities.value
    .filter((activity) => activity.status === "active")
    .reduce(
      (total, activity) =>
        total +
        Math.max(
          0,
          participants.value.length - (activitySubmissionCounts.value[activity.id] ?? 0),
        ),
      0,
    ),
);

async function loadClassroom() {
  isLoading.value = true;
  error.value = "";
  const classroomId = Number(route.params.id);
  if (!Number.isInteger(classroomId) || classroomId <= 0) {
    error.value = "Identificador de turma inválido.";
    isLoading.value = false;
    return;
  }

  const [classroomsResult, participantsResult, collaboratorsResult, activitiesResult] = await Promise.all([
    classroomRepository.getClassrooms(),
    classroomRepository.getParticipants(classroomId),
    classroomRepository.getCollaborators(classroomId),
    classroomActivityRepository.getActivities(classroomId),
  ]);
  classroom.value =
    classroomsResult.data?.find((item) => item.id === classroomId) ?? null;
  if (classroomsResult.error) error.value = classroomsResult.error;
  else if (!classroom.value) error.value = "Turma não encontrada.";

  participantNotice.value = "";
  if (participantsResult.error) {
    if (participantsResult.status === 403) {
      participantNotice.value = "A lista de participantes está disponível apenas para a equipe da turma.";
    } else if (!error.value) {
      error.value = participantsResult.error;
    }
  }
  if (
    collaboratorsResult.error &&
    collaboratorsResult.status !== 403 &&
    !error.value
  ) {
    error.value = collaboratorsResult.error;
  }
  participants.value = participantsResult.data ?? [];
  collaborators.value = collaboratorsResult.data ?? [];
  hasManagementAccess.value = Boolean(collaboratorsResult.data);
  activities.value = activitiesResult.data ?? [];
  activeTab.value = "Atividades";
  activityError.value = activitiesResult.error ?? "";
  if (canManage.value) {
    const listsResult = await questionSetRepository.getLists({ page: 1, perPage: 100 });
    if (listsResult.error) activityError.value = listsResult.error;
    else questionSets.value = listsResult.data?.items ?? [];
    resultActivityId.value = "";
    await Promise.all([loadSubmissions(), loadActivitySubmissionCounts()]);
  }
  isLoading.value = false;
}

async function loadSubmissions(page = submissionsPagination.value.current_page) {
  if (!canManage.value) return;
  submissionsError.value = "";
  submissions.value = [];
  const result = await submissionRepository.getClassroomSubmissions(
    Number(route.params.id),
    {
      activityId: resultActivityId.value ? Number(resultActivityId.value) : undefined,
      page,
      perPage: submissionsPagination.value.per_page,
    },
  );
  if (result.error) {
    submissionsError.value = result.error;
    return;
  }
  submissions.value = result.data?.data ?? [];
  submissionsPagination.value =
    result.data?.pagination ?? submissionsPagination.value;
}

async function loadActivitySubmissionCounts() {
  submissionStatsError.value = "";
  const counts: Record<number, number> = {};
  const results = await Promise.all(
    activities.value.map((activity) =>
      submissionRepository.getClassroomSubmissions(Number(route.params.id), {
        activityId: activity.id,
        page: 1,
        perPage: 1,
      }),
    ),
  );
  results.forEach((result, index) => {
    const activity = activities.value[index];
    if (activity && result.data) {
      counts[activity.id] = result.data.pagination.total;
    } else if (result.error && !submissionStatsError.value) {
      submissionStatsError.value = result.error;
    }
  });
  activitySubmissionCounts.value = counts;
}

async function filterSubmissions() {
  submissionsPagination.value.current_page = 1;
  await loadSubmissions(1);
}

async function addParticipant() {
  const userId = Number(participantId.value);
  if (!Number.isInteger(userId) || userId <= 0 || isSaving.value) {
    error.value = "Informe um ID de usuário válido.";
    return;
  }

  isSaving.value = true;
  error.value = "";
  success.value = "";
  const result = await classroomRepository.addParticipant(Number(route.params.id), {
    user_id: userId,
  });
  if (result.error) {
    error.value = result.error;
  } else {
    participantId.value = "";
    success.value = "Participante adicionado.";
    const result = await classroomRepository.getParticipants(Number(route.params.id));
    if (result.error) error.value = result.error;
    else {
      participants.value = result.data ?? [];
      await loadActivitySubmissionCounts();
    }
  }
  isSaving.value = false;
}

async function removeParticipant(userId: number) {
  if (isSaving.value) return;
  isSaving.value = true;
  error.value = "";
  success.value = "";
  const result = await classroomRepository.removeParticipant(
    Number(route.params.id),
    userId,
  );
  if (result.error) {
    error.value = result.error;
  } else {
    participants.value = participants.value.map((participant) =>
      participant.user_id === userId
        ? { ...participant, status: "inactive" }
        : participant,
    );
    success.value = "Participante removido. O histórico de respostas foi preservado.";
    const refreshed = await classroomRepository.getParticipants(Number(route.params.id));
    if (refreshed.error) error.value = refreshed.error;
    else participants.value = refreshed.data ?? [];
    await loadActivitySubmissionCounts();
  }
  isSaving.value = false;
}

async function addCollaborator() {
  const userId = Number(collaboratorId.value);
  if (!Number.isInteger(userId) || userId <= 0 || isSaving.value) {
    error.value = "Informe um ID de usuário válido.";
    return;
  }

  isSaving.value = true;
  error.value = "";
  success.value = "";
  const result = await classroomRepository.addCollaborator(Number(route.params.id), {
    user_id: userId,
  });
  if (result.error) {
    error.value = result.error;
  } else {
    collaboratorId.value = "";
    success.value = "Colaborador adicionado.";
    const refreshed = await classroomRepository.getCollaborators(Number(route.params.id));
    if (refreshed.error) error.value = refreshed.error;
    else collaborators.value = refreshed.data ?? [];
  }
  isSaving.value = false;
}

async function removeCollaborator(userId: number) {
  if (isSaving.value) return;
  isSaving.value = true;
  error.value = "";
  success.value = "";
  const result = await classroomRepository.removeCollaborator(
    Number(route.params.id),
    userId,
  );
  if (result.error) {
    error.value = result.error;
  } else {
    collaborators.value = collaborators.value.filter((item) => item.user_id !== userId);
    success.value = "Colaborador removido.";
  }
  isSaving.value = false;
}

async function createInvitation() {
  const userId = Number(invitationUserId.value);
  if (!Number.isInteger(userId) || userId <= 0 || isSaving.value) {
    error.value = "Informe um ID de usuário válido.";
    return;
  }

  isSaving.value = true;
  error.value = "";
  success.value = "";
  invitationId.value = null;
  const result = await classroomRepository.createInvitation(Number(route.params.id), {
    user_id: userId,
  });
  if (result.error) {
    error.value = result.error;
  } else if (result.data) {
    invitationUserId.value = "";
    invitationId.value = result.data.id;
    success.value = `Convite criado. Expira em ${new Date(result.data.expires_at).toLocaleString()}.`;
  }
  isSaving.value = false;
}

async function revokeInvitation() {
  if (!invitationId.value || isSaving.value) return;
  isSaving.value = true;
  error.value = "";
  const result = await classroomRepository.revokeInvitation(
    Number(route.params.id),
    invitationId.value,
  );
  if (result.error) {
    error.value = result.error;
  } else {
    invitationId.value = null;
    success.value = "Convite revogado.";
  }
  isSaving.value = false;
}

async function toggleStatus() {
  if (!classroom.value || isSaving.value) return;
  isSaving.value = true;
  error.value = "";
  success.value = "";
  const nextStatus = classroom.value.status === "active" ? "archived" : "active";
  const result = await classroomRepository.updateStatus(classroom.value.id, nextStatus);
  if (result.error) {
    error.value = result.error;
  } else {
    classroom.value.status = nextStatus;
    success.value = nextStatus === "active" ? "Turma reativada." : "Turma arquivada.";
  }
  isSaving.value = false;
}

async function createActivity() {
  const title = activityTitle.value.trim();
  const selectedQuestionSetId = Number(questionSetId.value);
  if (!title || !Number.isInteger(selectedQuestionSetId) || selectedQuestionSetId <= 0 || isSaving.value) {
    activityError.value = "Informe um título e selecione uma lista.";
    return;
  }

  let deadlineAt: string | undefined;
  if (activityDeadline.value) {
    const deadline = new Date(activityDeadline.value);
    if (Number.isNaN(deadline.getTime())) {
      activityError.value = "Informe um prazo válido.";
      return;
    }
    deadlineAt = deadline.toISOString();
  }

  isSaving.value = true;
  activityError.value = "";
  const result = await classroomActivityRepository.createActivity(
    Number(route.params.id),
    {
      title,
      question_set_id: selectedQuestionSetId,
      ...(deadlineAt ? { deadline_at: deadlineAt } : {}),
    },
  );
  if (result.error) {
    activityError.value = result.error;
  } else if (result.data) {
    activities.value.unshift(result.data);
    activityTitle.value = "";
    questionSetId.value = "";
    activityDeadline.value = "";
    isActivityFormOpen.value = false;
    await Promise.all([loadActivitySubmissionCounts(), loadSubmissions()]);
  }
  isSaving.value = false;
}

async function toggleActivityStatus(activity: ClassroomActivity) {
  if (isSaving.value) return;
  isSaving.value = true;
  activityError.value = "";
  const nextStatus = activity.status === "active" ? "inactive" : "active";
  const result = await classroomActivityRepository.updateStatus(
    Number(route.params.id),
    activity.id,
    nextStatus,
  );
  if (result.error) {
    activityError.value = result.error;
  } else {
    activity.status = nextStatus;
  }
  isSaving.value = false;
}

function getActivitySubmissionCount(activity: ClassroomActivity): number | null {
  return activitySubmissionCounts.value[activity.id] ?? null;
}

function getActivityPendingCount(activity: ClassroomActivity): number | null {
  const submittedCount = getActivitySubmissionCount(activity);
  if (submittedCount === null) return null;
  return Math.max(0, participants.value.length - submittedCount);
}

function getActivityCompletionPercent(activity: ClassroomActivity): number {
  const submittedCount = getActivitySubmissionCount(activity);
  if (submittedCount === null || participants.value.length === 0) return 0;
  return Math.min(100, Math.round((submittedCount / participants.value.length) * 100));
}

function getSubmissionUserName(submission: Submission): string {
  return (
    submission.user?.name ||
    participants.value.find((participant) => participant.user_id === submission.user_id)?.name ||
    `Usuário #${submission.user_id}`
  );
}

function openInviteTab() {
  activeTab.value = "Participantes";
}

function openActivityForm() {
  activeTab.value = "Atividades";
  isActivityFormOpen.value = true;
}

function openActivity(activity: ClassroomActivity) {
  if (!classroom.value) return;
  router.push({
    name: canManage.value ? "classroom-activity-results" : "classroom-activity",
    params: {
      classroomId: classroom.value.id,
      activityId: activity.id,
    },
  });
}

onMounted(loadClassroom);
watch(() => route.params.id, loadClassroom);
</script>

<template>
  <main class="page-gutter min-h-screen bg-white py-12 text-black">

    <p v-if="isLoading" role="status">Carregando turma...</p>
    <template v-else-if="classroom">
      <header class="mb-7 flex flex-wrap items-end justify-between gap-5">
        <div>
          <h1 class="text-3xl font-semibold text-[#142744] md:text-4xl">{{ classroom.name }}</h1>
          <p class="mb-2 text-sm text-gray-500">
            Turma {{ classroom.is_private ? "privada" : "pública" }} · Você é {{ roleLabel.toLowerCase() }}
          </p>
        </div>
        <div v-if="canManage" class="flex flex-wrap gap-2">
          <BaseButton
            class="inline-flex items-center gap-2 rounded-lg  px-4 py-2.5 text-sm font-medium text-black hover:bg-blue-50 disabled:opacity-60"
            variant="outline"
            type="button"
            @click="openInviteTab"
          >
            <img class="h-4 w-4" src="/public/imgs/profile.svg" alt="">
            Convidar
          </BaseButton>
          <BaseButton
            class="inline-flex items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-medium disabled:opacity-60"
            variant="primary"
            type="button"
            @click="openActivityForm"
          >
            <svg aria-hidden="true" class="h-4 w-4" fill="none" viewBox="0 0 20 20">
              <path d="M10 4v12M4 10h12" stroke="currentColor" stroke-linecap="round" stroke-width="1.8" />
            </svg>
            Atribuir lista
          </BaseButton>
        </div>
      </header>

      <p v-if="error" class="mb-4 text-red-700" role="alert">{{ error }}</p>
      <p v-if="success" class="mb-4 text-green-700" role="status">{{ success }}</p>

      <nav class="mb-6 flex gap-1 border-b border-gray-200" aria-label="Seções da turma">
        <button
          v-for="tab in (canManage ? ['Atividades', 'Participantes', 'Resultados'] : ['Atividades'])"
          :key="tab"
          class="hover:cursor-pointer -mb-px whitespace-nowrap border-b-2 px-4 py-3 text-sm font-medium transition"
          :class="activeTab === tab ? 'border-[#1D3F69] text-[#142744]' : 'border-transparent text-gray-500 hover:text-[#142744]'"
          type="button"
          @click="activeTab = tab as ClassroomPanelTab"
        >
          {{ tab }}
        </button>
      </nav>

      <RouterLink
        v-if="!canManage"
        class="mb-6 inline-block text-sm text-black underline"
        to="/classroom-invitations/accept"
      >
        Aceitar convite por ID
      </RouterLink>

      <div v-if="activeTab === 'Participantes' && canManage" class="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <section class="overflow-hidden rounded-xl border border-gray-200 bg-white">
          <div class="border-b border-gray-200 px-5 py-4">
            <h2 class="font-medium text-[#142744]">Pessoas na turma</h2>
            <p class="mt-1 text-sm text-gray-500">{{ members.length }} pessoa(s)</p>
          </div>
          <p v-if="participantNotice" class="p-5 text-sm text-gray-600">{{ participantNotice }}</p>
          <p v-else-if="members.length === 0" class="p-5 text-sm text-gray-600">
            Ainda não há participantes ou colaboradores listados.
          </p>
          <div v-else class="overflow-x-auto">
            <table class="w-full text-left text-sm">
              <thead class="border-b bg-gray-50 text-xs uppercase tracking-wide text-gray-500">
                <tr>
                  <th class="px-5 py-3 font-medium">Pessoa</th>
                  <th class="px-3 py-3 font-medium">Papel</th>
                  <th class="px-3 py-3 text-right font-medium">Status</th>
                  <th class="px-5 py-3 text-right font-medium">Ações</th>
                </tr>
              </thead>
              <tbody>
                <tr
                  v-for="member in members"
                  :key="`${member.role}-${member.userId}`"
                  class="border-b last:border-0"
                >
                  <td class="px-5 py-3">
                    <p class="font-medium text-[#142744]">{{ member.name }}</p>
                    <p v-if="member.email" class="text-xs text-gray-500">{{ member.email }}</p>
                  </td>
                  <td class="px-3 py-3">
                    <span
                      class="rounded-full px-2.5 py-1 text-xs font-medium"
                      :class="member.role === 'Colaborador' ? 'bg-[#FFD5C2] text-[#9F351B]' : 'bg-gray-100 text-[#52657D]'"
                    >
                      {{ member.role }}
                    </span>
                  </td>
                  <td class="px-3 py-3 text-right text-gray-500">
                    {{ member.status === "inactive" ? "Removido" : "Ativo" }}
                  </td>
                  <td class="px-5 py-3 text-right">
                    <BaseButton
                      v-if="member.role === 'Participante' && member.status === 'active'"
                      class="text-xs text-red-700 hover:underline disabled:opacity-60"
                      variant="ghost"
                      :disabled="isSaving"
                      type="button"
                      @click="removeParticipant(member.userId)"
                    >
                      Remover
                    </BaseButton>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        <aside class="space-y-4">
          <section class="rounded-xl border border-gray-200 bg-white p-5">
            <h2 class="text-lg font-medium text-[#142744]">Convite individual</h2>
            <p class="mt-1 text-sm text-gray-500">
              Convite válido por sete dias. O backend aceita convites pelo ID.
            </p>
            <form class="mt-4 flex flex-col gap-3" @submit.prevent="createInvitation">
              <label class="text-sm font-medium" for="invitation-user-id">ID do usuário</label>
              <input
                id="invitation-user-id"
                v-model="invitationUserId"
                class="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm outline-none focus:"
                min="1"
                placeholder="Ex.: 42"
                required
                type="number"
              />
              <BaseButton
                class="rounded-lg px-4 py-2.5 text-sm font-medium disabled:opacity-60"
                variant="secondary"
                :disabled="isSaving"
                type="submit"
              >
                {{ isSaving ? "Enviando..." : "Enviar convite" }}
              </BaseButton>
            </form>
            <div v-if="invitationId" class="mt-4 rounded-lg bg-gray-50 p-3 text-sm">
              <p>Compartilhe o ID <strong>#{{ invitationId }}</strong> com o convidado.</p>
              <BaseButton
                class="mt-2 text-red-700 underline disabled:opacity-60"
                variant="ghost"
                :disabled="isSaving"
                type="button"
                @click="revokeInvitation"
              >
                Revogar convite
              </BaseButton>
            </div>
          </section>

          <section class="rounded-xl border border-gray-200 bg-white p-5">
            <h2 class="text-lg font-medium text-[#142744]">Adicionar participante</h2>
            <form class="mt-4 flex flex-col gap-3" @submit.prevent="addParticipant">
              <label class="text-sm font-medium" for="participant-id">ID do usuário</label>
              <input
                id="participant-id"
                v-model="participantId"
                class="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm outline-none focus:"
                min="1"
                placeholder="Ex.: 42"
                required
                type="number"
              />
              <BaseButton
                class="rounded-lg  px-4 py-2.5 text-sm font-medium text-black hover:bg-blue-50 disabled:opacity-60"
                variant="outline"
                :disabled="isSaving"
                type="submit"
              >
                Adicionar diretamente
              </BaseButton>
            </form>
          </section>

          <section class="rounded-xl border border-gray-200 bg-white p-5">
            <h2 class="text-lg font-medium text-[#142744]">Colaboradores</h2>
            <p class="mt-1 text-sm text-gray-500">
              Colaboradores podem gerenciar atividades, participantes e resultados.
            </p>
            <form
              v-if="canManageCollaborators"
              class="mt-4 flex flex-col gap-3"
              @submit.prevent="addCollaborator"
            >
              <label class="text-sm font-medium" for="collaborator-id">ID do usuário</label>
              <input
                id="collaborator-id"
                v-model="collaboratorId"
                class="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm outline-none focus:"
                min="1"
                placeholder="Ex.: 42"
                required
                type="number"
              />
              <BaseButton
                class="rounded-lg border-gray-300 px-4 py-2.5 text-sm font-medium text-[#52657D] hover:bg-gray-50 disabled:opacity-60"
                variant="outline"
                :disabled="isSaving"
                type="submit"
              >
                Adicionar colaborador
              </BaseButton>
            </form>
            <ul v-if="collaborators.length" class="mt-4 divide-y divide-gray-200">
              <li
                v-for="collaborator in collaborators"
                :key="collaborator.id ?? collaborator.user_id"
                class="flex items-center justify-between gap-3 py-3 text-sm"
              >
                <span>{{ collaborator.name ?? `Usuário #${collaborator.user_id}` }}</span>
                <BaseButton
                  v-if="canManageCollaborators"
                  class="text-xs text-red-700 hover:underline disabled:opacity-60"
                  variant="ghost"
                  :disabled="isSaving"
                  type="button"
                  @click="removeCollaborator(collaborator.user_id)"
                >
                  Remover
                </BaseButton>
              </li>
            </ul>
            <p v-else class="mt-4 text-sm text-gray-500">Nenhum colaborador ativo.</p>
          </section>

          <section v-if="canManage" class="rounded-xl border border-red-100 bg-white p-5">
            <h2 class="text-lg font-medium text-[#142744]">
              {{ classroom.status === "active" ? "Arquivar turma" : "Reativar turma" }}
            </h2>
            <p class="mt-1 text-sm text-gray-500">
              {{ classroom.status === "active" ? "O histórico continuará disponível para consulta." : "A turma voltará a ficar ativa." }}
            </p>
            <BaseButton
              class="mt-4 rounded-lg border-red-200 px-4 py-2 text-sm font-medium text-red-700 hover:bg-red-50 disabled:opacity-60"
              :variant="classroom.status === 'active' ? 'danger' : 'secondary'"
              :disabled="isSaving"
              type="button"
              @click="toggleStatus"
            >
              {{ classroom.status === "active" ? "Arquivar" : "Reativar" }}
            </BaseButton>
          </section>
        </aside>
      </div>

      <section v-if="activeTab === 'Atividades'" class="space-y-4">
        <div v-if="isActivityFormOpen && canManage" class="rounded-xl border border-gray-200 bg-white p-5">
          <div class="mb-4 flex items-center justify-between gap-4">
            <div>
              <h2 class="font-medium text-[#142744]">Atribuir lista</h2>
              <p class="mt-1 text-sm text-gray-500">A turma recebe uma cópia congelada da lista selecionada.</p>
            </div>
            <BaseButton
              class="text-sm text-gray-500 underline"
              variant="ghost"
              type="button"
              @click="isActivityFormOpen = false"
            >
              Cancelar
            </BaseButton>
          </div>
          <form class="grid gap-3 md:grid-cols-2 xl:grid-cols-4" @submit.prevent="createActivity">
            <label class="sr-only" for="activity-title">Título da atividade</label>
            <input
              id="activity-title"
              v-model="activityTitle"
              class="rounded-lg border border-gray-300 px-4 py-3 outline-none focus:"
              maxlength="160"
              placeholder="Título da atividade"
              required
            />
            <label class="sr-only" for="activity-question-set">Lista de questões</label>
            <select
              id="activity-question-set"
              v-model="questionSetId"
              class="rounded-lg border border-gray-300 bg-white px-4 py-3 outline-none focus:"
              required
            >
              <option disabled value="">Selecione uma lista</option>
              <option v-for="list in questionSets" :key="list.id" :value="String(list.id)">
                {{ list.name }}
              </option>
            </select>
            <label class="flex flex-col gap-2 text-sm font-medium" for="activity-deadline">
              Prazo de entrega <span class="font-normal text-gray-500">(opcional)</span>
              <input
                id="activity-deadline"
                v-model="activityDeadline"
                class="rounded-lg border border-gray-300 bg-white px-4 py-3 font-normal outline-none focus:ring-2 focus:ring-blue-500"
                type="datetime-local"
              />
            </label>
            <BaseButton
              class="rounded-lg px-5 py-3 disabled:opacity-60"
              variant="secondary"
              :disabled="isSaving || questionSets.length === 0"
              type="submit"
            >
              {{ isSaving ? "Atribuindo..." : "Atribuir" }}
            </BaseButton>
          </form>
        </div>

        <p v-if="activityError" class="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700" role="alert">
          {{ activityError }}
        </p>
        <p v-if="activities.length === 0" class="rounded-xl border border-dashed border-gray-300 px-5 py-12 text-center text-gray-500">
          Ainda não há atividades nesta turma.
        </p>
        <div v-else class="space-y-3">
          <li
            v-for="activity in activities"
            :key="activity.id"
            class="bg-[#FAFAFA] shadow-lg/30 flex items-center w-full gap-5 p-5 rounded-2xl relative cursor-pointer"
            @click="openActivity(activity)"
          >
            <img class="h-28" src="/public/imgs/list/list_file_1.png" alt="">
            <article
              class="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4 transition w-full"
            >
              <div class="min-w-0">
                <div class="flex flex-wrap items-center gap-2">
                  <h2 class="truncate font-medium text-[#142744]">{{ activity.title }}</h2>
                  <span class="rounded-full bg-gray-100 px-2.5 py-1 text-xs text-gray-600">
                    Versão {{ activity.version_id }}
                  </span>
                  <span
                    v-if="activity.status !== 'active'"
                    class="rounded-full bg-[#FFD5C2] px-2.5 py-1 text-xs text-[#9F351B]"
                  >
                    Encerrada
                  </span>
                </div>
                <p class="mt-1 text-sm text-gray-500">
                  {{ activity.questions.length }} questões ·
                  {{ activity.deadline_at ? new Date(activity.deadline_at).toLocaleString("pt-BR") : "Sem prazo definido" }}
                </p>
                <template v-if="canManage && getActivitySubmissionCount(activity) !== null">
                  <div class="mt-3 h-2 max-w-md overflow-hidden rounded-full bg-gray-100">
                    <div
                      class="h-full rounded-full bg-emerald-500 transition-all"
                      :style="{ width: `${getActivityCompletionPercent(activity)}%` }"
                    ></div>
                  </div>
                  <p class="mt-2 text-xs text-gray-500">
                    {{ getActivitySubmissionCount(activity) }} entregas ·
                    {{ getActivityPendingCount(activity) }} pendentes
                  </p>
                </template>
              </div>
              <div class="flex shrink-0 flex-col items-end gap-2 sm:flex-row">
                <BaseButton
                  v-if="canManage"
                  class="rounded-lg border-gray-300 px-3 py-2 text-xs font-medium text-[#52657D] hover:bg-white disabled:opacity-60"
                  variant="outline"
                  :disabled="isSaving"
                  type="button"
                  @click.stop="toggleActivityStatus(activity)"
                >
                  {{ activity.status === "active" ? "Encerrar" : "Reabrir" }}
                </BaseButton>
              </div>
            </article>
          </li>
          <p class="pt-2 text-xs text-gray-500">
            Cada atividade usa uma cópia congelada da lista. Alterações na lista original não afetam a turma.
          </p>
        </div>
      </section>

      <section v-if="activeTab === 'Resultados' && canManage" class="space-y-6">
        <p v-if="submissionStatsError" class="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700" role="alert">
          Não foi possível calcular todos os indicadores: {{ submissionStatsError }}
        </p>
        <div class="grid gap-4 md:grid-cols-3">
          <article class="rounded-xl border border-gray-200 bg-white p-5">
            <p class="text-sm text-gray-500">Taxa de realização</p>
            <p class="mt-2 text-4xl font-semibold text-[#142744]">
              {{ submissionStatsAvailable ? `${completionRate}%` : "—" }}
            </p>
            <p class="mt-1 text-xs text-gray-500">
              {{ submissionStatsAvailable ? `${submittedSubmissionCount} de ${expectedSubmissionCount} entregas` : "Dados indisponíveis" }}
            </p>
          </article>
          <article class="rounded-xl border border-gray-200 bg-white p-5">
            <p class="text-sm text-gray-500">Submissões recebidas</p>
            <p class="mt-2 text-4xl font-semibold text-[#142744]">
              {{ submissionStatsAvailable ? submittedSubmissionCount : "—" }}
            </p>
            <p class="mt-1 text-xs text-gray-500">Em todas as atividades da turma</p>
          </article>
          <article class="rounded-xl border border-gray-200 bg-white p-5">
            <p class="text-sm text-gray-500">Entregas pendentes</p>
            <p class="mt-2 text-4xl font-semibold text-[#AA4243]">
              {{ submissionStatsAvailable ? pendingActiveSubmissions : "—" }}
            </p>
            <p class="mt-1 text-xs text-gray-500">Considerando atividades ativas</p>
          </article>
        </div>

        <section class="rounded-xl border border-gray-200 bg-white p-5">
          <div class="mb-5 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 class="text-lg font-medium text-[#142744]">Submissões</h2>
              <p class="mt-1 text-sm text-gray-500">Consulte as entregas recebidas pela turma.</p>
            </div>
            <label class="flex items-center gap-2 text-sm">
              <span>Atividade</span>
              <select
                v-model="resultActivityId"
                class="rounded-lg border border-gray-300 bg-white px-3 py-2"
                @change="filterSubmissions"
              >
                <option value="">Todas</option>
                <option v-for="activity in activities" :key="activity.id" :value="String(activity.id)">
                  {{ activity.title }}
                </option>
              </select>
            </label>
          </div>
          <p v-if="submissionsError" class="mb-4 text-sm text-red-700" role="alert">
            {{ submissionsError }}
          </p>
          <p v-if="submissions.length === 0" class="py-8 text-center text-sm text-gray-500">
            Nenhuma submissão encontrada.
          </p>
          <ul v-else class="divide-y divide-gray-200">
            <li
              v-for="submission in submissions"
              :key="submission.id"
              class="flex flex-wrap items-center justify-between gap-3 py-4"
            >
              <div>
                <p class="font-medium text-[#142744]">
                  {{ getSubmissionUserName(submission) }}
                </p>
                <p class="mt-1 text-sm text-gray-500">
                  {{ activities.find((item) => item.id === submission.activity_id)?.title ?? `Atividade #${submission.activity_id}` }}
                  · {{ new Date(submission.created_at).toLocaleString() }}
                  · {{ submission.answers?.length ?? 0 }} respostas
                </p>
              </div>
              <RouterLink
                class="text-sm font-medium text-black underline"
                :to="`/submissions/${submission.id}`"
              >
                Ver submissão
              </RouterLink>
            </li>
          </ul>
          <nav
            v-if="submissionsPagination.last_page > 1"
            aria-label="Paginação das submissões"
            class="mt-5 flex items-center justify-between border-t border-gray-200 pt-4"
          >
            <BaseButton
              class="rounded-lg border-gray-300 px-4 py-2 text-sm disabled:opacity-50"
              variant="outline"
              :disabled="submissionsPagination.current_page <= 1"
              type="button"
              @click="loadSubmissions(submissionsPagination.current_page - 1)"
            >
              Anterior
            </BaseButton>
            <span class="text-sm text-gray-500">
              Página {{ submissionsPagination.current_page }} de {{ submissionsPagination.last_page }}
            </span>
            <BaseButton
              class="rounded-lg border-gray-300 px-4 py-2 text-sm disabled:opacity-50"
              variant="outline"
              :disabled="submissionsPagination.current_page >= submissionsPagination.last_page"
              type="button"
              @click="loadSubmissions(submissionsPagination.current_page + 1)"
            >
              Próxima
            </BaseButton>
          </nav>
        </section>
      </section>
    </template>
    <p v-else-if="!error" class="text-gray-600">Turma não encontrada.</p>
  </main>
</template>
