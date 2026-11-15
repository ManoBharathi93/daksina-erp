import type { ReactNode } from 'react';

export function PageHeading({ eyebrow, title, description, actions }: { eyebrow?: string; title: string; description: string; actions?: ReactNode }) {
  return <div className="workspace-heading"><div>{eyebrow && <p className="workspace-eyebrow">{eyebrow}</p>}<h1>{title}</h1><p>{description}</p></div>{actions && <div className="workspace-actions">{actions}</div>}</div>;
}
export function WorkflowSteps({ steps }: { steps: string[] }) {
  return <ol className="workflow-steps" aria-label="Workflow">{steps.map((step, i) => <li key={step}><span>{i + 1}</span>{step}</li>)}</ol>;
}
export function MetricCard({ label, value, detail, tone = '' }: { label: string; value: ReactNode; detail: string; tone?: string }) {
  return <div className={`workspace-metric ${tone}`}><p>{label}</p><strong>{value}</strong><span>{detail}</span></div>;
}
