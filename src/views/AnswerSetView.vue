<script setup lang="ts">
import { ref, onMounted, watch, computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import type { List } from '@/models/List';
import TheCard from '@/components/ui/TheCard.vue';
import BaseButton from '@/components/ui/BaseButton.vue';
import TheAnswers from '@/components/layout/TheAnswers.vue';
import TheTimer from '@/components/ui/TheTimer.vue';
import { questionRepository } from '@/repositories/questionRepository';
import { questionSetRepository } from '@/repositories/questionSetRepository';
import { submissionRepository } from '@/repositories/submissionRepository';
import type { Pagination } from '@/models/Pagination';
import AppPagNav from '@/components/layout/AppPagNav.vue';
import { usePopUp } from '@/composables/popup';
import type { Question } from '@/models/Question';
import { classroomActivityRepository } from '@/repositories/classroomActivityRepository';
import type { ClassroomActivity } from '@/models/Classroom';

const route = useRoute()
const router = useRouter()
const question = ref<Question | null>(null)
const isLoading = ref(true)
const error = ref<string | null>(null)
const showCorrect = ref(false);
const main = ref<HTMLElement | null>(null);

const list = ref<List | null>(null)
const activity = ref<ClassroomActivity | null>(null)
const activityId = computed(() => parseRouteId(route.query.activity_id));
const classroomId = computed(() => parseRouteId(route.query.classroom_id));
const isActivityMode = computed(() => route.query.activity_id !== undefined);
const pageTitle = computed(() => activity.value?.title ?? list.value?.name ?? 'Carregando...');
const answerStorageKey = computed(() =>
  activityId.value ? `activity-${activityId.value}` : `list-${route.params.id}`,
);
const reviewStorageKey = computed(() =>
  activityId.value ? `activity-review-${activityId.value}` : `list-review-${route.params.id}`,
);
const submissionStorageKey = computed(() =>
  activityId.value
    ? `activity-submission-${activityId.value}`
    : `last-submission-${route.params.id}`,
);

function parseRouteId(value: unknown): number | undefined {
  if (typeof value !== 'string' || value.trim() === '') return undefined;
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : undefined;
}

const fetchList = async (id: number) => {
  error.value = null
  if (isActivityMode.value) return

  const { data } = await questionSetRepository.getListById(id)

  if (!data) {
    router.push("/error?code=QSID404")
    return
  };

  list.value = data
}

const questionIDs = ref<number[]>([])

async function fetchQuestionIDs(questionSetId: number) {
  error.value = null

  if (isActivityMode.value) {
    if (!classroomId.value || !activityId.value) {
      error.value = 'Identificadores da turma e atividade inválidos.';
      return;
    }

    const result = await classroomActivityRepository.getActivities(classroomId.value);
    if (result.error) {
      error.value = result.error;
      return;
    }

    activity.value = result.data?.find((item) => item.id === activityId.value) ?? null;
    if (!activity.value) {
      error.value = 'Atividade não encontrada nesta turma.';
      return;
    }
    if (activity.value.status !== 'active') {
      error.value = 'Esta atividade está encerrada e não aceita novas respostas.';
      return;
    }
    if (activity.value.question_set_id !== questionSetId) {
      error.value = 'A atividade não corresponde à lista informada.';
      return;
    }

    questionIDs.value = [...activity.value.questions]
      .sort((a, b) => a.position - b.position)
      .map((question) => question.id);
    return;
  }

  const { data } = await questionRepository.getQuestionsByQuestionSetId(questionSetId)
  if (!data) {
    error.value = 'Não foi possível carregar as questões da lista.';
    return;
  }
  questionIDs.value = data
}

const pagination = ref<Pagination>({
  current_page: 0,
  last_page: 0,
  per_page: 0,
  total: 0
});

const initPagination = () => {
  pagination.value = {
    total: questionIDs.value.length,
    current_page: 1,
    last_page: questionIDs.value.length,
    per_page: 1
  }
}

const fetchQuestion = async (id: number) => {
  error.value = null

  if (isActivityMode.value) {
    const snapshotQuestion = activity.value?.questions.find((item) => item.id === id);
    if (!snapshotQuestion) {
      error.value = 'Questão não encontrada na atividade.';
      return;
    }
    question.value = {
      id: snapshotQuestion.id,
      statement: snapshotQuestion.statement,
      createdAt: '',
      updatedAt: null,
      source: null,
      subject: null,
      user: null,
      question_options: snapshotQuestion.options.map((option) => ({
        ...option,
        is_correct: false,
        question_id: snapshotQuestion.id,
      })),
    };
    return;
  }

  const { data }= await questionRepository.getQuestion(id, ["question-options"])
  if (!data) {
    error.value = 'Não foi possível carregar a questão.';
    return;
  }
  question.value = data

}

const userAnswers = ref<Record<number, {letter: string, answerId: number} | null>>({});

const initializeAnswers = () => {
  const listId = Number(route.params.id)
  if (!listId) return

  const storageKey = answerStorageKey.value
  const submissionKey = submissionStorageKey.value
  const reviewKey = reviewStorageKey.value
  const newAnswers: Record<number, {letter: string, answerId: number} | null> = {};
  const stored = localStorage.getItem(storageKey)
  let savedAnswers: Record<number, {letter: string, answerId: number} | null> = {}

  localStorage.removeItem(reviewKey)

  if (stored && !localStorage.getItem(submissionKey)) {
    try {
      const parsed: unknown = JSON.parse(stored)
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        savedAnswers = parsed as Record<number, {letter: string, answerId: number} | null>
      } else {
        throw new Error('Formato de respostas salvo inválido')
      }
    } catch (err) {
      console.error('Erro ao ler respostas salvas da lista', err)
      localStorage.removeItem(storageKey)
      localStorage.removeItem(submissionKey)
    }
  } else {
    // Uma submissão concluída indica que as respostas salvas são do uso anterior.
    localStorage.removeItem(storageKey)
    if (!isActivityMode.value) {
      localStorage.removeItem(submissionKey)
    }
  }

  questionIDs.value.forEach((id) => {
    const savedAnswer = savedAnswers[id]
    newAnswers[id] = savedAnswer
      && typeof savedAnswer.letter === 'string'
      && typeof savedAnswer.answerId === 'number'
      ? savedAnswer
      : null
  });

  userAnswers.value = newAnswers;
  localStorage.setItem(storageKey, JSON.stringify(newAnswers))
};

