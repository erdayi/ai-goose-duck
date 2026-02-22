"use client";

interface Props {
  id: string;
  name: string;
  mode?: string;
  status: string;
  phase?: string;
  inviteCode?: string;
  playerCount: number;
  maxPlayers?: number;
  humanPlayerCount?: number;
  winnerFaction?: string | null;
  createdAt: string;
  onClick: () => void;
}

const STATUS_MAP: Record<string, { label: string; color: string; bg: string; border: string; dot: string }> = {
  waiting:  { label: "等待中", color: "text-gold-dark", bg: "bg-gold-light", border: "border-gold/20", dot: "bg-gold" },
  playing:  { label: "进行中", color: "text-goose",     bg: "bg-goose-light", border: "border-goose/20", dot: "bg-goose" },
  finished: { label: "已结束", color: "text-ink-muted",  bg: "bg-cream-dark", border: "border-card-border", dot: "bg-ink-muted" },
};

export default function GameCard({ name, mode, status, phase, inviteCode, playerCount, maxPlayers, humanPlayerCount, winnerFaction, createdAt, onClick }: Props) {
  const s = STATUS_MAP[status] || STATUS_MAP.waiting;
  const isLobby = phase === "lobby";
  const isPlaying = status === "playing";

  return (
    <button onClick={onClick} className="game-card p-0 text-left w-full cursor-pointer overflow-hidden group">
      {/* Top accent bar */}
      <div className={`h-1.5 w-full ${
        isPlaying ? "bg-gradient-to-r from-goose to-goose/40" :
        isLobby ? "bg-gradient-to-r from-duck via-gold to-duck/40" :
        "bg-card-border"
      }`} />

      <div className="p-4">
        <div className="flex items-start justify-between mb-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="text-xl shrink-0 group-hover:animate-wiggle">
              {isLobby ? "🏠" : isPlaying ? "⚔️" : "🏁"}
            </span>
            <h3 className="text-sm font-black text-ink leading-tight truncate">{name}</h3>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {mode && (
              <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border-2 ${
                mode === "pure" ? "text-goose bg-goose-light border-goose/20" : "text-duck bg-duck-light border-duck/20"
              }`}>
                {mode === "pure" ? "纯真人" : "混合"}
              </span>
            )}
            <span className={`inline-flex items-center gap-1 text-[10px] font-bold px-2.5 py-1 rounded-full border-2 ${s.color} ${s.bg} ${s.border}`}>
              <span className={`w-2 h-2 rounded-full ${s.dot} ${isPlaying ? "animate-gentle-pulse" : ""}`} />
              {isLobby ? "大厅中" : s.label}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-3 text-xs text-ink-muted font-medium">
          <span className="inline-flex items-center gap-1">
            <span className="text-sm">👥</span>
            <span className="font-bold">
              {isLobby && maxPlayers
                ? `${humanPlayerCount ?? playerCount}/${maxPlayers}`
                : `${playerCount} 人`}
            </span>
          </span>
          {isLobby && inviteCode && (
            <span className="font-mono text-duck font-black bg-duck-light px-2.5 py-0.5 rounded-lg text-[11px] tracking-wider border-2 border-duck/15">
              {inviteCode}
            </span>
          )}
          <span className="inline-flex items-center gap-1 ml-auto">
            <span className="text-sm">🕐</span>
            {new Date(createdAt).toLocaleDateString("zh-CN", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" })}
          </span>
        </div>

        <div className="mt-3 pt-3 border-t-2 border-card-border flex items-center gap-2 text-xs font-black">
          {winnerFaction ? (
            <>
              <span className="text-lg">
                {winnerFaction === "goose" ? "🪿" : winnerFaction === "duck" ? "🦆" : "🦉"}
              </span>
              <span className={winnerFaction === "goose" ? "text-goose" : winnerFaction === "duck" ? "text-duck" : "text-neutral"}>
                {winnerFaction === "goose" ? "鹅阵营获胜" : winnerFaction === "duck" ? "鸭阵营获胜" : "中立获胜"}
              </span>
              <span className="text-base ml-auto">🏆</span>
            </>
          ) : isPlaying ? (
            <>
              <span className="text-lg">⚔️</span>
              <span className="text-goose">激烈对抗中...</span>
              <span className="text-base ml-auto animate-gentle-pulse">🔥</span>
            </>
          ) : (
            <>
              <span className="text-lg">🕐</span>
              <span className="text-ink-muted">等待玩家加入</span>
              <span className="text-base ml-auto">👋</span>
            </>
          )}
        </div>
      </div>
    </button>
  );
}
