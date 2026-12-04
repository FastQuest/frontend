<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import { RouterLink, useRoute, useRouter } from "vue-router";
import { useAuthStore } from "@/stores/authStore";
import type {
  Classroom,
  ClassroomCollaborator,
  ClassroomParticipant,
} from "@/models/Classroom";
import { classroomRepository } from "@/repositories/classroomRepository";

const route = useRoute();
const router = useRouter();
const authStore = useAuthStore();
const classroom = ref<Classroom | null>(null);
const participants = ref<ClassroomParticipant[]>([]);
const collaborators = ref<ClassroomCollaborator[]>([]);
const participantId = ref("");
const collaboratorId = ref("");
const invitationUserId = ref("");
const isLoading = ref(true);
const isSaving = ref(false);
const error = ref("");
const success = ref("");
const invitationId = ref<number | null>(null);
const hasManagementAccess = ref(false);
const isOwner = computed(() => classroom.value?.creator_id === authStore.user?.id);
const canManage = computed(() => isOwner.value || hasManagementAccess.value);
const canManageCollaborators = computed(() => isOwner.value);

async function loadClassroom() {
  isLoading.value = true;
  error.value = "";
  const classroomId = Number(route.params.id);
  if (!Number.isInteger(classroomId) || classroomId <= 0) {
    error.value = "Identificador de turma inválido.";
    isLoading.value = false;
    return;
  }

  const [classroomsResult, participantsResult, collaboratorsResult] = await Promise.all([
    classroomRepository.getClassrooms(),
    classroomRepository.getParticipants(classroomId),
    classroomRepository.getCollaborators(classroomId),
  ]);
  classroom.value =
    classroomsResult.data?.find((item) => item.id === classroomId) ?? null;
  if (classroomsResult.error) error.value = classroomsResult.error;
  else if (!classroom.value) error.value = "Turma não encontrada.";

  if (participantsResult.error && !error.value) {
    error.value = participantsResult.error;
  }
  participants.value = participantsResult.data ?? [];
  collaborators.value = collaboratorsResult.data ?? [];
  hasManagementAccess.value = Boolean(collaboratorsResult.data);
  isLoading.value = false;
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
