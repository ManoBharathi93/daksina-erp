export const dashboardWidgetIds = [
  'activeProjects', 'employees', 'checkedIn', 'onLeave', 'periodExpenses', 'periodReports',
  'projectCosts', 'approvedBudget', 'customerCollected', 'customerOutstanding',
  'expenseBreakdown', 'costComparison', 'projectProgress', 'attendanceSites', 'recentReports', 'projectTable',
] as const;
export type DashboardWidgetId = typeof dashboardWidgetIds[number];
export type DashboardWidget = { id: DashboardWidgetId; view: 'metric' | 'bar' | 'table' };
export const defaultDashboardWidgets: DashboardWidget[] = [
  { id: 'activeProjects', view: 'metric' }, { id: 'employees', view: 'metric' },
  { id: 'checkedIn', view: 'metric' }, { id: 'periodExpenses', view: 'metric' },
  { id: 'periodReports', view: 'metric' }, { id: 'customerOutstanding', view: 'metric' },
  { id: 'expenseBreakdown', view: 'bar' }, { id: 'costComparison', view: 'bar' },
  { id: 'attendanceSites', view: 'table' }, { id: 'recentReports', view: 'table' },
];
const metricIds = new Set<DashboardWidgetId>(dashboardWidgetIds.slice(0, 10));
export function parseDashboardWidgets(input: unknown): DashboardWidget[] | null {
  if (!Array.isArray(input) || input.length > dashboardWidgetIds.length) return null;
  const seen = new Set<string>();
  const result: DashboardWidget[] = [];
  for (const item of input) {
    if (!item || typeof item !== 'object' || typeof item.id !== 'string' || typeof item.view !== 'string' ||
        !dashboardWidgetIds.includes(item.id as DashboardWidgetId) || seen.has(item.id)) return null;
    const id = item.id as DashboardWidgetId;
    if (metricIds.has(id) ? item.view !== 'metric' : !['bar', 'table'].includes(item.view)) return null;
    seen.add(id); result.push({ id, view: item.view as DashboardWidget['view'] });
  }
  return result;
}
