import { AlertTriangle, FileCode2, CheckCircle2, ShieldAlert, Bug, Zap, Sparkles } from "lucide-react";

export type FindingSeverity = "critical" | "high" | "medium" | "low" | "info";
export type FindingCategory = "bug" | "security" | "performance" | "quality" | "maintainability";

export type Finding = {
  id: string;
  title: string;
  description: string;
  severity: FindingSeverity;
  category?: FindingCategory | string;
  file?: string;
  line?: number;
  suggestion?: string;
};

const severityClass: Record<FindingSeverity, string> = {
  critical: "border-rose-400/20 bg-rose-400/10 text-rose-300",
  high: "border-orange-400/20 bg-orange-400/10 text-orange-300",
  medium: "border-amber-400/20 bg-amber-400/10 text-amber-300",
  low: "border-sky-400/20 bg-sky-400/10 text-sky-300",
  info: "border-slate-400/20 bg-slate-400/10 text-slate-300",
};

const categoryBadge: Record<string, { label: string; class: string }> = {
  security: { label: "Security", class: "border-rose-500/20 bg-rose-500/10 text-rose-300" },
  bug: { label: "Bug", class: "border-orange-500/20 bg-orange-500/10 text-orange-300" },
  performance: { label: "Performance", class: "border-purple-500/20 bg-purple-500/10 text-purple-300" },
  quality: { label: "Quality", class: "border-indigo-500/20 bg-indigo-500/10 text-indigo-300" },
  maintainability: { label: "Maintainability", class: "border-slate-500/20 bg-slate-500/10 text-slate-300" },
};

function CategoryIcon({ category }: { category?: string }) {
  if (category === "security") return <ShieldAlert size={16} className="text-rose-400" aria-hidden="true" />;
  if (category === "bug") return <Bug size={16} className="text-orange-400" aria-hidden="true" />;
  if (category === "performance") return <Zap size={16} className="text-purple-400" aria-hidden="true" />;
  if (category === "quality") return <Sparkles size={16} className="text-indigo-400" aria-hidden="true" />;
  return <AlertTriangle size={16} className="text-amber-400" aria-hidden="true" />;
}

type FindingCardProps = {
  finding: Finding;
  onSelect?: (finding: Finding) => void;
};

export default function FindingCard({ finding, onSelect }: FindingCardProps) {
  const categoryInfo = finding.category ? categoryBadge[finding.category] ?? { label: finding.category, class: "border-slate-500/20 text-slate-300" } : null;

  const content = (
    <>
      <span className="mt-0.5 shrink-0">
        <CategoryIcon category={finding.category} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-2">
          <span className="break-words text-sm font-medium text-slate-200">{finding.title}</span>
          <span className={`rounded-full border px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wide ${severityClass[finding.severity]}`}>
            {finding.severity}
          </span>
          {categoryInfo && (
            <span className={`rounded-full border px-2 py-0.5 text-[9px] font-medium ${categoryInfo.class}`}>
              {categoryInfo.label}
            </span>
          )}
        </span>
        <span className="mt-1.5 block text-xs leading-5 text-slate-400">{finding.description}</span>
        {finding.suggestion && (
          <div className="mt-2.5 rounded-lg border border-white/[0.06] bg-white/[0.02] p-2.5 text-xs text-slate-300">
            <span className="mb-1 flex items-center gap-1.5 font-medium text-emerald-300">
              <CheckCircle2 size={13} /> Suggested fix
            </span>
            <span className="block text-[11px] leading-5 text-slate-400">{finding.suggestion}</span>
          </div>
        )}
        {finding.file && (
          <span className="mt-2.5 flex flex-wrap items-center gap-x-1 font-mono text-[11px] text-slate-500">
            <FileCode2 size={12} className="shrink-0 text-slate-400" />
            <span className="text-slate-300">{finding.file}</span>
            {finding.line ? <span className="text-indigo-300">:{finding.line}</span> : null}
          </span>
        )}
      </span>
    </>
  );

  return onSelect ? (
    <button
      type="button"
      onClick={() => onSelect(finding)}
      className="flex w-full gap-3 rounded-xl border border-white/[0.07] bg-[#10141b] p-4 text-left transition hover:border-white/[0.14]"
    >
      {content}
    </button>
  ) : (
    <article className="flex gap-3 rounded-xl border border-white/[0.07] bg-[#10141b] p-4">
      {content}
    </article>
  );
}
