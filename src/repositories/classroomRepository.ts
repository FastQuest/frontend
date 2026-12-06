import { endpoints } from "@/api/endpoints";
import { ApiClient } from "@/config/api";
import type {
  AddParticipantRequest,
  Classroom,
  ClassroomCollaborator,
  ClassroomInvitation,
  ClassroomParticipant,
  ClassroomStatus,
  CreateInvitationRequest,
  CreateClassroomRequest,
  RepositoryResult,
} from "@/models/Classroom";

function failure<T>(result: RepositoryResult<unknown>): RepositoryResult<T> {
  return {
    error: result.error ?? "Resposta inválida da API",
    code: result.code,
    status: result.status,
  };
}

export const classroomRepository = {
  async getClassrooms(): Promise<RepositoryResult<Classroom[]>> {
    const result = await ApiClient.get<Classroom[]>(endpoints.classrooms.base, undefined, true);
    if (result.error || !result.data) return failure<Classroom[]>(result);
    return { data: result.data };
  },

  async createClassroom(
    request: CreateClassroomRequest,
  ): Promise<RepositoryResult<Classroom>> {
    const result = await ApiClient.post<Classroom>(
      endpoints.classrooms.base,
      request,
      true,
    );
    if (result.error || !result.data) return failure<Classroom>(result);
    return { data: result.data };
  },

  async updateStatus(
    id: number,
    status: ClassroomStatus,
  ): Promise<RepositoryResult<void>> {
    const result = await ApiClient.put<void>(
      endpoints.classrooms.status(id),
      { status },
      true,
    );
    if (result.error) return failure<void>(result);
    return { status: result.status };
  },

  async getParticipants(
    id: number,
  ): Promise<RepositoryResult<ClassroomParticipant[]>> {
    const result = await ApiClient.get<ClassroomParticipant[]>(
      `${endpoints.classrooms.participants(id)}?include=name,email`,
      undefined,
      true,
    );
    if (result.error || !result.data) return failure<ClassroomParticipant[]>(result);
    return { data: result.data };
  },

  async removeParticipant(
    id: number,
    userId: number,
  ): Promise<RepositoryResult<void>> {
    const result = await ApiClient.delete<void>(
      endpoints.classrooms.participantByUser(id, userId),
      true,
    );
    if (result.error) return failure<void>(result);
    return { status: result.status };
  },

  async addParticipant(
    id: number,
    request: AddParticipantRequest,
  ): Promise<RepositoryResult<ClassroomParticipant>> {
    const result = await ApiClient.post<ClassroomParticipant>(
      endpoints.classrooms.participants(id),
      request,
      true,
    );
    if (result.error || !result.data) return failure<ClassroomParticipant>(result);
    return { data: result.data };
  },

  async getCollaborators(
    id: number,
  ): Promise<RepositoryResult<ClassroomCollaborator[]>> {
    const result = await ApiClient.get<ClassroomCollaborator[]>(
      endpoints.classrooms.collaborators(id),
      undefined,
      true,
    );
    if (result.error || !result.data) return failure<ClassroomCollaborator[]>(result);
    return { data: result.data };
  },

  async addCollaborator(
    id: number,
    request: AddParticipantRequest,
  ): Promise<RepositoryResult<ClassroomCollaborator>> {
    const result = await ApiClient.post<ClassroomCollaborator>(
      endpoints.classrooms.collaborators(id),
      request,
      true,
    );
    if (result.error || !result.data) return failure<ClassroomCollaborator>(result);
    return { data: result.data };
  },

  async removeCollaborator(
    id: number,
    userId: number,
  ): Promise<RepositoryResult<void>> {
    const result = await ApiClient.delete<void>(
      endpoints.classrooms.collaboratorByUser(id, userId),
      true,
    );
    if (result.error) return failure<void>(result);
    return { status: result.status };
  },

  async createInvitation(
    id: number,
    request: CreateInvitationRequest,
  ): Promise<RepositoryResult<ClassroomInvitation>> {
    const result = await ApiClient.post<ClassroomInvitation>(
      endpoints.classrooms.invitations(id),
      request,
      true,
    );
    if (result.error || !result.data) return failure<ClassroomInvitation>(result);
    return { data: result.data };
  },

  async revokeInvitation(
    id: number,
    invitationId: number,
  ): Promise<RepositoryResult<void>> {
    const result = await ApiClient.delete<void>(
      endpoints.classrooms.invitationById(id, invitationId),
      true,
    );
    if (result.error) return failure<void>(result);
    return { status: result.status };
  },

  async acceptInvitation(
    invitationId: number,
  ): Promise<RepositoryResult<ClassroomParticipant>> {
    const result = await ApiClient.post<ClassroomParticipant>(
      endpoints.classroomInvitations.accept(invitationId),
      undefined,
      true,
    );
    if (result.error || !result.data) return failure<ClassroomParticipant>(result);
    return { data: result.data };
  },
};
