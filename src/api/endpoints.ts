export const endpoints = {
    auth: {
        login: 'api/auth/login',
        register: 'api/auth/register',
        me: 'users/me',
    },
    questions: {
        base: 'questions',
        byId: (id: number | string) => `questions/${id}`,
        byIds: 'questions/by-ids',
        filters: 'questions/filters',
    },
    questionSets: {
        base: 'question-sets',
        byId: (id: number | string) => `question-sets/${id}`,
        questions: (id: number | string) => `question-sets/${id}/questions`,

        // Fallback/Legacy endpoints previously used in some views
        legacyById: (id: number | string) => `question-set/${id}`,
        legacyQuestions: (id: number | string) => `question-set/${id}/questions`,
    },
    questionOptions: {
        byIds: 'question-options/by-ids',
    },
    answers: {
        performance: 'answers/performance',
        overallPerformance: 'answers/overall-performance',
    },
    submissions: {
        base: 'submissions',
        byId: (id: number | string) => `submissions/${id}`,
    },
    classrooms: {
        base: 'classrooms',
        byId: (id: number | string) => `classrooms/${id}`,
        status: (id: number | string) => `classrooms/${id}/status`,
        participants: (id: number | string) => `classrooms/${id}/participants`,
        participantByUser: (id: number | string, userId: number | string) =>
            `classrooms/${id}/participants/${userId}`,
        collaborators: (id: number | string) => `classrooms/${id}/collaborators`,
        collaboratorByUser: (id: number | string, userId: number | string) =>
            `classrooms/${id}/collaborators/${userId}`,
        invitations: (id: number | string) => `classrooms/${id}/invitations`,
        activities: (id: number | string) => `classrooms/${id}/activities`,
        activityResults: (id: number | string, activityId: number | string) =>
            `classrooms/${id}/activities/${activityId}/results`,
        submissions: (id: number | string) => `classrooms/${id}/submissions`,
        activityStatus: (id: number | string, activityId: number | string) =>
            `classrooms/${id}/activities/${activityId}/status`,
        invitationById: (id: number | string, invitationId: number | string) =>
            `classrooms/${id}/invitations/${invitationId}`,
    },
    classroomInvitations: {
        accept: (id: number | string) => `classroom-invitations/${id}/accept`,
    },
    ai: {
        genQuestionSet: 'ai/gen-questionset',
    }
};
