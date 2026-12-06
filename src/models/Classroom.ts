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
  deadline_at?: string | null;
  questions: ClassroomActivityQuestion[];
}

export type ClassroomActivityResultStatus = "pending" | "submitted";
export type ClassroomActivitySubmissionStatus = "on_time" | "late" | "no_deadline";

export interface ClassroomActivityResultSubmission {
  id: number;
  status: ClassroomActivitySubmissionStatus;
  correct_count: number;
  answers_count: number;
  submitted_at: string;
}

export interface ClassroomActivityResultParticipant {
  user_id: number;
  name: string;
  email: string;
  status: ClassroomActivityResultStatus;
  submissions: ClassroomActivityResultSubmission[];
}

export interface ClassroomActivityResults {
  activity_id: number;
  deadline_at: string | null;
  participants: ClassroomActivityResultParticipant[];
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
  deadline_at?: string;
}

export interface RepositoryResult<T> {
  data?: T;
  error?: string;
  code?: string;
  status?: number;
}
