import { describe, expect, it } from 'vitest';
import { isAssignableEmployee } from '../src/services/project-task-access';

describe('daily task assignee choices', () => {
  it('allows an active worker to be planned on a project away from their home site', () => {
    expect(isAssignableEmployee({ assignedProjectId: null, assignedSite: 'OVERALL' }, { id: 'project-1', siteLocation: 'Tada' })).toBe(true);
    expect(isAssignableEmployee({ assignedProjectId: 'old-project', assignedSite: 'Apollo' }, { id: 'project-1', siteLocation: 'Tada' })).toBe(true);
  });
});
