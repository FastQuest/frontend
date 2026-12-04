<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import { RouterLink, useRoute, useRouter } from "vue-router";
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
const participantId = ref("");
const collaboratorId = ref("");
const invitationUserId = ref("");
const isLoading = ref(true);
const isSaving = ref(false);
const error = ref("");
const participantNotice = ref("");
const activityError = ref("");
const submissionsError = ref("");
const success = ref("");
const activityTitle = ref("");
const questionSetId = ref("");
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
  participants.value = participantsResult.data ?? [];
  collaborators.value = collaboratorsResult.data ?? [];
  hasManagementAccess.value = Boolean(collaboratorsResult.data);
  activities.value = activitiesResult.data ?? [];
  activityError.value = activitiesResult.error ?? "";
  if (canManage.value) {
    const listsResult = await questionSetRepository.getLists({ page: 1, perPage: 100 });
    if (listsResult.error) activityError.value = listsResult.error;
    else questionSets.value = listsResult.data?.items ?? [];
    await loadSubmissions();
  }
  isLoading.value = false;
}

async function loadSubmissions(page = submissionsPagination.value.current_page) {
  if (!canManage.value) return;
  submissionsError.value = "";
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
    else participants.value = result.data ?? [];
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

function openInvitationAcceptance() {
  router.push("/classroom-invitations/accept");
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

  isSaving.value = true;
  activityError.value = "";
  const result = await classroomActivityRepository.createActivity(
    Number(route.params.id),
    { title, question_set_id: selectedQuestionSetId },
  );
  if (result.error) {
    activityError.value = result.error;
  } else if (result.data) {
    activities.value.unshift(result.data);
    activityTitle.value = "";
    questionSetId.value = "";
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

onMounted(loadClassroom);
watch(() => route.params.id, loadClassroom);
</script>

<template>
  <main class="page-gutter min-h-screen py-12 text-black">
    <RouterLink class="mb-6 inline-block text-[#1D3F69] underline" to="/classrooms">
      Voltar às turmas
    </RouterLink>
    <p v-if="isLoading" role="status">Carregando turma...</p>
    <template v-else-if="classroom">
      <header class="mb-8 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 class="text-3xl font-semibold">{{ classroom.name }}</h1>
          <p class="mt-2 text-gray-600">
            {{ classroom.status === "active" ? "Ativa" : "Arquivada" }} · Turma #{{ classroom.id }}
          </p>
        </div>
        <button
          v-if="canManage"
          class="rounded-lg border border-[#1D3F69] px-4 py-2 text-[#1D3F69] disabled:opacity-60"
          :disabled="isSaving"
          type="button"
          @click="toggleStatus"
        >
          {{ classroom.status === "active" ? "Arquivar turma" : "Reativar turma" }}
        </button>
      </header>

      <p v-if="error" class="mb-4 text-red-700" role="alert">{{ error }}</p>
      <p v-if="success" class="mb-4 text-green-700" role="status">{{ success }}</p>

      <section v-if="canManage" class="mb-8 rounded-xl bg-white p-5 shadow-sm">
        <h2 class="mb-4 text-xl font-medium">Adicionar participante</h2>
        <form class="flex max-w-xl flex-wrap gap-3" @submit.prevent="addParticipant">
          <label class="sr-only" for="participant-id">ID do usuário</label>
          <input
            id="participant-id"
            v-model="participantId"
            class="min-w-48 flex-1 rounded-lg border border-gray-300 px-4 py-3"
            min="1"
            placeholder="ID do usuário"
            required
            type="number"
          />
          <button
            class="rounded-lg bg-[#1D3F69] px-5 py-3 text-white disabled:opacity-60"
            :disabled="isSaving"
            type="submit"
          >
            Adicionar
          </button>
        </form>
      </section>

      <section v-if="canManage" class="mb-8 rounded-xl bg-white p-5 shadow-sm">
        <h2 class="mb-4 text-xl font-medium">Convidar participante</h2>
        <form class="flex max-w-xl flex-wrap gap-3" @submit.prevent="createInvitation">
          <label class="sr-only" for="invitation-user-id">ID do usuário</label>
          <input
            id="invitation-user-id"
            v-model="invitationUserId"
            class="min-w-48 flex-1 rounded-lg border border-gray-300 px-4 py-3"
            min="1"
            placeholder="ID do usuário"
            required
            type="number"
          />
          <button
            class="rounded-lg bg-[#1D3F69] px-5 py-3 text-white disabled:opacity-60"
            :disabled="isSaving"
            type="submit"
          >
            Criar convite
          </button>
        </form>
        <div v-if="invitationId" class="mt-4 flex flex-wrap items-center gap-3">
          <p>Compartilhe o ID do convite: <strong>{{ invitationId }}</strong></p>
          <button
            class="text-red-700 underline disabled:opacity-60"
            :disabled="isSaving"
            type="button"
            @click="revokeInvitation"
          >
            Revogar
          </button>
        </div>
        <p class="mt-3 text-sm text-gray-600">
          O backend não lista convites recebidos nem envia notificações. Compartilhe o ID com o convidado.
        </p>
      </section>

      <section v-if="canManage" class="mb-8 rounded-xl bg-white p-5 shadow-sm">
        <h2 class="mb-4 text-xl font-medium">Colaboradores</h2>
        <form
          v-if="canManageCollaborators"
          class="mb-4 flex max-w-xl flex-wrap gap-3"
          @submit.prevent="addCollaborator"
        >
          <label class="sr-only" for="collaborator-id">ID do usuário</label>
          <input
            id="collaborator-id"
            v-model="collaboratorId"
            class="min-w-48 flex-1 rounded-lg border border-gray-300 px-4 py-3"
            min="1"
            placeholder="ID do usuário"
            required
            type="number"
          />
          <button
            class="rounded-lg bg-[#1D3F69] px-5 py-3 text-white disabled:opacity-60"
            :disabled="isSaving"
            type="submit"
          >
            Adicionar colaborador
          </button>
        </form>
        <p v-if="collaborators.length === 0" class="text-gray-600">
          Nenhum colaborador ativo.
        </p>
        <ul v-else class="divide-y divide-gray-200">
          <li
            v-for="collaborator in collaborators"
            :key="collaborator.id ?? collaborator.user_id"
            class="flex items-center justify-between gap-3 py-3"
          >
            <span>{{ collaborator.name ?? `Usuário #${collaborator.user_id}` }}</span>
            <button
              v-if="canManageCollaborators"
              class="text-red-700 underline disabled:opacity-60"
              :disabled="isSaving"
              type="button"
              @click="removeCollaborator(collaborator.user_id)"
            >
              Remover
            </button>
          </li>
        </ul>
      </section>

      <section class="rounded-xl bg-white p-5 shadow-sm">
        <h2 class="mb-4 text-xl font-medium">Participantes</h2>
        <p v-if="participantNotice" class="mb-3 text-gray-600">{{ participantNotice }}</p>
        <p v-if="participants.length === 0" class="text-gray-600">
          Nenhum participante listado.
        </p>
        <ul v-else class="divide-y divide-gray-200">
          <li
            v-for="participant in participants"
            :key="participant.id ?? participant.user_id"
            class="flex flex-wrap justify-between gap-2 py-3"
          >
            <span>{{ participant.name ?? `Usuário #${participant.user_id}` }}</span>
            <span v-if="participant.email" class="text-gray-600">{{ participant.email }}</span>
          </li>
        </ul>
      </section>

      <section class="mt-8 rounded-xl bg-white p-5 shadow-sm">
        <div class="mb-5 flex flex-wrap items-center justify-between gap-3">
          <h2 class="text-xl font-medium">Atividades</h2>
          <span class="text-sm text-gray-600">{{ activities.length }} atividade(s)</span>
        </div>
        <p v-if="activityError" class="mb-4 text-red-700" role="alert">{{ activityError }}</p>
        <form
          v-if="canManage"
          class="mb-6 grid max-w-3xl gap-3 md:grid-cols-[1fr_1fr_auto]"
          @submit.prevent="createActivity"
        >
          <label class="sr-only" for="activity-title">Título da atividade</label>
          <input
            id="activity-title"
            v-model="activityTitle"
            class="rounded-lg border border-gray-300 px-4 py-3"
            maxlength="160"
            placeholder="Título da atividade"
            required
          />
          <label class="sr-only" for="activity-question-set">Lista de questões</label>
          <select
            id="activity-question-set"
            v-model="questionSetId"
            class="rounded-lg border border-gray-300 bg-white px-4 py-3"
            required
          >
            <option disabled value="">Selecione uma lista</option>
            <option v-for="list in questionSets" :key="list.id" :value="String(list.id)">
              {{ list.name }}
            </option>
          </select>
          <button
            class="rounded-lg bg-[#1D3F69] px-5 py-3 text-white disabled:opacity-60"
            :disabled="isSaving || questionSets.length === 0"
            type="submit"
          >
            Criar atividade
          </button>
        </form>
        <p v-if="canManage && questionSets.length === 0" class="mb-4 text-sm text-gray-600">
          Não há listas disponíveis para criar uma atividade.
        </p>
        <p v-if="activities.length === 0" class="text-gray-600">
          Ainda não há atividades nesta turma.
        </p>
        <ul v-else class="space-y-5">
          <li
            v-for="activity in activities"
            :key="activity.id"
            class="rounded-lg border border-gray-200 p-4"
          >
            <header class="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 class="text-lg font-medium">{{ activity.title }}</h3>
                <p class="text-sm text-gray-600">
                  {{ activity.questions.length }} questão(ões) ·
                  {{ activity.status === "active" ? "Ativa" : "Encerrada" }}
                </p>
              </div>
              <button
                v-if="canManage"
                class="rounded-lg border border-[#1D3F69] px-3 py-2 text-sm text-[#1D3F69] disabled:opacity-60"
                :disabled="isSaving"
                type="button"
                @click="toggleActivityStatus(activity)"
              >
                {{ activity.status === "active" ? "Encerrar" : "Reabrir" }}
              </button>
              <RouterLink
                v-if="activity.status === 'active'"
                class="rounded-lg bg-[#1D3F69] px-3 py-2 text-sm text-white"
                :to="{
                  name: 'answer',
                  params: { id: activity.question_set_id },
                  query: {
                    classroom_id: String(classroom.id),
                    activity_id: String(activity.id),
                  },
                }"
              >
                Responder
              </RouterLink>
            </header>
            <ol class="space-y-4">
              <li v-for="question in activity.questions" :key="question.id">
                <p class="font-medium">{{ question.position }}. {{ question.statement }}</p>
                <ul class="mt-2 grid gap-2 sm:grid-cols-2">
                  <li
                    v-for="option in question.options"
                    :key="option.id"
                    class="rounded-md bg-gray-50 px-3 py-2"
                  >
                    {{ option.text }}
                  </li>
                </ul>
              </li>
            </ol>
          </li>
        </ul>
      </section>

      <section v-if="canManage" class="mt-8 rounded-xl bg-white p-5 shadow-sm">
        <div class="mb-5 flex flex-wrap items-center justify-between gap-4">
          <h2 class="text-xl font-medium">Resultados</h2>
          <label class="flex items-center gap-2">
            <span class="text-sm">Atividade</span>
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
        <p v-if="submissionsError" class="mb-4 text-red-700" role="alert">
          {{ submissionsError }}
        </p>
        <p v-if="submissions.length === 0" class="text-gray-600">
          Nenhuma submissão encontrada.
        </p>
        <ul v-else class="divide-y divide-gray-200">
          <li
            v-for="submission in submissions"
            :key="submission.id"
            class="flex flex-wrap items-center justify-between gap-3 py-4"
          >
            <div>
              <p class="font-medium">
                {{ submission.user?.name ?? `Usuário #${submission.user_id}` }}
              </p>
              <p class="text-sm text-gray-600">
                {{ new Date(submission.created_at).toLocaleString() }}
                · {{ submission.answers?.length ?? 0 }} resposta(s)
              </p>
            </div>
            <RouterLink
              class="text-[#1D3F69] underline"
              :to="`/submissions/${submission.id}`"
            >
              Ver submissão
            </RouterLink>
          </li>
        </ul>
        <nav
          v-if="submissionsPagination.last_page > 1"
          aria-label="Paginação dos resultados"
          class="mt-5 flex items-center justify-between"
        >
          <button
            class="rounded-lg border border-gray-300 px-4 py-2 disabled:opacity-50"
            :disabled="submissionsPagination.current_page <= 1"
            type="button"
            @click="loadSubmissions(submissionsPagination.current_page - 1)"
          >
            Anterior
          </button>
          <span>
            Página {{ submissionsPagination.current_page }} de {{ submissionsPagination.last_page }}
          </span>
          <button
            class="rounded-lg border border-gray-300 px-4 py-2 disabled:opacity-50"
            :disabled="submissionsPagination.current_page >= submissionsPagination.last_page"
            type="button"
            @click="loadSubmissions(submissionsPagination.current_page + 1)"
          >
            Próxima
          </button>
        </nav>
      </section>
      <button
        class="mt-6 rounded-lg border border-[#1D3F69] px-4 py-2 text-[#1D3F69]"
        type="button"
        @click="openInvitationAcceptance"
      >
        Aceitar convite por ID
      </button>
    </template>
    <p v-else-if="!error" class="text-gray-600">Turma não encontrada.</p>
  </main>
</template>
