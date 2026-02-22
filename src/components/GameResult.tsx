"use client";

import { useState } from "react";
import PlayerAvatar from "./PlayerAvatar";

interface Player {
  id: string;
  name: string;
  faction: string;
  role: string;
  alive: boolean;
  avatarUrl?: string;
}

interface BreakdownItem {
  label: string;
  points: number;
}

interface ScoreDelta {
  playerId: string;
  playerName: string;
  delta: number;
  breakdown?: BreakdownItem[];
}

interface GameStats {
  totalRounds: number;
  totalKills: number;
  totalTasks: number;
  taskCompletionRate: number;
}

interface Props {
  winnerFaction: string;
  summary: string;
  players: Player[];
  scoreDeltas?: ScoreDelta[];
  gameStats?: GameStats;
  onClose: () => void;
  onViewReplay?: () => void;
}

const FACTION_LABELS: Record<string, { label: string; emoji: string; color: string; bg: string; border: string }> = {
  goose:   { label: "鹅阵营", emoji: "🪿", color: "text-goose", bg: "bg-goose-light", border: "border-goose/30" },
  duck:    { label: "鸭阵营", emoji: "🦆", color: "text-duck",  bg: "bg-duck-light",  border: "border-duck/30" },
  neutral: { label: "中立阵营", emoji: "🦉", color: "text-neutral", bg: "bg-neutral-light", border: "border-neutral/30" },
  draw:    { label: "平局",   emoji: "🤝", color: "text-ink-muted", bg: "bg-cream-dark",  border: "border-card-border" },
};

