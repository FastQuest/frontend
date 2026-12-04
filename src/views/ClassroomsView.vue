<script setup lang="ts">
import { onMounted, ref } from "vue";
import { RouterLink } from "vue-router";
import { classroomRepository } from "@/repositories/classroomRepository";
import type { Classroom } from "@/models/Classroom";

const classrooms = ref<Classroom[]>([]);
const name = ref("");
const isLoading = ref(true);
const isCreating = ref(false);
const error = ref("");
const success = ref("");

async function loadClassrooms() {
  isLoading.value = true;
  error.value = "";
  const result = await classroomRepository.getClassrooms();
  if (result.error) {
    error.value = result.error;
  } else {
    classrooms.value = result.data ?? [];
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
    classrooms.value.unshift(result.data);
    name.value = "";
    success.value = "Turma criada.";
  }
  isCreating.value = false;
}

onMounted(loadClassrooms);
</script>

<template>
  <main class="page-gutter min-h-screen py-12 text-black">
    <h1 class="mb-8 text-3xl font-semibold">Turmas</h1>

    <form class="mb-10 flex max-w-xl flex-wrap gap-3" @submit.prevent="createClassroom">
      <label class="sr-only" for="classroom-name">Nome da turma</label>
      <input
        id="classroom-name"
        v-model="name"
        class="min-w-60 flex-1 rounded-lg border border-gray-300 bg-white px-4 py-3"
        maxlength="120"
        placeholder="Nome da turma"
        required
      />
      <button
        class="rounded-lg bg-[#1D3F69] px-5 py-3 font-medium text-white disabled:opacity-60"
        :disabled="isCreating || !name.trim()"
        type="submit"
      >
        {{ isCreating ? "Criando..." : "Criar turma" }}
      </button>
    </form>

    <p v-if="error" class="mb-4 text-red-700" role="alert">{{ error }}</p>
    <p v-if="success" class="mb-4 text-green-700" role="status">{{ success }}</p>
    <p v-if="isLoading" role="status">Carregando turmas...</p>
    <p v-else-if="classrooms.length === 0" class="text-gray-600">
      Você ainda não participa de nenhuma turma.
    </p>

    <ul v-else class="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      <li v-for="classroom in classrooms" :key="classroom.id">
        <RouterLink
          :to="`/classrooms/${classroom.id}`"
          class="block rounded-xl border border-gray-200 bg-white p-5 shadow-sm transition hover:border-[#1D3F69]"
        >
          <div class="flex items-start justify-between gap-4">
            <h2 class="text-xl font-medium">{{ classroom.name }}</h2>
            <span
              class="rounded-full px-3 py-1 text-sm"
              :class="classroom.status === 'active' ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-700'"
            >
              {{ classroom.status === "active" ? "Ativa" : "Arquivada" }}
            </span>
          </div>
          <p class="mt-4 text-sm text-gray-600">Turma #{{ classroom.id }}</p>
        </RouterLink>
      </li>
    </ul>
  </main>
</template>
