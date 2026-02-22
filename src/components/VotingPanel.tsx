"use client";

import PlayerAvatar from "./PlayerAvatar";

interface Player {
  id: string;
  name: string;
  faction: string;
  alive: boolean;
  avatarUrl?: string;
}

interface VoteResult {
  targetId: string | null;
  targetName: string | null;
  voterName: string;
}

interface Props {
  players: Player[];
  votes: VoteResult[];
  isVoting: boolean;
}

export default function VotingPanel({ players, votes, isVoting }: Props) {
  const alive = players.filter((p) => p.alive);

  const voteCounts: Record<string, number> = {};
  let abstainCount = 0;
  for (const v of votes) {
    if (v.targetId) voteCounts[v.targetId] = (voteCounts[v.targetId] || 0) + 1;
    else abstainCount++;
  }

  const maxVotes = Math.max(0, ...Object.values(voteCounts));
  const totalVoters = alive.length;

  return (
    <div className="game-card-static p-4">
      <div className="section-header">
        <div className="icon-box bg-duck-light border-duck/20">🗳️</div>
        <h3 className="text-sm font-black text-ink">投票</h3>
        {isVoting && (
          <span className="inline-flex items-center gap-1.5 ml-1 bg-duck-pale px-2.5 py-1 rounded-xl border-2 border-duck-red/15">
            <span className="w-2 h-2 rounded-full bg-duck-red animate-gentle-pulse" />
            <span className="text-[10px] text-duck-red font-black">投票中</span>
          </span>
        )}
        {votes.length > 0 && (
          <span className="ml-auto text-[10px] font-bold text-ink-muted bg-cream-dark px-2 py-0.5 rounded-lg">
            {votes.length}/{totalVoters}
          </span>
        )}
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
        {alive.map((player, i) => {
          const count = voteCounts[player.id] || 0;
          const isTop = count === maxVotes && maxVotes > 0;
          const pct = totalVoters > 0 ? (count / totalVoters) * 100 : 0;
          return (
            <div
              key={player.id}
              className={`relative flex items-center gap-2 p-2.5 rounded-2xl border-3 transition-all duration-300 overflow-hidden animate-fade-up ${
                isTop
                  ? "border-duck-red bg-duck-pale shadow-[0_3px_0_0_rgba(229,57,53,0.2)]"
                  : "border-card-border bg-card shadow-[0_2px_0_0_rgba(200,180,140,0.2)] hover:border-duck/30"
              }`}
              style={{ animationDelay: `${i * 50}ms` }}
            >
              {count > 0 && (
                <div
                  className={`absolute inset-y-0 left-0 transition-all duration-500 ${isTop ? "bg-duck-red/8" : "bg-duck/5"}`}
                  style={{ width: `${pct}%` }}
                />
              )}
              <div className="relative z-10 shrink-0">
                <PlayerAvatar name={player.name} faction={player.faction} alive={true} size="sm" showName={false} avatarUrl={player.avatarUrl} />
              </div>
              <div className="relative z-10 flex-1 min-w-0">
                <p className="text-xs font-black text-ink truncate">{player.name}</p>
                {count > 0 && (
                  <p className={`text-xs font-black ${isTop ? "text-duck-red" : "text-ink-muted"}`}>
                    {count} 票
                  </p>
                )}
              </div>
              {isTop && <span className="relative z-10 text-sm animate-bounce-in">🎯</span>}
            </div>
          );
        })}
      </div>

      {votes.length > 0 && (
        <div className="mt-3 pt-3 border-t-2 border-card-border">
          <div className="flex flex-wrap gap-1.5">
            {votes.map((v, i) => (
              <span
                key={i}
                className={`inline-flex items-center gap-1 text-[11px] px-2.5 py-1 rounded-full border-2 transition-all animate-scale-in ${
                  v.targetId
                    ? "bg-cream-dark border-card-border text-ink-light"
                    : "bg-neutral-pale border-neutral/15 text-neutral"
                }`}
                style={{ animationDelay: `${i * 30}ms` }}
              >
                <span className="font-bold">{v.voterName}</span>
                <span className="text-ink-muted">→</span>
                <span className={v.targetId ? "font-black" : ""}>{v.targetName || "弃票"}</span>
              </span>
            ))}
          </div>
          {abstainCount > 0 && (
            <p className="text-[10px] text-ink-muted mt-2 font-bold flex items-center gap-1">
              🤷 弃票: {abstainCount} 人
            </p>
          )}
        </div>
      )}
    </div>
  );
}
