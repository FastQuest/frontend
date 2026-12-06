import { ApiClient } from '@/config/api';
import { endpoints } from '@/api/endpoints.ts';
import type { Pagination } from '@/models/Pagination';

export interface SubmissionAnswer {
  question_id: number;
  option_id: number;
}

export type CreateSubmissionRequest = {
  answers: SubmissionAnswer[];
} & (
  | { activity_id: number; question_set_id?: number }
  | { activity_id?: never; question_set_id: number }
);

export interface SubmissionUser {
  id: number;
  name?: string;
  email?: string;
}

export interface Submission {
  id: number;
  user_id: number;
  question_set_id?: number;
  activity_id?: number;
  correct_count?: number;
  answers_count?: number;
  answers?: SubmissionAnswer[];
  user?: SubmissionUser;
  created_at: string;
  updated_at: string;
}

export interface SubmissionList {
  data: Submission[];
  pagination: Pagination;
}

export interface SubmissionFilters {
  activityId?: number;
  page?: number;
  perPage?: number;
}

type RepositoryResult<T> = {
  data?: T;
  error?: string;
  code?: string;
  status?: number;
};

function failure<T>(result: RepositoryResult<unknown>): RepositoryResult<T> {
  return {
    error: result.error ?? 'Resposta inválida da API',
    code: result.code,
    status: result.status,
  };
}

export const submissionRepository = {
  async createSubmission(
    request: CreateSubmissionRequest
  ): Promise<RepositoryResult<Submission>> {
    const result = await ApiClient.post<Submission>(endpoints.submissions.base, request, true);
    if (result.error || !result.data) return failure<Submission>(result);
    return { data: result.data };
  },

  async getSubmissions(
    questionSetId?: number,
    page: number = 1,
    perPage: number = 10
  ): Promise<RepositoryResult<SubmissionList>> {
    const params = new URLSearchParams({
      page: String(page),
      perPage: String(perPage),
    });
    if (questionSetId !== undefined) {
      params.set('question_set_id', String(questionSetId));
    }

    const result = await ApiClient.get<SubmissionList>(
      `${endpoints.submissions.base}?${params}`,
      undefined,
      true,
    );
    if (result.error || !result.data) return failure<SubmissionList>(result);
    return { data: result.data };
  },

  async getActivitySubmission(
    questionSetId: number,
    activityId: number,
  ): Promise<RepositoryResult<Submission | null>> {
    let page = 1;

    while (true) {
      const result = await this.getSubmissions(questionSetId, page, 100);
      if (result.error || !result.data) {
        return failure<Submission | null>(result);
      }

      const submission = result.data.data.find(
        (item) => item.activity_id === activityId,
      );
      if (submission) return { data: submission };
      if (page >= result.data.pagination.last_page || result.data.data.length === 0) {
        return { data: null };
      }

      page += 1;
    }
  },

  async getClassroomSubmissions(
    classroomId: number,
    filters: SubmissionFilters = {},
  ): Promise<RepositoryResult<SubmissionList>> {
    const params = new URLSearchParams({
      page: String(filters.page ?? 1),
      perPage: String(filters.perPage ?? 10),
      include: 'user,name',
    });
    if (filters.activityId !== undefined) {
      params.set('activity_id', String(filters.activityId));
    }

    const result = await ApiClient.get<SubmissionList>(
      `${endpoints.classrooms.submissions(classroomId)}?${params}`,
      undefined,
      true,
    );
    if (result.error || !result.data) return failure<SubmissionList>(result);
    return { data: result.data };
  },

  async getLastSubmission(
    questionSetId: number
  ): Promise<RepositoryResult<Submission>> {
    try {
      const result = await this.getSubmissions(questionSetId, 1, 1);
      if (result.error) {
        return { error: result.error };
      }

      if (result.data && result.data.data && result.data.data.length > 0) {
        return { data: result.data.data[0] };
      }

      return { error: 'Nenhuma submissão encontrada' };
    } catch (err: unknown) {
      return { error: err instanceof Error ? err.message : String(err) };
    }
  },

  async getSubmissionById(
    id: number,
    include: string = 'answers,user'
  ): Promise<RepositoryResult<Submission>> {
    const params = new URLSearchParams();
    if (include) params.append('include', include);

    const result = await ApiClient.get<Submission>(
      `${endpoints.submissions.byId(id)}?${params}`,
      undefined,
      true,
    );
    if (result.error || !result.data) return failure<Submission>(result);
    return { data: result.data };
  },
};

