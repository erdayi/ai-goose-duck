"use client";

import { useState } from "react";

interface Props {
  onClose: () => void;
  onCreate: (config: {
    name: string;
    playerCount: number;
    gooseRatio: number;
    duckRatio: number;
    mode: "pure" | "mixed";
  }) => void;
  isLoading?: boolean;
}

export default function CreateGameModal({ onClose, onCreate, isLoading }: Props) {
  const [name, setName] = useState("");
  const [playerCount, setPlayerCount] = useState(8);
  const [gooseRatio, setGooseRatio] = useState(50);
  const [duckRatio, setDuckRatio] = useState(25);
  const [mode, setMode] = useState<"pure" | "mixed">("mixed");

  const neutralRatio = Math.max(0, 100 - gooseRatio - duckRatio);
  const gooseCount = Math.round(playerCount * gooseRatio / 100);
  const duckCount = Math.round(playerCount * duckRatio / 100);
  const neutralCount = playerCount - gooseCount - duckCount;

  return (
    <div className="modal-backdrop animate-fade-in" onClick={onClose}>
      <div className="game-card p-0 max-w-md w-full mx-4 animate-scale-in overflow-hidden" onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div className="bg-gradient-to-r from-duck-light to-gold-light px-6 py-5">
          <h2 className="text-lg font-bold text-ink flex items-center gap-2">
            <span className="text-2xl">🎮</span> 创建新游戏
          </h2>
        </div>

        <div className="p-6 pt-5">

        {/* Name */}
        <label className="block mb-4">
          <span className="text-xs font-semibold text-ink-light">游戏名称</span>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="输入游戏名称..."
            className="mt-1 w-full px-3 py-2 rounded-xl border-2 border-card-border bg-cream text-sm focus:outline-none focus:border-duck"
          />
        </label>

        {/* Mode selector */}
        <div className="mb-4">
          <span className="text-xs font-semibold text-ink-light block mb-2">游戏模式</span>
          <div className="flex gap-2">
            <button
              onClick={() => setMode("mixed")}
              className={`flex-1 px-3 py-2.5 rounded-xl border-2 text-sm font-medium transition-all ${
                mode === "mixed"
                  ? "border-duck bg-duck-light text-duck"
                  : "border-card-border bg-cream text-ink-muted hover:border-ink-muted"
              }`}
            >
              <div className="text-base mb-0.5">🤖👤</div>
              <div>混合模式</div>
              <div className="text-[10px] font-normal mt-0.5">真人+AI补位</div>
            </button>
            <button
              onClick={() => setMode("pure")}
              className={`flex-1 px-3 py-2.5 rounded-xl border-2 text-sm font-medium transition-all ${
                mode === "pure"
                  ? "border-goose bg-goose-light text-goose"
                  : "border-card-border bg-cream text-ink-muted hover:border-ink-muted"
              }`}
            >
              <div className="text-base mb-0.5">👤👤</div>
              <div>纯真人</div>
              <div className="text-[10px] font-normal mt-0.5">需全员就位</div>
            </button>
          </div>
        </div>

        {/* Player count */}
        <label className="block mb-4">
          <div className="flex justify-between text-xs font-semibold text-ink-light">
            <span>玩家数量</span>
            <span className="text-duck font-bold">{playerCount} 人</span>
          </div>
          <input
            type="range" min={4} max={16} value={playerCount}
            onChange={(e) => setPlayerCount(parseInt(e.target.value))}
            className="mt-2 w-full accent-duck"
          />
          <div className="flex justify-between text-[10px] text-ink-muted">
            <span>4</span><span>16</span>
          </div>
        </label>

        {/* Faction ratios */}
        <div className="mb-4 space-y-3">
          <div>
            <div className="flex justify-between text-xs font-semibold">
              <span className="text-goose">🪿 鹅阵营</span>
              <span>{gooseRatio}% ({gooseCount}人)</span>
            </div>
            <input
              type="range" min={30} max={70} value={gooseRatio}
              onChange={(e) => setGooseRatio(parseInt(e.target.value))}
              className="w-full accent-goose mt-1"
            />
          </div>
          <div>
            <div className="flex justify-between text-xs font-semibold">
              <span className="text-duck">🦆 鸭阵营</span>
              <span>{duckRatio}% ({duckCount}人)</span>
            </div>
            <input
              type="range" min={10} max={50} value={duckRatio}
              onChange={(e) => setDuckRatio(parseInt(e.target.value))}
              className="w-full accent-duck mt-1"
            />
          </div>
          <div className="flex justify-between text-xs font-semibold text-neutral">
            <span>🦉 中立阵营</span>
            <span>{neutralRatio}% ({neutralCount}人)</span>
          </div>
        </div>

        {/* Preview bar */}
        <div className="flex h-3 rounded-full overflow-hidden mb-5">
          <div className="bg-goose" style={{ width: `${gooseRatio}%` }} />
          <div className="bg-duck" style={{ width: `${duckRatio}%` }} />
          <div className="bg-neutral" style={{ width: `${neutralRatio}%` }} />
        </div>

        {/* Actions */}
        <div className="flex gap-3">
          <button onClick={onClose} className="btn-secondary flex-1 text-sm">取消</button>
          <button
            onClick={() => onCreate({
              name: name || "AI 鹅鸭杀",
              playerCount,
              gooseRatio: gooseRatio / 100,
              duckRatio: duckRatio / 100,
              mode,
            })}
            disabled={isLoading}
            className="btn-primary flex-1 text-sm"
          >
            {isLoading ? "创建中..." : "创建房间"}
          </button>
        </div>
        </div>
      </div>
    </div>
  );
}
