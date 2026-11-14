import { describe, expect, it } from 'vitest';
import { attendanceReviewDecision } from '@/services/attendance-policy';

describe('attendance review policy', () => {
  it('immediately approves another employee selected by a supervisor', () => {
    expect(attendanceReviewDecision({
      actorRole: 'supervisor', actorEmployeeId: 'supervisor-1', targetEmployeeId: 'worker-1',
      employeeWasExplicitlySelected: true, metadataFlagged: true,
    })).toEqual({ reviewStatus: 'approved', supervisorApproved: true });
  });

  it('does not let a supervisor bypass review for their own flagged entry', () => {
    expect(attendanceReviewDecision({
      actorRole: 'supervisor', actorEmployeeId: 'supervisor-1', targetEmployeeId: 'supervisor-1',
      employeeWasExplicitlySelected: true, metadataFlagged: true,
    })).toEqual({ reviewStatus: 'flagged', supervisorApproved: false });
  });

  it('keeps flagged employee self-service entries in review', () => {
    expect(attendanceReviewDecision({
      actorRole: 'employee', actorEmployeeId: 'worker-1', targetEmployeeId: 'worker-1',
      employeeWasExplicitlySelected: false, metadataFlagged: true,
    })).toEqual({ reviewStatus: 'flagged', supervisorApproved: false });
  });

  it('auto-approves unflagged self-service entries', () => {
    expect(attendanceReviewDecision({
      actorRole: 'employee', actorEmployeeId: 'worker-1', targetEmployeeId: 'worker-1',
      employeeWasExplicitlySelected: false, metadataFlagged: false,
    })).toEqual({ reviewStatus: 'auto_approved', supervisorApproved: false });
  });
});
