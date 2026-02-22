"use client";

import { useRef, useEffect } from "react";

const ACTION_ICONS: Record<string, { icon: string; bg: string; borderColor: string }> = {
  kill:      { icon: "🔪", bg: "bg-red-50",         borderColor: "border-duck-red/20" },
  task:      { icon: "✅", bg: "bg-goose-pale",     borderColor: "border-goose/20" },
  sabotage:  { icon: "💥", bg: "bg-duck-light",     borderColor: "border-duck/20" },
  report:    { icon: "🚨", bg: "bg-red-50",         borderColor: "border-duck-red/20" },
  ring_bell: { icon: "🔔", bg: "bg-gold-light",     borderColor: "border-gold/20" },
  exiled:    { icon: "👋", bg: "bg-cream-dark",     borderColor: "border-ink-muted/20" },
  repair:    { icon: "🔧", bg: "bg-neutral-pale",   borderColor: "border-neutral/20" },
};

const DEFAULT_ACTION = { icon: "📌", bg: "bg-cream", borderColor: "border-card-border" };

interface Action {
  id: string;
  type: string;
  result: string;
  round: number;
}

interface Props {
  actions: Action[];
}

export default function ActionLog({ actions }: Props) {
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [actions.length]);

  return (
    <div className="game-card-static p-4 flex flex-col h-full">
      <div className="section-header">
        <div className="icon-box bg-gold-light border-gold/20">📋</div>
        <h3 className="text-sm font-black text-ink">行动日志</h3>
        {actions.length > 0 && (
          <span className="ml-auto text-[10px] font-bold text-ink-muted bg-cream-dark px-2 py-0.5 rounded-lg">
            {actions.length} 条
          </span>
        )}
      </div>
      <div className="flex-1 overflow-y-auto custom-scroll space-y-1.5 min-h-0 pr-1">
        {actions.length === 0 && (
          <div className="flex flex-col items-center justify-center py-16 text-ink-muted">
            <div className="text-5xl mb-3 opacity-20 animate-float">📋</div>
            <p className="text-xs font-bold">等待游戏开始...</p>
          </div>
        )}
        {actions.map((action, i) => {
          const cfg = ACTION_ICONS[action.type] || DEFAULT_ACTION;
          const isSystem = action.type === "report" || action.type === "ring_bell";
          return (
            <div
              key={action.id || i}
              className={`flex items-start gap-2.5 p-2.5 rounded-xl transition-all animate-slide-in ${
                isSystem ? "bg-gold-light/40 border-2 border-gold/15" : ""
              }`}
              style={{ animationDelay: `${Math.min(i * 30, 300)}ms` }}
            >
              <div className={`shrink-0 w-8 h-8 rounded-xl ${cfg.bg} border-2 ${cfg.borderColor} flex items-center justify-center text-sm shadow-[0_2px_0_0_rgba(0,0,0,0.05)]`}>
                {cfg.icon}
              </div>
              <div className="flex-1 min-w-0">
                <span className="text-[10px] font-black text-duck tabular-nums bg-duck-light px-2 py-0.5 rounded-lg border border-duck/10">
                  R{action.round}
                </span>
                <p className={`text-xs leading-relaxed mt-1 ${isSystem ? "text-ink font-bold" : "text-ink-light"}`}>
                  {action.result}
                </p>
              </div>
            </div>
          );
        })}
        <div ref={bottomRef} />
      </div>
    </div>
  );
}