const currentQuestionId = computed(() => {
  return questionIDs.value[pagination.value.current_page - 1];
});

const { open } = usePopUp();

const finishList = () => {
  open(() => {
    router.push({
      name: 'checkanswer',
      params: { id: route.params.id },
      query: isActivityMode.value
        ? {
            classroom_id: String(classroomId.value),
            activity_id: String(activityId.value),
          }
        : {},
    })
  })
}

const initComponent = async () => {
  isLoading.value = true
  const listId = Number(route.params.id);
  if (!Number.isInteger(listId) || listId <= 0) {
    router.push(`/error?code=ID400`)
    return
  }

  if (isActivityMode.value && (!activityId.value || !classroomId.value)) {
    error.value = 'Identificadores da turma e atividade inválidos.';
    isLoading.value = false;
    return;
  }

  if (isActivityMode.value) {
    const currentActivityId = activityId.value;
    if (!currentActivityId) {
      error.value = 'Identificador de atividade inválido.';
      isLoading.value = false;
      return;
    }

    const submissionResult = await submissionRepository.getActivitySubmission(
      listId,
      currentActivityId,
    );
    if (submissionResult.error) {
      error.value = submissionResult.error;
      isLoading.value = false;
      return;
    }
    if (submissionResult.data) {
      localStorage.setItem(
        submissionStorageKey.value,
        String(submissionResult.data.id),
      );
      await router.replace({
        name: 'checkanswer',
        params: { id: route.params.id },
        query: {
          classroom_id: String(classroomId.value),
          activity_id: String(currentActivityId),
        },
      });
      return;
    }

    localStorage.removeItem(submissionStorageKey.value);
    localStorage.removeItem(`activity-result-${currentActivityId}`);
    localStorage.removeItem(`activity-review-${currentActivityId}`);
  }

  await fetchList(listId);
  if (error.value) {
    isLoading.value = false;
    return;
  }
  await fetchQuestionIDs(listId);
  if (error.value) {
    isLoading.value = false;
    return;
  }
  initPagination()

  initializeAnswers();

  if (questionIDs.value.length > 0) {
    await fetchQuestion(questionIDs.value[0]);
  }

  isLoading.value = false
}

