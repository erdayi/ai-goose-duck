"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";

interface UserInfo {
  name?: string;
  email?: string;
  avatarUrl?: string;
  selfIntroduction?: string;
}

interface Shade {
  name: string;
  icon?: string;
  description?: string;
}

interface GameStats {
  totalGames: number;
  wins: number;
  winRate: number;
}

export default function ProfilePage() {
  const router = useRouter();
  const [user, setUser] = useState<{ id: string; name: string | null; avatarUrl: string | null; score: number } | null>(null);
  const [info, setInfo] = useState<UserInfo | null>(null);
  const [shades, setShades] = useState<Shade[]>([]);
  const [gameStats, setGameStats] = useState<GameStats | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      try {
        const meRes = await fetch("/api/auth/me");
        const meData = await meRes.json();
        if (!meData.user) { router.push("/"); return; }
        setUser(meData.user);

        const [infoRes, shadesRes, statsRes] = await Promise.all([
          fetch("/api/user/info"),
          fetch("/api/user/shades"),
          fetch("/api/user/stats").catch(() => null),
        ]);
        const infoData = await infoRes.json();
        const shadesData = await shadesRes.json();
        if (infoData.code === 0) setInfo(infoData.data);
        if (shadesData.code === 0) setShades(shadesData.data?.shades || []);

        if (statsRes && statsRes.ok) {
          const statsData = await statsRes.json();
          if (statsData) setGameStats(statsData);
        }
      } catch { /* ignore */ }
      setLoading(false);
    }
    load();
  }, [router]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-5xl animate-gentle-pulse">🪿</div>
      </div>
    );
  }

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-40 bg-board/80 backdrop-blur-sm border-b-2 border-card-border">
        <div className="max-w-2xl mx-auto px-4 h-14 flex items-center">
          <button onClick={() => router.push("/")} className="text-ink-muted hover:text-ink text-sm">
            ← 返回大厅
          </button>
        </div>
      </header>

      <main className="max-w-2xl mx-auto px-4 py-8">
        {/* Profile card with gradient hero */}
        <div className="game-card p-0 mb-6 animate-fade-up overflow-hidden">
          {/* Gradient hero area */}
          <div className="bg-gradient-animate px-8 pt-10 pb-16 relative">
            <div className="absolute inset-0 bg-gradient-to-b from-transparent to-white/30" />
          </div>

          {/* Avatar overlapping the hero */}
          <div className="px-8 pb-8 -mt-14 relative">
            {(info?.avatarUrl || user?.avatarUrl) ? (
              <img
                src={`/api/proxy/image?url=${encodeURIComponent(info?.avatarUrl || user?.avatarUrl || "")}`}
                alt=""
                className="w-24 h-24 rounded-full border-4 border-white mx-auto mb-4 object-cover shadow-lg"
              />
            ) : (
              <div className="w-24 h-24 rounded-full bg-cream border-4 border-white mx-auto mb-4 flex items-center justify-center text-4xl shadow-lg">
                🪿
              </div>
            )}

            <div className="text-center">
              <h1 className="text-xl font-bold text-ink mb-1">
                {info?.name || user?.name || "用户"}
              </h1>
              {info?.email && (
                <p className="text-sm text-ink-muted">{info.email}</p>
              )}
              {user && (
                <div className="mt-3">
                  <span className="text-sm font-black text-gold-dark bg-gold-light px-3 py-1 rounded-full border border-gold-dark/20">
                    {user.score} 分
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Game statistics */}
        {gameStats && (
          <div className="game-card p-6 mb-6 animate-fade-up" style={{ animationDelay: "80ms" }}>
            <h2 className="text-sm font-bold text-ink-light mb-4 flex items-center gap-1.5">
              <span>🎮</span> 游戏统计
            </h2>
            <div className="grid grid-cols-3 gap-4 text-center">
              <div className="game-card-glass p-4 rounded-2xl">
                <div className="text-2xl font-black text-ink">{gameStats.totalGames}</div>
                <div className="text-[11px] text-ink-muted font-bold mt-1">参与场次</div>
              </div>
              <div className="game-card-glass p-4 rounded-2xl">
                <div className="text-2xl font-black text-goose">{gameStats.wins}</div>
                <div className="text-[11px] text-ink-muted font-bold mt-1">胜利场次</div>
              </div>
              <div className="game-card-glass p-4 rounded-2xl">
                <div className="text-2xl font-black text-gold-dark">{gameStats.winRate}%</div>
                <div className="text-[11px] text-ink-muted font-bold mt-1">胜率</div>
              </div>
            </div>
          </div>
        )}

        {/* Self introduction */}
        {info?.selfIntroduction && (
          <div className="game-card p-6 mb-6 animate-fade-up" style={{ animationDelay: "160ms" }}>
            <h2 className="text-sm font-bold text-ink-light mb-3 flex items-center gap-1.5">
              <span>📝</span> 个人简介
            </h2>
            <p className="text-sm text-ink-light leading-relaxed">{info.selfIntroduction}</p>
          </div>
        )}

        {/* Shades / Interest tags */}
        {shades.length > 0 && (
          <div className="game-card p-6 animate-fade-up" style={{ animationDelay: "240ms" }}>
            <h2 className="text-sm font-bold text-ink-light mb-4 flex items-center gap-1.5">
              <span>✨</span> 兴趣标签
            </h2>
            <div className="flex flex-wrap gap-2">
              {shades.map((shade, i) => (
                <div key={i} className="px-3 py-1.5 rounded-full bg-gold-light border border-gold/20 text-sm text-gold-dark font-medium">
                  {shade.icon && <span className="mr-1">{shade.icon}</span>}
                  {shade.name}
                </div>
              ))}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
