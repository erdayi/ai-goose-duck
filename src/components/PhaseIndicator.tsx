"use client";

const PHASES = [
  { key: "action",  label: "行动",   icon: "⚔️" },
  { key: "meeting", label: "开会",   icon: "🔔" },
  { key: "debate",  label: "辩论",   icon: "💬" },
  { key: "voting",  label: "投票",   icon: "🗳️" },
];

interface Props {
  currentPhase: string;
  round: number;
}

export default function PhaseIndicator({ currentPhase, round }: Props) {
  const currentIdx = PHASES.findIndex((p) => p.key === currentPhase);
  // result phase = all done
  const isResult = currentPhase === "result";

  return (
    <div className="flex items-center gap-0">
      {/* Round badge */}
      <div className="shrink-0 mr-3 flex items-center gap-1.5 text-xs font-black text-duck bg-duck-light px-2.5 py-1 rounded-lg border border-duck/15">
        <span className="text-sm">🏃</span>
        <span className="tabular-nums">第 {round} 轮</span>
      </div>

      {/* Phase steps */}
      <div className="flex-1 flex items-center">
        {PHASES.map((phase, i) => {
          const isActive = i === currentIdx;
          const isDone = isResult || i < currentIdx;

          return (
            <div key={phase.key} className="flex items-center flex-1 last:flex-none">
              {/* Step node */}
              <div className={`flex items-center gap-1 px-2 py-1 rounded-lg transition-all duration-300 ${
                isActive
                  ? "bg-duck-light border border-duck/20 shadow-sm"
                  : ""
              }`}>
                <span className={`text-sm transition-transform duration-300 ${isActive ? "scale-110" : ""}`}>
                  {isDone && !isActive ? "✅" : phase.icon}
                </span>
                <span className={`text-[11px] font-bold transition-colors duration-300 ${
                  isActive ? "text-duck" :
                  isDone ? "text-goose" :
                  "text-ink-muted/40"
                }`}>
                  {phase.label}
                </span>
              </div>

              {/* Connector line */}
              {i < PHASES.length - 1 && (
                <div className="flex-1 mx-1 h-0.5 rounded-full transition-colors duration-500 min-w-[12px]"
                  style={{
                    background: isDone
                      ? "linear-gradient(90deg, #6BA368, #6BA368)"
                      : isActive
                        ? "linear-gradient(90deg, #E8A87C, #ddd)"
                        : "#e5e5e5",
                  }}
                />
              )}
            </div>
          );
        })}
      </div>

      {/* Result badge */}
      {isResult && (
        <div className="shrink-0 ml-3 flex items-center gap-1 text-xs font-black text-gold-dark bg-gold-light px-2.5 py-1 rounded-lg border border-gold-dark/15">
          <span className="text-sm">🏆</span>
          <span>结算</span>
        </div>
      )}
    </div>
  );
}