export default function GameResult({ winnerFaction, summary, players, scoreDeltas = [], gameStats, onClose, onViewReplay }: Props) {
  const winner = FACTION_LABELS[winnerFaction] || FACTION_LABELS.draw;
  const [expandedPlayer, setExpandedPlayer] = useState<string | null>(null);

  const goose = players.filter((p) => p.faction === "goose");
  const duck = players.filter((p) => p.faction === "duck");
  const neutral = players.filter((p) => p.faction === "neutral");

  const factionGroups = [
    { key: "goose", label: "鹅阵营", emoji: "🪿", players: goose, bg: "bg-goose-pale", badge: "bg-goose-light text-goose border-goose/20", color: "text-goose" },
    { key: "duck", label: "鸭阵营", emoji: "🦆", players: duck, bg: "bg-duck-pale", badge: "bg-duck-light text-duck border-duck/20", color: "text-duck" },
    { key: "neutral", label: "中立", emoji: "🦉", players: neutral, bg: "bg-neutral-pale", badge: "bg-neutral-light text-neutral border-neutral/20", color: "text-neutral" },
  ].filter((g) => g.players.length > 0);

  const isWin = winnerFaction === "goose" || winnerFaction === "duck";

  return (
    <div className="modal-backdrop animate-fade-in" onClick={onClose}>
      <div
        className="game-card p-0 max-w-lg w-full mx-4 overflow-hidden animate-bounce-in relative"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Confetti effect for victory */}
        {isWin && (
          <div className="confetti-container">
            {Array.from({ length: 30 }).map((_, i) => (
              <div
                key={i}
                className="confetti-piece"
                style={{
                  left: `${Math.random() * 100}%`,
                  animationDelay: `${Math.random() * 2}s`,
                  animationDuration: `${2 + Math.random() * 2}s`,
                  backgroundColor: ['#FF8C00', '#4CAF50', '#FFB300', '#5C9CE6', '#E53935', '#9C27B0'][i % 6],
                }}
              />
            ))}
          </div>
        )}

        {/* Trophy banner */}
        <div className={`${winner.bg} px-8 pt-10 pb-8 text-center relative overflow-hidden border-b-3 ${winner.border}`}>
          {/* Decorative shapes */}
          <div className="absolute -top-4 -left-4 w-20 h-20 rounded-full bg-white/25 blur-sm" />
          <div className="absolute -bottom-6 -right-6 w-24 h-24 rounded-full bg-white/20 blur-sm" />
          <div className="absolute top-6 right-10 w-10 h-10 rounded-full bg-white/15" />
          <div className="absolute bottom-4 left-8 w-6 h-6 rounded-full bg-white/15" />

          <div className="relative">
            <div className="text-7xl mb-3 drop-shadow-md animate-bounce-in">{winner.emoji}</div>
            <div className="text-4xl mb-2 trophy-glow">🏆</div>
            <h2 className={`text-2xl font-black ${winner.color}`}>
              {winner.label}获胜！
            </h2>
            <p className="text-sm text-ink-light mt-2 max-w-xs mx-auto font-medium">{summary}</p>
          </div>
        </div>

        {/* Game Stats */}
        {gameStats && (
          <div className="px-6 py-3 bg-cream/50 border-b-2 border-card-border">
            <div className="grid grid-cols-4 gap-2 text-center">
              <div>
                <div className="text-lg font-black text-ink">{gameStats.totalRounds}</div>
                <div className="text-[10px] text-ink-muted font-bold">总回合</div>
              </div>
              <div>
                <div className="text-lg font-black text-duck-red">{gameStats.totalKills}</div>
                <div className="text-[10px] text-ink-muted font-bold">总击杀</div>
              </div>
              <div>
                <div className="text-lg font-black text-goose">{gameStats.totalTasks}</div>
                <div className="text-[10px] text-ink-muted font-bold">任务完成</div>
              </div>
              <div>
                <div className="text-lg font-black text-gold-dark">{gameStats.taskCompletionRate}%</div>
                <div className="text-[10px] text-ink-muted font-bold">完成率</div>
              </div>
            </div>
          </div>
        )}

        {/* Players by faction */}
        <div className="px-6 py-5 space-y-4 max-h-72 overflow-y-auto custom-scroll">
          {factionGroups.map((group) => (
            <div key={group.key}>
              <div className="flex items-center gap-2 mb-2.5">
                <span className="text-base">{group.emoji}</span>
                <span className={`text-xs font-black ${group.color}`}>{group.label}</span>
                <div className="flex-1 h-0.5 bg-card-border rounded-full" />
              </div>
              <div className="space-y-1.5">
                {group.players.map((p, i) => {
                  const sd = scoreDeltas.find((s) => s.playerId === p.id);
                  const isExpanded = expandedPlayer === p.id;

                  return (
                    <div key={p.id}>
                      <div
                        className={`flex items-center gap-3 px-3 py-2.5 rounded-2xl transition-all animate-slide-in border-2 ${
                          sd?.breakdown ? "cursor-pointer" : ""
                        } ${
                          p.alive ? `${group.bg} border-transparent` : "bg-gray-50 border-gray-200"
                        }`}
                        style={{ animationDelay: `${i * 80}ms` }}
                        onClick={() => sd?.breakdown && setExpandedPlayer(isExpanded ? null : p.id)}
                      >
                        <PlayerAvatar name={p.name} faction={p.faction} alive={p.alive} size="sm" showName={false} avatarUrl={p.avatarUrl} />
                        <div className="flex-1 min-w-0">
                          <span className={`text-sm font-black ${p.alive ? "text-ink" : "text-ink-muted"}`}>{p.name}</span>
                          <span className={`text-[10px] ml-2 px-2 py-0.5 rounded-full border ${group.badge} font-bold`}>{p.role}</span>
                        </div>
                        {sd && sd.delta !== 0 && (
                          <span className={`text-xs font-black px-2 py-0.5 rounded-full flex items-center gap-1 ${
                            sd.delta > 0 ? "text-goose bg-goose-light" : "text-duck-red bg-duck-pale"
                          }`}>
                            {sd.delta > 0 ? `+${sd.delta}` : sd.delta}
                            {sd.breakdown && (
                              <span className="text-[10px] opacity-60">{isExpanded ? "▲" : "▼"}</span>
                            )}
                          </span>
                        )}
                        {!p.alive && (
                          <span className="text-[10px] text-ink-muted bg-cream-dark px-2 py-0.5 rounded-full font-bold border border-card-border">已淘汰</span>
                        )}
                        {p.alive && winnerFaction === p.faction && (
                          <span className="text-base animate-wiggle">🏆</span>
                        )}
                      </div>
                      {/* Score breakdown */}
                      {isExpanded && sd?.breakdown && (
                        <div className="ml-12 mt-1 mb-2 px-3 py-2 bg-white/80 rounded-xl border border-card-border animate-fade-in">
                          {sd.breakdown.map((item, idx) => (
                            <div key={idx} className="flex justify-between text-[11px] py-0.5">
                              <span className="text-ink-light">{item.label}</span>
                              <span className={`font-bold ${item.points > 0 ? "text-goose" : "text-duck-red"}`}>
                                {item.points > 0 ? `+${item.points}` : item.points}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>

        {/* Footer */}
        <div className="px-6 pb-6 pt-2 flex gap-3">
          {onViewReplay && (
            <button onClick={onViewReplay} className="btn-secondary flex-1 text-sm py-3.5">
              📜 查看回放
            </button>
          )}
          <button onClick={onClose} className="btn-primary flex-1 text-sm py-3.5">
            返回大厅
          </button>
        </div>
      </div>
    </div>
  );
}
