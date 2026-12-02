import { describe, expect, it } from 'vitest';
import { dashboardWidgetIds, defaultDashboardWidgets, parseDashboardWidgets } from '../src/services/dashboard-layout';

describe('administrator dashboard layouts', () => {
  it('accepts a reordered and partially hidden layout', () => {
    expect(parseDashboardWidgets([{ id: 'projectProgress', view: 'table' }, { id: 'employees', view: 'metric' }]))
      .toEqual([{ id: 'projectProgress', view: 'table' }, { id: 'employees', view: 'metric' }]);
    expect(parseDashboardWidgets(defaultDashboardWidgets)).toEqual(defaultDashboardWidgets);
  });
  it('rejects duplicate, unknown and incompatible widgets', () => {
    expect(parseDashboardWidgets([{ id: 'employees', view: 'metric' }, { id: 'employees', view: 'metric' }])).toBeNull();
    expect(parseDashboardWidgets([{ id: 'secrets', view: 'table' }])).toBeNull();
    expect(parseDashboardWidgets([{ id: 'employees', view: 'bar' }])).toBeNull();
    expect(parseDashboardWidgets([{ id: 'attendanceSites', view: 'metric' }])).toBeNull();
    expect(parseDashboardWidgets(Array(dashboardWidgetIds.length + 1).fill({ id: 'employees', view: 'metric' }))).toBeNull();
  });
});
