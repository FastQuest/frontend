export type ClassroomStatus = "active" | "archived";

export interface Classroom {
  id: number;
  name: string;
  creator_id: number;
  status: ClassroomStatus;
  is_private: boolean;
  created_at: string;
}

export type ClassroomParticipantStatus = "active" | "inactive";

export interface ClassroomParticipant {
  id?: number;
  classroom_id: number;
  user_id: number;
  status?: ClassroomParticipantStatus;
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

export type ClassroomActivityStatus = "active" | "inactive";

export interface ClassroomActivityOption {
  id: number;
  text: string;
}

export interface ClassroomActivityQuestion {
  id: number;
  position: number;
  statement: string;
  options: ClassroomActivityOption[];
}

export interface ClassroomActivity {
  id: number;
  classroom_id: number;
  version_id: number;
  question_set_id: number;
  title: string;
  status: ClassroomActivityStatus;
  questions: ClassroomActivityQuestion[];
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

export interface CreateActivityRequest {
  title: string;
  question_set_id: number;
}

export interface RepositoryResult<T> {
  data?: T;
  error?: string;
  code?: string;
  status?: number;
}