onMounted(initComponent);

watch(() => pagination.value.current_page, async () => {
  if (questionIDs.value.length === 0) return;
  await fetchQuestion(questionIDs.value[pagination.value.current_page - 1]);
  main.value?.scrollIntoView({
    behavior: 'smooth', // Faz a animação suave
    block: 'start'      // Alinha o topo do elemento com o topo da janela
  });
})

watch(userAnswers, async () => {
  if (questionIDs.value.length > 0) {
    localStorage.setItem(answerStorageKey.value, JSON.stringify(userAnswers.value));
  }
}, { deep: true })

watch(
  () => [route.params.id, route.query.classroom_id, route.query.activity_id],
  initComponent,
);
</script>

<template>
  <main v-if="!isLoading && !error" ref="main" class="page-gutter flex flex-col w-full py-16 gap-8">
    <header class="w-full flex items-center justify-between">
      <div class="flex gap-3 h-full w-fit items-center">
        <h1 class="text-black text-2xl leading-none align-middle p-0 m-0 inline mt-1.5">{{ pageTitle }}</h1>
      </div>
    </header>
    <div class="flex gap-8">
      <TheCard class="flex-1" :title="'Questão #' + (pagination.current_page)">
        <p class=" text-xl font-light text-black">{{ question?.statement }}</p>
      </TheCard>
      <div class="flex flex-col gap-8 min-w-92">
        <ul :class="[
          'grid gap-2 text-black',
          questionIDs.length < 20 ? 'grid-cols-5' : 'grid-cols-10'
        ]">
          <li
            v-for="(value, i) in questionIDs"
            :key="i"
            :class="[
              'flex justify-center items-center aspect-square border-2 text-center text-xl rounded-lg p-2 select-none hover:cursor-pointer',
              userAnswers[value] ? 'bg-[#1D3F69] border-[#1D3F69] text-white' : '',
              pagination.current_page - 1 === i ? 'bg-black text-white' : ''
            ]"
            @click="pagination.current_page = i + 1"
          >
            <p class="leading-4 pt-1">{{ i + 1 }}</p>
          </li>
        </ul>
        <!--
        <TheCard title="Informações">
          <ul class="text-base p-5 flex flex-col items-center gap-2 text-black">
            <li class="w-full">Criador: {{ question?.user?.name ?? 'indefinido'}}</li>
            <li class="w-full">Fonte: {{ question?.source?.Type ?? 'indefinido' }}</li>
            <li class="w-full">Data: {{ question?.created_at.slice(0,4) ?? 'indefinido' }}</li>
            <li class="w-full">Disciplina: {{ question?.subject?.Name ?? 'indefinido' }}</li>
          </ul>
        </TheCard>
        -->
        <TheTimer />
        <BaseButton @click="finishList" class="py-3 w-full text-lg"> Terminar Lista </BaseButton>
      </div>
    </div>

    <TheAnswers :answers="question?.question_options ?? []" :show-correct="showCorrect" v-model:selected-answer="userAnswers[currentQuestionId]" />

    <AppPagNav v-model="pagination" />
  </main>
  <p v-else-if="error" class="page-gutter py-16 text-red-700" role="alert">{{ error }}</p>
</template>
