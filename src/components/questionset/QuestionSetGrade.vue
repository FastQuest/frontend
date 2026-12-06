<script setup lang="ts">
import { ref, computed, watch } from 'vue';
import TheCard from '@/components/ui/TheCard.vue';
import { submissionRepository, type Submission } from '@/repositories/submissionRepository';
import { questionOptionRepository } from '@/repositories/answerRepository';
import type { QuestionOption } from '@/models/Question';

const props = defineProps<{
  questionSetId: number;
  activityId?: number;
}>()

interface GradeSummary {
  hits: number;
  total: number;
}

function isGradeSummary(value: unknown): value is GradeSummary {
  return (
    typeof value === 'object' &&
    value !== null &&
    'hits' in value &&
    typeof value.hits === 'number' &&
    'total' in value &&
    typeof value.total === 'number'
  );
}

function getActivityReview(value: unknown) {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return null;
  }

  const entries = Object.entries(value);
  const answers = entries.flatMap(([questionId, answer]) => {
    if (
      !Number.isInteger(Number(questionId)) ||
      typeof answer !== 'object' ||
      answer === null ||
      !('answerId' in answer) ||
      typeof answer.answerId !== 'number'
    ) {
      return [];
    }

    return [{ optionId: answer.answerId }];
  });

  return { answers, total: entries.length };
}

const lastSubmission = ref<Submission | null>(null);
const submissionOptions = ref<Record<number, QuestionOption>>({});
const cachedGrade = ref<GradeSummary | null>(null);
const isLoading = ref(true);

const grade = computed(() => {
  if (cachedGrade.value) return cachedGrade.value;
  if (!lastSubmission.value || !lastSubmission.value.answers) return null;
  
  const answers = lastSubmission.value.answers;
  if (answers.length === 0) return null;

  let hits = 0;
  answers.forEach(answer => {
    const option = submissionOptions.value[answer.option_id];
    if (option && option.is_correct) {
      hits++;
    }
  });

  return {
    hits,
    total: answers.length
  };
})

async function loadSubmission() {
  isLoading.value = true;
  lastSubmission.value = null;
  submissionOptions.value = {};
  cachedGrade.value = null;

  try {
    if (props.activityId) {
      const savedGrade = localStorage.getItem(`activity-result-${props.activityId}`);
      if (savedGrade) {
        try {
          const parsed: unknown = JSON.parse(savedGrade);
          if (isGradeSummary(parsed)) {
            cachedGrade.value = parsed;
            return;
          }
          localStorage.removeItem(`activity-result-${props.activityId}`);
        } catch {
          localStorage.removeItem(`activity-result-${props.activityId}`);
        }
      }
    }

    if (props.activityId) {
      const savedReview = localStorage.getItem(`activity-review-${props.activityId}`);
      if (savedReview) {
        const review = getActivityReview(JSON.parse(savedReview));
        if (review && review.answers.length > 0) {
          const { data: options } = await questionOptionRepository.getListById(
            review.answers.map((answer) => answer.optionId),
          );
          if (options) {
            const correctOptionIds = new Set(
              options.filter((option) => option.is_correct).map((option) => option.id),
            );
            cachedGrade.value = {
              hits: review.answers.filter((answer) => correctOptionIds.has(answer.optionId)).length,
              total: review.total,
            };
            return;
          }
        }
      }
    }

    const storageKey = props.activityId
      ? `activity-submission-${props.activityId}`
      : `last-submission-${props.questionSetId}`;
    const savedId = localStorage.getItem(storageKey);
    let submissionData = null;

    if (savedId) {
      const { data } = await submissionRepository.getSubmissionById(Number(savedId), 'answers');
      submissionData = data;
    } else if (!props.activityId) {
      const { data } = await submissionRepository.getLastSubmission(props.questionSetId);
      submissionData = data;
    }

    if (submissionData && submissionData.answers) {
      lastSubmission.value = submissionData;
      
      const optionIds = submissionData.answers.map((answer) => answer.option_id);
      
      if (optionIds.length > 0) {
        const { data: options } = await questionOptionRepository.getListById(optionIds);
        if (options) {
          const map: Record<number, QuestionOption> = {};
          options.forEach((option) => {
            map[option.id] = option;
          });
          submissionOptions.value = map;
        }
      }
    }
  } catch (err) {
    console.error('Erro ao buscar última submissão:', err);
  } finally {
    isLoading.value = false;
  }
}

watch(
  () => [props.questionSetId, props.activityId],
  loadSubmission,
  { immediate: true },
)
</script>

<template>
  <TheCard title="Seu Último Resultado" class="text-black w-92" inside-class="justify-between h-full" inside-pd="md">
    <div class="flex flex-col justify-center">
      <h2>Você acertou:</h2>
      <span class="flex justify-center items-center text-3xl h-22 rounded-xl w-full bg-white shadow-lg/20">
        <p v-if="grade && !isLoading">{{ grade.hits }} / {{ grade.total }}</p>
        <img v-else class="h-8" src="/public/imgs/lock.svg" alt="">
      </span>
    </div>
    <p v-if="grade && !isLoading" class="font-light">Veja um resumo do seu desempenho e explore os detalhes de cada questão para entender melhor seus acertos e pontos a melhorar. </p>
    <p v-else class="font-light">Aqui vai aparecer um resumo do seu desempenho e onde você poderá explorar os detalhes de cada questão para entender melhor seus acertos e pontos a melhorar.</p>
  </TheCard>
</template>
