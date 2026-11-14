import type { UserRole } from './auth';

export function attendanceReviewDecision(params: {
  actorRole: UserRole;
  actorEmployeeId: string | null | undefined;
  targetEmployeeId: string;
  employeeWasExplicitlySelected: boolean;
  metadataFlagged: boolean;
}): { reviewStatus: 'approved' | 'flagged' | 'auto_approved'; supervisorApproved: boolean } {
  const supervisorApproved = params.employeeWasExplicitlySelected
    && params.targetEmployeeId !== params.actorEmployeeId
    && ['owner_admin', 'supervisor', 'hr_manager'].includes(params.actorRole);

  if (supervisorApproved) return { reviewStatus: 'approved', supervisorApproved: true };
  return {
    reviewStatus: params.metadataFlagged ? 'flagged' : 'auto_approved',
    supervisorApproved: false,
  };
}
