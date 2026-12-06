import { endpoints } from "@/api/endpoints";
import { ApiClient } from "@/config/api";
import type {
  ClassroomActivity,
  ClassroomActivityResults,
  ClassroomActivityStatus,
  CreateActivityRequest,
  RepositoryResult,
} from "@/models/Classroom";

function failure<T>(result: RepositoryResult<unknown>): RepositoryResult<T> {
  return {
    error: result.error ?? "Resposta inválida da API",
    code: result.code,
    status: result.status,
  };
}

export const classroomActivityRepository = {
  async getActivities(classroomId: number): Promise<RepositoryResult<ClassroomActivity[]>> {
    const result = await ApiClient.get<ClassroomActivity[]>(
      endpoints.classrooms.activities(classroomId),
      undefined,
      true,
    );
    if (result.error || !result.data) return failure<ClassroomActivity[]>(result);
    return { data: result.data };
  },

  async getActivityResults(
    classroomId: number,
    activityId: number,
  ): Promise<RepositoryResult<ClassroomActivityResults>> {
    const result = await ApiClient.get<ClassroomActivityResults>(
      endpoints.classrooms.activityResults(classroomId, activityId),
      undefined,
      true,
    );
    if (result.error || !result.data) return failure<ClassroomActivityResults>(result);
    return { data: result.data };
  },

  async createActivity(
    classroomId: number,
    request: CreateActivityRequest,
  ): Promise<RepositoryResult<ClassroomActivity>> {
    const result = await ApiClient.post<ClassroomActivity>(
      endpoints.classrooms.activities(classroomId),
      request,
      true,
    );
    if (result.error || !result.data) return failure<ClassroomActivity>(result);
    return { data: result.data };
  },

  async updateStatus(
    classroomId: number,
    activityId: number,
    status: ClassroomActivityStatus,
  ): Promise<RepositoryResult<void>> {
    const result = await ApiClient.put<void>(
      endpoints.classrooms.activityStatus(classroomId, activityId),
      { status },
      true,
    );
    if (result.error) return failure<void>(result);
    return { status: result.status };
  },
};
