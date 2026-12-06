<script setup lang="ts">
import { ref, computed, watch } from 'vue';
import TheCard from '@/components/ui/TheCard.vue';
import { submissionRepository, type Submission } from '@/repositories/submissionRepository';
import { questionOptionRepository } from '@/repositories/answerRepository';
import type { QuestionOption } from '@/models/Question';

const props = defineProps<{
  questionSetId: number;
  activityId?: number;
  totalQuestions?: number;
}>()

const lastSubmission = ref<Submission | null>(null);
const submissionOptions = ref<Record<number, QuestionOption>>({});
const isLoading = ref(true);
const loadError = ref('');

const grade = computed(() => {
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
    total: props.totalQuestions ?? answers.length
  };
})

async function loadSubmission() {
  isLoading.value = true;
  lastSubmission.value = null;
  submissionOptions.value = {};
  loadError.value = '';

  try {
    let submissionData: Submission | null = null;

    if (props.activityId) {
      const submissionResult = await submissionRepository.getActivitySubmission(
        props.questionSetId,
        props.activityId,
      );
      if (submissionResult.error) {
        loadError.value = submissionResult.error;
        return;
      }
      if (!submissionResult.data) {
        localStorage.removeItem(`activity-submission-${props.activityId}`);
        localStorage.removeItem(`activity-result-${props.activityId}`);
        localStorage.removeItem(`activity-review-${props.activityId}`);
        return;
      }

      const detailsResult = await submissionRepository.getSubmissionById(
        submissionResult.data.id,
        'answers',
      );
      if (detailsResult.error || !detailsResult.data) {
        loadError.value = detailsResult.error ?? 'Não foi possível carregar a submissão.';
        return;
      }
      submissionData = detailsResult.data;
      localStorage.setItem(
        `activity-submission-${props.activityId}`,
        String(submissionData.id),
      );
    } else {
      const savedId = localStorage.getItem(`last-submission-${props.questionSetId}`);

      if (savedId) {
        const detailsResult = await submissionRepository.getSubmissionById(
          Number(savedId),
          'answers',
        );
        submissionData = detailsResult.data ?? null;
      } else {
        const result = await submissionRepository.getLastSubmission(props.questionSetId);
        submissionData = result.data ?? null;
      }
    }

    if (submissionData && submissionData.answers) {
      lastSubmission.value = submissionData;
      
      const optionIds = submissionData.answers.map((answer) => answer.option_id);
      
      if (optionIds.length > 0) {
        const optionsResult = await questionOptionRepository.getListById(optionIds);
        if (optionsResult.error || !optionsResult.data) {
          loadError.value = optionsResult.error ?? 'Não foi possível carregar as opções respondidas.';
          return;
        }
        const map: Record<number, QuestionOption> = {};
        optionsResult.data.forEach((option) => {
          map[option.id] = option;
        });
        submissionOptions.value = map;
      }
    }
  } catch (err) {
    loadError.value = err instanceof Error ? err.message : String(err);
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
    <p v-if="loadError" class="text-sm text-red-700" role="alert">{{ loadError }}</p>
    <p v-if="grade && !isLoading" class="font-light">Veja um resumo do seu desempenho e explore os detalhes de cada questão para entender melhor seus acertos e pontos a melhorar. </p>
    <p v-else class="font-light">Aqui vai aparecer um resumo do seu desempenho e onde você poderá explorar os detalhes de cada questão para entender melhor seus acertos e pontos a melhorar.</p>
  </TheCard>
</template>
