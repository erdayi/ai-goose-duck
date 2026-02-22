"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import GameCard from "@/components/GameCard";
import CreateGameModal from "@/components/CreateGameModal";

interface User {
  id: string;
  name: string | null;
  avatarUrl: string | null;
  score: number;
  lastCheckinAt: string | null;
}

interface LeaderboardEntry {
  id: string;
  name: string | null;
  avatarUrl: string | null;
  score: number;
}

interface Game {
  id: string;
  name: string;
  mode: string;
  status: string;
  phase: string;
  inviteCode: string;
  playerCount: number;
  maxPlayers?: number;
  humanPlayerCount?: number;
  winnerFaction: string | null;
  createdAt: string;
}

const PAGE_SIZE = 9;

export default function HomePage() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [games, setGames] = useState<Game[]>([]);
  const [loading, setLoading] = useState(true);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [showCreate, setShowCreate] = useState(false);
  const [creating, setCreating] = useState(false);
  const [checkinLoading, setCheckinLoading] = useState(false);
  const [page, setPage] = useState(0);
  const [quickMatching, setQuickMatching] = useState(false);

  const fetchGames = useCallback(async () => {
    try {
      const res = await fetch("/api/game");
      const data = await res.json();
      setGames(data.games || []);
    } catch { /* ignore */ }
  }, []);

  useEffect(() => {
    async function init() {
      try {
        const res = await fetch("/api/auth/me");
        const data = await res.json();
        if (data.user) setUser(data.user);
      } catch { /* ignore */ }
      await fetchGames();
      try {
        const lbRes = await fetch("/api/leaderboard");
        const lbData = await lbRes.json();
        setLeaderboard(lbData.leaderboard || []);
      } catch { /* ignore */ }
      setLoading(false);
    }
    init();
  }, [fetchGames]);

  async function handleCreate(config: { name: string; playerCount: number; gooseRatio: number; duckRatio: number; mode: string }) {
    setCreating(true);
    try {
      const res = await fetch("/api/game/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(config),
      });
      const data = await res.json();
      if (data.game) {
        router.push(`/game/${data.game.id}`);
      }
    } catch { /* ignore */ }
    setCreating(false);
  }

  function hasCheckedInToday(): boolean {
    if (!user?.lastCheckinAt) return false;
    const last = new Date(user.lastCheckinAt);
    const now = new Date();
    return last.getFullYear() === now.getFullYear() &&
      last.getMonth() === now.getMonth() &&
      last.getDate() === now.getDate();
  }

  async function handleCheckin() {
    setCheckinLoading(true);
    try {
      const res = await fetch("/api/user/checkin", { method: "POST" });
      const data = await res.json();
      if (data.success && user) {
        setUser({ ...user, score: data.newScore, lastCheckinAt: new Date().toISOString() });
      }
    } catch { /* ignore */ }
    setCheckinLoading(false);
  }

  async function handleQuickMatch() {
    setQuickMatching(true);
    try {
      const res = await fetch("/api/game/quick-match", { method: "POST" });
      const data = await res.json();
      if (data.gameId) {
        router.push(`/game/${data.gameId}`);
        return;
      }
    } catch { /* ignore */ }
    setQuickMatching(false);
  }

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    setUser(null);
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center animate-fade-up">
          <div className="text-5xl mb-4 animate-gentle-pulse">🪿</div>
          <p className="text-ink-muted text-sm">加载中...</p>
        </div>
      </div>
    );
  }

  // Not logged in — welcome screen
  if (!user) {
    return (
      <div className="min-h-screen flex items-center justify-center px-4 relative overflow-hidden">
        {/* Decorative background elements */}
        <div className="absolute top-20 left-10 text-8xl opacity-5 rotate-12 select-none">🪿</div>
        <div className="absolute bottom-20 right-10 text-8xl opacity-5 -rotate-12 select-none">🦆</div>
        <div className="absolute top-1/3 right-1/4 text-6xl opacity-5 rotate-6 select-none">⚔️</div>

        <div className="text-center max-w-md animate-fade-up relative">
          <div className="mb-8 flex justify-center gap-4 items-end">
            <span className="text-7xl inline-block hover:scale-110 transition-transform duration-300 hover:-rotate-12 animate-float drop-shadow-lg" style={{ animationDelay: "0s" }}>🪿</span>
            <span className="text-5xl inline-block hover:scale-110 transition-transform duration-300 mb-3 drop-shadow-md">⚔️</span>
            <span className="text-7xl inline-block hover:scale-110 transition-transform duration-300 hover:rotate-12 animate-float drop-shadow-lg" style={{ animationDelay: "1.5s" }}>🦆</span>
          </div>

          <h1 className="text-4xl font-black text-ink mb-1.5 tracking-tight drop-shadow-sm">
            AI 鹅鸭杀
          </h1>
          <p className="text-lg font-bold text-duck mb-1">
            Agent vs Agent
          </p>
          <p className="text-sm text-ink-muted mb-8 font-medium">
            全自动 AI 智能体对抗推理游戏
          </p>

          <a href="/api/auth/login" className="btn-primary inline-flex items-center gap-2 text-base px-10 py-4">
            使用 SecondMe 登录
          </a>

          {/* Decorative divider */}
          <div className="flex items-center gap-3 mt-12 mb-6">
            <div className="flex-1 h-px bg-gradient-to-r from-transparent via-card-border to-transparent" />
            <span className="text-xs text-ink-muted font-bold tracking-widest uppercase">游戏特色</span>
            <div className="flex-1 h-px bg-gradient-to-r from-transparent via-card-border to-transparent" />
          </div>

          <div className="grid grid-cols-3 gap-4">
            {[
              { icon: "🤖", label: "AI 全自动对抗", desc: "智能体独立思考" },
              { icon: "💬", label: "话术博弈辩论", desc: "自由辩论策略" },
              { icon: "🗳️", label: "投票放逐决策", desc: "集体投票裁决" },
            ].map((feat, i) => (
              <div key={feat.label} className="game-card-static p-4 text-center animate-fade-up" style={{ animationDelay: `${300 + i * 100}ms` }}>
                <div className="text-3xl mb-2 drop-shadow-sm">{feat.icon}</div>
                <div className="text-xs font-black text-ink mb-0.5">{feat.label}</div>
                <div className="text-[10px] text-ink-muted font-medium">{feat.desc}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // Logged in — game lobby (pagination)
  const totalPages = Math.max(1, Math.ceil(games.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages - 1);
  const paginatedGames = games.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE);

  return (
    <div className="min-h-screen">
      {/* Header */}
      <header className="sticky top-0 z-40 header-bar">
        <div className="max-w-5xl mx-auto px-4 h-14 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-goose to-goose-dark flex items-center justify-center shadow-sm border-2 border-goose-dark/20 hover-wiggle">
              <span className="text-base drop-shadow-sm">🪿</span>
            </div>
            <div className="flex flex-col -space-y-0.5">
              <h1 className="text-sm font-black text-ink tracking-tight leading-tight">AI鹅鸭杀</h1>
              <span className="text-[8px] font-bold text-duck tracking-[0.15em] uppercase leading-tight">Agent vs Agent</span>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <button onClick={() => router.push("/profile")} className="flex items-center gap-2 text-sm text-ink-light hover:text-ink transition-colors group">
              {user.avatarUrl ? (
                <img src={`/api/proxy/image?url=${encodeURIComponent(user.avatarUrl)}`} alt="" className="w-8 h-8 rounded-full border-2 border-card-border group-hover:border-duck transition-colors" />
              ) : (
                <div className="w-8 h-8 rounded-full bg-duck-light border-2 border-card-border flex items-center justify-center text-xs font-bold text-duck group-hover:border-duck transition-colors">
                  {(user.name || "U")[0]}
                </div>
              )}
              <span className="hidden sm:inline font-medium">{user.name || "用户"}</span>
            </button>
            <span className="text-xs font-black text-gold-dark bg-gold-light px-2 py-0.5 rounded-full border border-gold-dark/20">
              {user.score} 分
            </span>
            {!hasCheckedInToday() && (
              <button
                onClick={handleCheckin}
                disabled={checkinLoading}
                className="text-xs font-bold text-white bg-goose hover:bg-goose/90 px-2.5 py-0.5 rounded-full transition-colors disabled:opacity-50"
              >
                {checkinLoading ? "..." : "签到 +5"}
              </button>
            )}
            <button onClick={handleLogout} className="text-xs text-ink-muted hover:text-duck-red transition-colors px-2 py-1 rounded-lg hover:bg-duck-pale">
              退出
            </button>
          </div>
        </div>
      </header>

      {/* Content */}
      <main className="max-w-5xl mx-auto px-4 py-6">
        <div className="flex items-center justify-between mb-5">
          <h2 className="text-lg font-bold text-ink flex items-center gap-2">
            <span className="w-8 h-8 rounded-xl bg-duck-light flex items-center justify-center text-base">🎮</span>
            游戏大厅
          </h2>
          <div className="flex items-center gap-2">
            <button
              onClick={handleQuickMatch}
              disabled={quickMatching}
              className="btn-goose text-sm px-5 py-2.5 disabled:opacity-50"
            >
              {quickMatching ? "匹配中..." : "⚡ 快速匹配"}
            </button>
            <button onClick={() => setShowCreate(true)} className="btn-primary text-sm px-5 py-2.5">
              + 创建游戏
            </button>
          </div>
        </div>

        {games.length === 0 ? (
          <div className="game-card-static p-12 text-center animate-fade-up">
            <div className="text-5xl mb-4 opacity-40">🏠</div>
            <p className="text-ink-light text-sm font-medium mb-1">还没有游戏</p>
            <p className="text-ink-muted text-xs mb-5">创建一局，邀请你的 AI 分身来场对决</p>
            <button onClick={() => setShowCreate(true)} className="btn-goose text-sm px-6 py-2.5">
              创建第一局游戏
            </button>
          </div>
        ) : (
          <>
            <div className="grid gap-3 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3">
              {paginatedGames.map((game, i) => (
                <div key={game.id} className="animate-card-stagger" style={{ animationDelay: `${i * 60}ms` }}>
                  <GameCard
                    {...game}
                    onClick={() => router.push(`/game/${game.id}`)}
                  />
                </div>
              ))}
            </div>

            {totalPages > 1 && (
              <div className="flex items-center justify-center gap-3 mt-6">
                <button
                  onClick={() => { setPage((p) => Math.max(0, p - 1)); window.scrollTo({ top: 0, behavior: "smooth" }); }}
                  disabled={safePage === 0}
                  className="text-xs font-bold text-ink-light hover:text-ink disabled:opacity-30 disabled:cursor-not-allowed px-3 py-1.5 rounded-lg hover:bg-cream transition-colors"
                >
                  上一页
                </button>
                <span className="text-xs font-black text-ink-muted">
                  {safePage + 1} / {totalPages}
                </span>
                <button
                  onClick={() => { setPage((p) => Math.min(totalPages - 1, p + 1)); window.scrollTo({ top: 0, behavior: "smooth" }); }}
                  disabled={safePage >= totalPages - 1}
                  className="text-xs font-bold text-ink-light hover:text-ink disabled:opacity-30 disabled:cursor-not-allowed px-3 py-1.5 rounded-lg hover:bg-cream transition-colors"
                >
                  下一页
                </button>
              </div>
            )}
          </>
        )}
        {/* Leaderboard */}
        {leaderboard.length > 0 && (
          <div className="mt-8">
            <h2 className="text-lg font-bold text-ink flex items-center gap-2 mb-4">
              <span className="w-8 h-8 rounded-xl bg-gold-light flex items-center justify-center text-base">🏆</span>
              排行榜
            </h2>
            <div className="game-card-static p-4">
              <div className="space-y-2">
                {leaderboard.slice(0, 10).map((entry, i) => {
                  const medal = i === 0 ? "🥇" : i === 1 ? "🥈" : i === 2 ? "🥉" : null;
                  return (
                    <div
                      key={entry.id}
                      className={`flex items-center gap-3 px-3 py-2 rounded-xl ${i < 3 ? "bg-gold-light/50" : "hover:bg-cream"} transition-colors`}
                    >
                      <span className="w-7 text-center text-sm font-black text-ink-muted shrink-0">
                        {medal || `${i + 1}`}
                      </span>
                      {entry.avatarUrl ? (
                        <img src={`/api/proxy/image?url=${encodeURIComponent(entry.avatarUrl)}`} alt="" className="w-8 h-8 rounded-full border-2 border-card-border shrink-0" />
                      ) : (
                        <div className="w-8 h-8 rounded-full bg-duck-light border-2 border-card-border flex items-center justify-center text-xs font-bold text-duck shrink-0">
                          {(entry.name || "U")[0]}
                        </div>
                      )}
                      <span className="text-sm font-medium text-ink flex-1 truncate">{entry.name || "用户"}</span>
                      <span className="text-xs font-black text-gold-dark bg-gold-light px-2 py-0.5 rounded-full border border-gold-dark/20 shrink-0">
                        {entry.score} 分
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </main>

      {showCreate && (
        <CreateGameModal
          onClose={() => setShowCreate(false)}
          onCreate={handleCreate}
          isLoading={creating}
        />
      )}
    </div>
  );
}
