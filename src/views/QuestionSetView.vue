<script setup lang="ts">
import QuestionSetGrade from '@/components/questionset/QuestionSetGrade.vue';
import QuestionsNav from '@/components/questions/QuestionsNav.vue';
import TheCard from '@/components/ui/TheCard.vue';
import type { List } from '@/models/List';
import type { Question } from '@/models/Question';
import type { Pagination } from '@/models/Pagination';
import { questionRepository } from '@/repositories/questionRepository';
import { questionSetRepository } from '@/repositories/questionSetRepository';
import { computed, onMounted, ref, watch } from 'vue';
import { useRouter, useRoute } from 'vue-router';

const QUESTIONS_PER_PAGE = 10;
const route = useRoute();
const router = useRouter();
const list = ref<List | null>(null);

const fetchList = async (id: number) => {
  const { data } = await questionSetRepository.getListById(id, ["user"])
  list.value = data!
}

const questions = ref<Question[] | null>(null)
const pagination = ref<Pagination>({
  current_page: 1,
  last_page: 1,
  per_page: QUESTIONS_PER_PAGE,
  total: 0,
});
const visibleQuestions = computed(() => {
  const start = (pagination.value.current_page - 1) * pagination.value.per_page;
  return questions.value?.slice(start, start + pagination.value.per_page) ?? [];
});

const parsePage = (value: unknown) => {
  const page = Number(Array.isArray(value) ? value[0] : value);
  return Number.isInteger(page) && page > 0 ? page : 1;
};

const fetchQuestions = async (id: number) => {
  const { data } = await questionRepository.getQuestionsBySet(id)
  questions.value = data!;
  const total = questions.value?.length ?? 0;
  const lastPage = Math.max(1, Math.ceil(total / QUESTIONS_PER_PAGE));
  pagination.value = {
    current_page: Math.min(parsePage(route.query.page), lastPage),
    last_page: lastPage,
    per_page: QUESTIONS_PER_PAGE,
    total,
  };
}

onMounted(() => {
  fetchList(Number(route.params.id))
  fetchQuestions(Number(route.params.id))
})

watch(() => route.query.page, (page) => {
  const currentPage = Math.min(parsePage(page), pagination.value.last_page);
  pagination.value = { ...pagination.value, current_page: currentPage };
});
</script>

<template>
  <main class="page-gutter flex flex-col w-full py-16 gap-8 relative overflow-hidden">
    <img class="absolute -mx-[var(--page-gutter)] h-full -z-10" src="/public/imgs/questions/bg-1.svg" alt="">
    <img class="absolute right-0 -mx-[var(--page-gutter)] h-full -z-10" src="/public/imgs/questions/bg-2.svg" alt="">
    <section class="flex w-full gap-16">
      <TheCard :title="list?.name" class="flex-1" inside-class="gap-8" inside-pd="md">
        <div class="flex text-black justify-between items-center">
          <ul class="text-lg font-light">
            <li><b>Criador: </b>{{ list?.user.name }}</li>
            <li><b>Data: </b>{{ list?.createdAt.slice(0,4) }}</li>
            <li><b>Número de questões: </b>{{ questions?.length }} questões</li>
          </ul>
          <img class="h-36" src="/public/imgs/list/list_file_1.png" alt="">
        </div>
        <p class="text-black font-light text-lg">{{ list?.description }}</p>
      </TheCard>
      <QuestionSetGrade :question-set-id="Number(route.params.id)" />
    </section>
    <section class="w-full rounded-2xl shadow-2xl/30 bg-[#FAFAFA] p-10">
      <ul class="text-lg flex flex-col gap-8">
            <li v-for="(question, i) in visibleQuestions" class="flex flex-col justify-around bg-white text-black gap-4 p-6 rounded-xl shadow-lg/10 h-min" :key="question.id">
                <h2 class="text-xl leading-snug">Questão {{ (pagination.current_page - 1) * pagination.per_page + i + 1 }}</h2>
                <span class="w-full h-[1px] block bg-[#D9D9D9] rounded"></span>
                <p class="font-light text-lg leading-6">{{ question.statement }}</p>
            </li>
      </ul>
    </section>
    <QuestionsNav
      v-if="pagination.last_page > 1"
      :pagination="pagination"
    />
    <button
        @click="() => router.push(`/lists/${list!.id}/answer`)"
        class="fixed right-8 bottom-8 text-white px-10 py-3 text-2xl rounded-lg hover:cursor-pointer bg-black shadow-lg/30"
    >
          Responder
    </button>
  </main>
</template>
