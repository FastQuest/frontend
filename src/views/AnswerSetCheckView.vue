<script setup lang="ts">
import AppPagNav from '@/components/layout/AppPagNav.vue';
import TheCard from '@/components/ui/TheCard.vue';
import type { Pagination } from '@/models/Pagination';
import type { QuestionOption, Question } from '@/models/Question';
import { questionOptionRepository } from '@/repositories/answerRepository';
import { questionRepository } from '@/repositories/questionRepository';
import { submissionRepository } from '@/repositories/submissionRepository';
import { onMounted, ref } from 'vue';
import { RouterLink, useRoute } from 'vue-router';
import { classroomActivityRepository } from '@/repositories/classroomActivityRepository';
import type { ClassroomActivityQuestion } from '@/models/Classroom';

const route = useRoute();
const questions = ref<Question[]>([]);
const answersMap = ref<Record<number, QuestionOption>>({});
const userAnswersIds = ref<Record<number, {letter: string, answerId: number} | null>>({});
const error = ref('');

const getRouteId = (value: unknown): number | undefined => {
  if (typeof value !== 'string' || value.trim() === '') return undefined;
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : undefined;
};

const mapActivityQuestion = (question: ClassroomActivityQuestion): Question => ({
  id: question.id,
  statement: question.statement,
  createdAt: '',
  updatedAt: null,
  source: null,
  subject: null,
  user: null,
  question_options: question.options.map((option) => ({
    ...option,
    is_correct: false,
    question_id: question.id,
  })),
});

const pagination = ref<Pagination>({
  current_page: 1,
  last_page: 1,
  per_page: 5,
  total: 0
})

const getUserAnswersIds = (listId: number, activityId?: number) => {
  const draftKey = activityId ? `activity-${activityId}` : `list-${listId}`
  const reviewKey = activityId ? `activity-review-${activityId}` : `list-review-${listId}`

  try {
    const stored = localStorage.getItem(draftKey) ?? localStorage.getItem(reviewKey);
    if (stored) {
      const parsed: unknown = JSON.parse(stored)
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        throw new Error('Formato de respostas salvo inválido')
      }

      userAnswersIds.value = parsed as Record<number, {letter: string, answerId: number} | null>
      localStorage.setItem(reviewKey, stored)
      pagination.value.total = Object.keys(userAnswersIds.value).length
      pagination.value.last_page = Math.ceil(pagination.value.total / pagination.value.per_page)
    } else {
      userAnswersIds.value = {}
      pagination.value.total = 0
      pagination.value.last_page = 1
    }
  } catch (e) {
    console.error("Erro ao ler respostas do localStorage", e);
    userAnswersIds.value = {}
    localStorage.removeItem(draftKey)
    localStorage.removeItem(reviewKey)
  } finally {
    localStorage.removeItem(draftKey)
  }
}

const fetchQuestions = async (listId: number) => {
  const activityId = getRouteId(route.query.activity_id);
  if (route.query.activity_id !== undefined) {
    if (!activityId) {
      error.value = 'Identificador de atividade inválido.';
      return;
    }
    const classroomId = getRouteId(route.query.classroom_id);
    if (!classroomId) {
      error.value = 'Identificador de turma inválido.';
      return;
    }

    const result = await classroomActivityRepository.getActivities(classroomId);
    if (result.error) {
      error.value = result.error;
      return;
    }
    const activity = result.data?.find((item) => item.id === activityId);
    if (!activity || activity.question_set_id !== listId) {
      error.value = 'Atividade não encontrada para esta lista.';
      return;
    }
    questions.value = [...activity.questions]
      .sort((a, b) => a.position - b.position)
      .map(mapActivityQuestion);
    return;
  }

  try {
    const result = await questionRepository.getQuestionsBySet(listId);
    if (result.error) {
      error.value = result.error;
    } else if (result.data) {
      questions.value = result.data;
    } else {
      error.value = 'Não foi possível carregar as questões.';
    }
  } catch (err) {
    console.error("Erro ao buscar questões:", err);
    error.value = 'Não foi possível carregar as questões.';
  }
}

const fetchAnswersDetails = async () => {
  // Pega apenas os IDs válidos (números) das respostas do usuário
  const answersToFetch = Object.values(userAnswersIds.value)
    .filter((answer): answer is {letter: string, answerId: number} => typeof answer?.answerId === 'number');

  if (answersToFetch.length === 0) return;

  const answersIdsToFetch = answersToFetch.map(a => a.answerId)

  try {
    // Busca detalhes das respostas (Texto, se está corresta, etc)
    const result = await questionOptionRepository.getListById(answersIdsToFetch);

    if (result.error) {
      error.value = result.error;
      return;
    }
    if (result.data) {
      // Transforma array em objeto para acesso rápido: { [questionId]: QuestionOption }
      const map: Record<number, QuestionOption> = {};
      result.data.forEach(option => {
        // Map by question_id to get quick access
        map[option.question_id] = option;
      });
      answersMap.value = map;
    }
  } catch (err) {
    console.error("Erro ao buscar detalhes das respostas:", err);
    error.value = 'Não foi possível carregar os detalhes das respostas.';
  }
}

