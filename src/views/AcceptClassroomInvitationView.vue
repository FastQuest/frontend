<script setup lang="ts">
import { ref } from "vue";
import { RouterLink, useRouter } from "vue-router";
import BaseButton from "@/components/ui/BaseButton.vue";
import { classroomRepository } from "@/repositories/classroomRepository";

const router = useRouter();
const invitationId = ref("");
const isSubmitting = ref(false);
const error = ref("");

async function acceptInvitation() {
  const id = Number(invitationId.value);
  if (!Number.isInteger(id) || id <= 0 || isSubmitting.value) {
    error.value = "Informe um ID de convite válido.";
    return;
  }

  isSubmitting.value = true;
  error.value = "";
  const result = await classroomRepository.acceptInvitation(id);
  if (result.error) {
    error.value = result.error;
  } else if (result.data) {
    await router.push(`/classrooms/${result.data.classroom_id}`);
  } else {
    error.value = "O backend não retornou os dados da participação.";
  }
  isSubmitting.value = false;
}
</script>

<template>
  <main class="page-gutter min-h-screen py-12 text-black">
    <RouterLink class="mb-6 inline-block text-[#1D3F69] underline" to="/classrooms">
      Voltar às turmas
    </RouterLink>
    <section class="max-w-xl rounded-xl bg-white p-6 shadow-sm">
      <h1 class="mb-4 text-2xl font-semibold">Aceitar convite</h1>
      <p class="mb-5 text-gray-600">
        Insira o ID de convite recebido. Convites expirados ou revogados não podem ser aceitos.
      </p>
      <form class="flex flex-wrap gap-3" @submit.prevent="acceptInvitation">
        <label class="sr-only" for="classroom-invitation-id">ID do convite</label>
        <input
          id="classroom-invitation-id"
          v-model="invitationId"
          class="min-w-48 flex-1 rounded-lg border border-gray-300 px-4 py-3"
          min="1"
          placeholder="ID do convite"
          required
          type="number"
        />
        <BaseButton
          class="rounded-lg px-5 py-3 hover:bg-[#173456] disabled:opacity-60"
          variant="secondary"
          :disabled="isSubmitting"
          type="submit"
        >
          {{ isSubmitting ? "Aceitando..." : "Aceitar" }}
        </BaseButton>
      </form>
      <p v-if="error" class="mt-4 text-red-700" role="alert">{{ error }}</p>
    </section>
  </main>
</template>
