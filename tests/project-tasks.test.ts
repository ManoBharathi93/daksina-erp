import { describe, expect, it } from 'vitest';
import { createTaskInput, updateTaskInput } from '../src/services/project-task-validation';
import { reportInput } from '../src/services/daily-report-validation';

const projectId = '11111111-1111-4111-8111-111111111111';
const employeeId = '22222222-2222-4222-8222-222222222222';

describe('daily project tasks', () => {
  it('requires an employee, project, date and meaningful title', () => {
    expect(createTaskInput.safeParse({ projectId, employeeId, plannedDate: '2026-12-03', title: 'Fit pipe supports' }).success).toBe(true);
    expect(createTaskInput.safeParse({ projectId, employeeId: '', plannedDate: '2026-12-03', title: 'Fit pipe supports' }).success).toBe(false);
    expect(createTaskInput.safeParse({ projectId, employeeId, plannedDate: '2026-12-03', title: 'x' }).success).toBe(false);
  });
  it('allows only the three documented progress states', () => {
    expect(updateTaskInput.safeParse({ status: 'in_progress' }).success).toBe(true);
    expect(updateTaskInput.safeParse({ status: 'blocked' }).success).toBe(false);
  });
  it('keeps an imported task linked to a project daily report', () => {
    const result = reportInput.safeParse({ projectId, reportDate: '2026-12-03', status: 'submitted', workItems: [{ name: 'Fit pipe supports', quantity: 1, unit: 'task', location: 'Ravi Kumar', sourceTaskId: employeeId, hasCompletionPhoto: true }], manpower: [], equipment: [], materials: [], dieselLitres: 0, delays: '', safetyNotes: '', nextWork: '' });
    expect(result.success).toBe(true);
  });
});