const submitAnswers = async (listId: number) => {
  const activityId = getRouteId(route.query.activity_id);
  if (
    activityId &&
    (localStorage.getItem(`activity-submission-${activityId}`) ||
      localStorage.getItem(`activity-result-${activityId}`))
  ) {
    return;
  }

  try {
    const answers = Object.entries(userAnswersIds.value)
      .filter(([, answer]) => answer !== null)
      .map(([questionId, answer]) => ({
        question_id: Number(questionId),
        option_id: answer!.answerId,
      }));

    // Pegamos o "data" que retorna da API
    const result = await submissionRepository.createSubmission(
      activityId
        ? { activity_id: activityId, answers }
        : { question_set_id: listId, answers },
    );

    if (result.error) {
      error.value =
        result.status === 409
          ? 'Você já enviou uma submissão para esta atividade.'
          : result.error;
    } else if (result.data) {
      const key = activityId
        ? `activity-submission-${activityId}`
        : `last-submission-${listId}`;
      localStorage.setItem(key, String(result.data.id));
      if (activityId) {
        const correctAnswers = answers.filter(
          (answer) => answersMap.value[answer.question_id]?.is_correct,
        ).length;
        localStorage.setItem(
          `activity-result-${activityId}`,
          JSON.stringify({ hits: correctAnswers, total: questions.value.length }),
        );
      }
    }
  } catch (err) {
    console.error('Erro ao processar submissão:', err);
    error.value = err instanceof Error ? err.message : String(err);
  }
}

onMounted(async () => {
  const listId = Number(route.params.id);
  const activityId = getRouteId(route.query.activity_id);

  if (route.query.activity_id !== undefined && !activityId) {
    error.value = 'Identificador de atividade inválido.';
    return;
  }
  getUserAnswersIds(listId, activityId);
  await fetchQuestions(listId);
  if (error.value) return;
  await fetchAnswersDetails();
  if (error.value) return;
  
  // Enviar submissão após buscar todos os detalhes
  await submitAnswers(listId);
});
</script>

<template>
  <main class="page-gutter flex py-16 min-h-screen gap-8">
    <div class="flex flex-col gap-8 flex-1">
      <div class="flex justify-between">
        <h1 class="text-3xl text-black">Seu Gabarito</h1>
        <RouterLink
          v-if="getRouteId(route.query.classroom_id)"
          class="self-start rounded-lg border border-[#1D3F69] px-4 py-2 text-[#1D3F69]"
          :to="`/classrooms/${getRouteId(route.query.classroom_id)}`"
        >
          Voltar à turma
        </RouterLink>
      </div>
      <p v-if="error" class="text-red-700" role="alert">{{ error }}</p>
      <ul class="text-lg flex flex-col gap-8">
        <li
          class="text-black h-min"
          v-for="(question, i) in questions.slice((pagination.current_page - 1) * pagination.per_page, pagination.current_page * pagination.per_page)"
          :key="question.id"
        >
          <TheCard inside-class="justify-center gap-4 p-6">
            <h2 class="text-xl leading-snug">Questão {{ i + 1 + pagination.per_page * (pagination.current_page - 1) }}</h2>
            <span class="w-full h-[1px] block bg-[#D9D9D9] rounded"></span>

            <p class="font-light text-lg leading-6">{{ question.statement }}</p>

            <div
              v-if="answersMap[question.id]"
              class="flex items-center gap-5 rounded-2xl"
            >
              <span
                :class="[
                  'flex justify-center items-center text-2xl text-white aspect-square h-10 leading-0 pt-1 rounded-lg',
                  answersMap[question.id]?.is_correct ? 'bg-[#1D3F69]' : 'bg-[#AA4243]'
                ]"

              >
                {{ userAnswersIds[question.id]?.letter }}
              </span>
              <p class="font-light text-lg">{{ answersMap[question.id]?.text }}</p>
            </div>

            <div v-else class="text-gray-500 italic mt-2">
              Questão não respondida.
            </div>

          </TheCard>
        </li>
      </ul>
      <AppPagNav v-if="pagination.last_page > 1" v-model="pagination"/>
    </div>
    <div class="flex flex-col gap-8">
      <TheCard title="Sua Nota" inside-class="text-black">
        <div class="flex flex-col justify-center">
          <h2 class="text-lg">Você acertou:</h2>
          <span class="flex justify-center items-center text-3xl h-22 rounded-xl w-full bg-white shadow-lg/10">
            {{ Object.values(answersMap).filter(a => a.is_correct).length }} / {{ Object.keys(userAnswersIds).length }}
          </span>
        </div>
      </TheCard>

      <ul class="grid grid-cols-5 h-min gap-2 text-black">
        <li
          v-for="(value, i) in questions"
          :key="value.id"
          :class="[
            'aspect-square border-2 text-center text-xl rounded-xl p-2 select-none',
            answersMap[value.id] ? answersMap[value.id].is_correct ? 'bg-[#1D3F69] border-[#1D3F69] text-white' : 'bg-[#AA4243] text-white' : '']"
        >
          <p class="leading-4 pt-1">{{ i + 1 }}</p>
        </li>
      </ul>
    </div>
  </main>
</template>
