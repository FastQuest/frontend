export type ClassroomStatus = "active" | "archived";

export interface Classroom {
  id: number;
  name: string;
  creator_id: number;
  status: ClassroomStatus;
  created_at: string;
}

export interface ClassroomParticipant {
  id?: number;
  classroom_id: number;
  user_id: number;
  created_at?: string;
  name?: string;
  email?: string;
}

export interface ClassroomCollaborator {
  id?: number;
  classroom_id: number;
  user_id: number;
  status?: string;
  name?: string;
  email?: string;
}

export interface ClassroomInvitation {
  id: number;
  classroom_id: number;
  user_id: number;
  expires_at: string;
}

export interface CreateClassroomRequest {
  name: string;
}

export interface AddParticipantRequest {
  user_id: number;
}

export interface CreateInvitationRequest {
  user_id: number;
}

export interface RepositoryResult<T> {
  data?: T;
  error?: string;
  code?: string;
  status?: number;
}
