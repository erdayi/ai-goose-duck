"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { useParams, useRouter } from "next/navigation";
import PlayerAvatar from "@/components/PlayerAvatar";
import PhaseIndicator from "@/components/PhaseIndicator";
import ActionLog from "@/components/ActionLog";
import DebatePanel from "@/components/DebatePanel";
import VotingPanel from "@/components/VotingPanel";
import GameResult from "@/components/GameResult";
import { type Player, type RoleActionResult, simulateActionPhase, simulateVote } from "@/lib/game-simulator";
import { chatComplete } from "@/lib/sse";
import { buildChatSystemPrompt, buildDebateMessage, buildVoteActionControl } from "@/lib/ai-prompts";
import { getAudioPlayer } from "@/lib/audio-player";
import { getVoiceProfile } from "@/lib/voice-profiles";
import { playSfx } from "@/lib/sound-effects";

interface GameData {
  id: string;
  name: string;
  mode: string;
  config: string;
  status: string;
  phase: string;
  round: number;
  hostUserId: string;
  inviteCode: string;
  winnerFaction?: string;
  summary?: string;
  players: Array<Player & {
    isBot: boolean;
    userId?: string;
    user?: { id: string; name: string; avatarUrl: string | null };
  }>;
  messages: Array<{
    id: string;
    senderId: string;
    round: number;
    phase: string;
    content: string;
    audioUrl?: string;
    sender: { name: string; faction: string };
  }>;
  actions: Array<{
    id: string;
    playerId: string;
    type: string;
    result: string;
    round: number;
    player: { name: string };
  }>;
}

type LocalMessage = {
  id: string; senderId: string; senderName: string; senderFaction?: string;
  senderAvatarUrl?: string; content: string; round: number; phase: string; audioUrl?: string;
};

type LocalAction = {
  id: string; playerId: string; playerName: string; type: string; result: string; round: number;
};

type LocalVote = {
  targetId: string | null; targetName: string | null; voterName: string;
};

interface CurrentUser {
  id: string;
  name: string | null;
  avatarUrl: string | null;
}

interface ScoreDelta {
  playerId: string;
  playerName: string;
  delta: number;
  breakdown?: Array<{ label: string; points: number }>;
}

interface GameStats {
  totalRounds: number;
  totalKills: number;
  totalTasks: number;
  taskCompletionRate: number;
}

function delay(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

export default function GamePage() {
  const params = useParams();
  const router = useRouter();
  const gameId = params.id as string;

  const [game, setGame] = useState<GameData | null>(null);
  const [currentUser, setCurrentUser] = useState<CurrentUser | null>(null);
  const [localPlayers, setLocalPlayers] = useState<Player[]>([]);
  const [localMessages, setLocalMessages] = useState<LocalMessage[]>([]);
  const [localActions, setLocalActions] = useState<LocalAction[]>([]);
  const [localVotes, setLocalVotes] = useState<LocalVote[]>([]);
  const [phase, setPhase] = useState("lobby");
  const [round, setRound] = useState(0);
  const [status, setStatus] = useState("waiting");
  const [winnerFaction, setWinnerFaction] = useState<string | undefined>();
  const [summary, setSummary] = useState<string | undefined>();
  const [autoRunning, setAutoRunning] = useState(false);
  const [aiStatus, setAiStatus] = useState("");
  const [loading, setLoading] = useState(true);
  const [joining, setJoining] = useState(false);
  const [playingAudioId, setPlayingAudioId] = useState<string | null>(null);
  const [scoreDeltas, setScoreDeltas] = useState<ScoreDelta[]>([]);
  const [gameStats, setGameStats] = useState<GameStats | undefined>();
  const [phaseOverlay, setPhaseOverlay] = useState<string | null>(null);
  const [showResult, setShowResult] = useState(true);
  const [abandoning, setAbandoning] = useState(false);

  const stopRef = useRef(false);
  const lobbyPollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  // Track role actions across rounds for AI context
  const roleActionsRef = useRef<RoleActionResult[]>([]);

  // Fetch current user
  useEffect(() => {
    fetch("/api/auth/me")
      .then((r) => r.json())
      .then((d) => { if (d.user) setCurrentUser(d.user); })
      .catch(() => {});
  }, []);

  // Stop audio and autoRun when leaving the page
  useEffect(() => {
    return () => {
      stopRef.current = true;
      getAudioPlayer().stop();
    };
  }, []);

  const fetchGame = useCallback(async () => {
    try {
      const res = await fetch(`/api/game/${gameId}`);
      const data = await res.json();
      if (data.game) {
        setGame(data.game);
        setLocalPlayers(data.game.players.map((p: GameData["players"][0]) => ({
          ...p,
          tasks: typeof p.tasks === "string" ? JSON.parse(p.tasks as unknown as string) : p.tasks,
          avatarUrl: p.user?.avatarUrl || undefined,
        })));
        setPhase(data.game.phase);
        setRound(data.game.round);
        setStatus(data.game.status);
        setWinnerFaction(data.game.winnerFaction || undefined);
        setSummary(data.game.summary || undefined);
        if (data.game.messages) {
          setLocalMessages(data.game.messages.map((m: GameData["messages"][0]) => ({
            id: m.id, senderId: m.senderId, senderName: m.sender.name,
            senderFaction: m.sender.faction, content: m.content, round: m.round,
            phase: m.phase, audioUrl: m.audioUrl,
          })));
        }
        if (data.game.actions) {
          setLocalActions(data.game.actions.map((a: GameData["actions"][0]) => ({
            id: a.id, playerId: a.playerId, playerName: a.player.name,
            type: a.type, result: a.result || "", round: a.round,
          })));
        }
        if (data.game.votes) {
          setLocalVotes(data.game.votes.map((v: { voter: { name: string }; target: { id: string; name: string } | null }) => ({
            voterName: v.voter.name,
            targetId: v.target?.id || null,
            targetName: v.target?.name || null,
          })));
        }
      }
    } catch { /* ignore */ }
    setLoading(false);
  }, [gameId]);

  useEffect(() => { fetchGame(); }, [fetchGame]);

  // Lobby polling: refresh game data every 3 seconds while in lobby phase
  useEffect(() => {
    if (phase === "lobby" && status === "waiting") {
      lobbyPollRef.current = setInterval(fetchGame, 3000);
    }
    return () => {
      if (lobbyPollRef.current) clearInterval(lobbyPollRef.current);
    };
  }, [phase, status, fetchGame]);

  const isHost = currentUser && game && game.hostUserId === currentUser.id;
  const hasJoined = currentUser && game?.players.some(
    (p) => p.userId === currentUser.id
  );

  async function handleJoin() {
    if (!currentUser) {
      window.location.href = `/api/auth/login?returnTo=/game/${gameId}`;
      return;
    }
    setJoining(true);
    try {
      await fetch("/api/game/join", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ gameId }),
      });
      await fetchGame();
    } catch { /* ignore */ }
    setJoining(false);
  }

  function checkLocalWin(players: Player[]): { winner: string; reason: string } | null {
    const alive = players.filter((p) => p.alive);
    const goose = alive.filter((p) => p.faction === "goose");
    const duck = alive.filter((p) => p.faction === "duck");
    if (duck.length === 0 && goose.length > 0) return { winner: "goose", reason: "所有鸭阵营成员已被淘汰，鹅阵营获胜！" };
    if (goose.length <= duck.length) return { winner: "duck", reason: "鹅阵营人数不足，鸭阵营获胜！" };
    if (alive.length === 0) return { winner: "draw", reason: "所有玩家均被淘汰，平局！" };
    const allGoose = players.filter((p) => p.faction === "goose");
    const allDone = allGoose.every((p) => p.tasks.every((t) => t.done));
    if (allDone && allGoose.length > 0) return { winner: "goose", reason: "鹅阵营完成了所有任务，鹅阵营获胜！" };
    return null;
  }

  // Show phase transition overlay
  async function showPhaseOverlay(text: string) {
    setPhaseOverlay(text);
    await delay(1500);
    setPhaseOverlay(null);
  }

  async function aiDebate(
    player: Player,
    currentRound: number,
    meetingReason: string,
    alivePlayers: Player[],
    recentActions: string[],
    prevMessages: Array<{ senderName: string; content: string }>
  ): Promise<string> {
    try {
      const systemPrompt = buildChatSystemPrompt(player, alivePlayers, roleActionsRef.current);
      const message = buildDebateMessage(player, currentRound, meetingReason, alivePlayers, recentActions, prevMessages);
      const content = await chatComplete(message, systemPrompt, { playerId: player.id, gameId });
      return content.replace(/^["']+|["']+$/g, "").trim();
    } catch (err) {
      console.error(`AI debate failed for ${player.name}:`, err);
      const fallbacks: Record<string, string[]> = {
        goose: ["我一直在做任务，大家仔细想想谁最可疑。", "我没什么好隐瞒的，任务进度大家都看得到。"],
        duck: ["我也是无辜的，别冤枉好人。", "大家冷静，不要被带节奏了。"],
        neutral: ["我不参与你们的争论。", "再观察一下吧。"],
      };
      const list = fallbacks[player.faction] || fallbacks.neutral;
      return list[Math.floor(Math.random() * list.length)];
    }
  }

  // Emotion preferences by faction
  const DUCK_EMOTIONS = ["calm", "serious", "angry", "surprised"];
  const GOOSE_EMOTIONS = ["happy", "excited", "gentle", "calm"];

  function getBotEmotion(player: Player): string {
    let hash = 0;
    for (let i = 0; i < player.name.length; i++) hash = ((hash << 5) - hash + player.name.charCodeAt(i)) | 0;
    const emotions = player.faction === "duck" ? DUCK_EMOTIONS : GOOSE_EMOTIONS;
    return emotions[Math.abs(hash) % emotions.length];
  }

  async function fetchTTS(text: string, playerId: string, emotion?: string): Promise<{ url: string; durationMs: number } | null> {
    try {
      const res = await fetch("/api/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, playerId, gameId, ...(emotion && { emotion }) }),
      });
      if (!res.ok) {
        // TTS is optional — silently skip on failure
        return null;
      }
      const data = await res.json();
      if (!data.url) return null;
      return data;
    } catch {
      return null;
    }
  }

  async function persistGameFinish(winner: string, reason: string) {
    try {
      await fetch(`/api/game/${gameId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "finished", phase: "result", winnerFaction: winner, summary: reason }),
      });
      const scoreRes = await fetch(`/api/game/${gameId}/score`, { method: "POST" });
      if (scoreRes.ok) {
        const scoreData = await scoreRes.json();
        setScoreDeltas(scoreData.scores || []);
        if (scoreData.stats) setGameStats(scoreData.stats);
      }
    } catch (err) {
      console.error("Failed to persist game finish:", err);
    }
  }

  async function aiVote(
    player: Player,
    alivePlayers: Player[],
    debateMessages: Array<{ senderName: string; content: string }>
  ): Promise<{ targetId: string | null; targetName: string | null }> {
    try {
      const { message, actionControl } = buildVoteActionControl(player, alivePlayers, debateMessages);
      const response = await fetch("/api/act", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message, actionControl, playerId: player.id, gameId }),
      });
      if (!response.ok) throw new Error("Act failed");

      const reader = response.body?.getReader();
      if (!reader) throw new Error("No body");
      const decoder = new TextDecoder();
      let full = "";
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        const chunk = decoder.decode(value, { stream: true });
        for (const line of chunk.split("\n")) {
          if (line.startsWith("data: ") && line.slice(6) !== "[DONE]") {
            try {
              const parsed = JSON.parse(line.slice(6));
              if (parsed.choices?.[0]?.delta?.content) full += parsed.choices[0].delta.content;
            } catch { /* skip */ }
          }
        }
      }

      let jsonStr = full.trim();
      const fenceMatch = jsonStr.match(/```(?:json)?\s*([\s\S]*?)```/);
      if (fenceMatch) jsonStr = fenceMatch[1].trim();

      const result = JSON.parse(jsonStr) as { target: string | null; reason: string };
      if (result.target) {
        const others = alivePlayers.filter((p) => p.id !== player.id && p.alive);
        const match = others.find((p) => p.name === result.target);
        if (match) return { targetId: match.id, targetName: match.name };
      }
      return { targetId: null, targetName: null };
    } catch (err) {
      console.error(`AI vote failed for ${player.name}, falling back:`, err);
      return simulateVote(player, alivePlayers);
    }
  }

  // ── Persistence helpers ──
  async function syncGameState(data: {
    round?: number; phase?: string;
    players?: Player[];
    actions?: Array<{ playerId: string; type: string; result: string; round: number }>;
  }) {
    try {
      await fetch(`/api/game/${gameId}/sync`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          round: data.round,
          phase: data.phase,
          players: data.players?.map((p) => ({
            id: p.id,
            alive: p.alive,
            tasks: JSON.stringify(p.tasks),
          })),
          actions: data.actions,
        }),
      });
    } catch { /* best-effort */ }
  }

  async function persistMessage(playerId: string, content: string, audioUrl?: string) {
    try {
      await fetch(`/api/game/${gameId}/debate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ playerId, content, phase: "debate", audioUrl }),
      });
    } catch { /* best-effort */ }
  }

  async function persistVote(voterId: string, targetId: string | null) {
    try {
      await fetch(`/api/game/${gameId}/vote`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ voterId, targetId }),
      });
    } catch { /* best-effort */ }
  }

  async function autoRun() {
    if (autoRunning) { stopRef.current = true; return; }
    stopRef.current = false;
    setAutoRunning(true);

    // Only start from lobby if game hasn't started yet
    if (status === "waiting" && phase === "lobby") {
      roleActionsRef.current = [];
      try {
        const res = await fetch(`/api/game/${gameId}/start`, { method: "POST" });
        const data = await res.json();
        if (!res.ok) {
          alert(data.error || "无法开始游戏");
          setAutoRunning(false);
          return;
        }
        await fetchGame();
      } catch {
        setAutoRunning(false);
        return;
      }
      setStatus("playing");
      setPhase("action");
      setRound(1);
      await delay(500);
    }

    // Re-read players after start (or on resume)
    const freshRes = await fetch(`/api/game/${gameId}`);
    const freshData = await freshRes.json();
    const freshGame = freshData.game;
    const players: Player[] = freshGame?.players?.map((p: GameData["players"][0]) => ({
      ...p,
      tasks: typeof p.tasks === "string" ? JSON.parse(p.tasks as unknown as string) : p.tasks,
      avatarUrl: p.user?.avatarUrl || undefined,
    })) || localPlayers;
    setLocalPlayers([...players]);

    // Resume from DB round (not hardcoded 1)
    let currentRound = freshGame?.round || round || 1;
    const audioPlayer = getAudioPlayer();

    while (!stopRef.current && currentRound <= 20) {
      // ── ACTION PHASE ──
      setPhase("action");
      setRound(currentRound);
      await syncGameState({ round: currentRound, phase: "action" });
      showPhaseOverlay(`⚔️ 第 ${currentRound} 轮 · 行动阶段`);
      setAiStatus("AI 智能体行动中...");
      playSfx("action_start");
      await delay(800);

      const actions = simulateActionPhase(players, currentRound);
      roleActionsRef.current = actions; // Store for AI context

      for (const action of actions) {
        if (stopRef.current) break;
        playSfx(action.type);
        setLocalActions((prev) => [...prev, { ...action, id: `a-${Date.now()}-${Math.random()}`, round: currentRound }]);
        setLocalPlayers([...players]);
        await delay(400);
      }

      // Persist player states + actions after action phase
      await syncGameState({
        players,
        actions: actions.map((a) => ({
          playerId: a.playerId,
          type: a.type,
          result: a.result,
          round: currentRound,
        })),
      });

      const actionWin = checkLocalWin(players);
      if (actionWin) {
        playSfx("victory");
        setWinnerFaction(actionWin.winner); setSummary(actionWin.reason);
        setStatus("finished"); setPhase("result"); setAiStatus("");
        await persistGameFinish(actionWin.winner, actionWin.reason);
        break;
      }

      // ── MEETING TRIGGER ──
      const hasKill = actions.some((a) => a.type === "kill");
      let meetingReason = "";
      if (hasKill) {
        meetingReason = "发现尸体！";
        setPhase("meeting");
        await syncGameState({ phase: "meeting" });
        playSfx("report");
        setLocalActions((prev) => [...prev, {
          id: `mt-${Date.now()}`, playerId: "", playerName: "系统",
          type: "report", result: "发现尸体！紧急开会！", round: currentRound,
        }]);
        await delay(1000);
      } else if (currentRound % 2 === 0) {
        meetingReason = "有人摇了铃！";
        setPhase("meeting");
        await syncGameState({ phase: "meeting" });
        playSfx("ring_bell");
        setLocalActions((prev) => [...prev, {
          id: `bl-${Date.now()}`, playerId: "", playerName: "系统",
          type: "ring_bell", result: "有人摇了铃！紧急开会！", round: currentRound,
        }]);
        await delay(1000);
      } else {
        currentRound++;
        continue;
      }

      // ── DEBATE PHASE ──
      setPhase("debate");
      await syncGameState({ phase: "debate" });
      showPhaseOverlay("💬 辩论开始");
      playSfx("debate_start");
      setAiStatus("AI 正在思考辩论话术...");
      await delay(500);

      const alivePlayers = players.filter((p) => p.alive);
      const recentActionTexts = actions.map((a) => a.result);
      const roundMessages: Array<{ senderName: string; content: string }> = [];

      // Pipeline: show message immediately when AI finishes, TTS + next AI in parallel
      let prefetchedContent: string | null = null;

      for (let pi = 0; pi < alivePlayers.length; pi++) {
        if (stopRef.current) break;
        const player = alivePlayers[pi];
        setAiStatus(`${player.name} 正在发言...`);

        // Use prefetched content if available, otherwise fetch now
        const content = prefetchedContent
          ?? await aiDebate(player, currentRound, meetingReason, alivePlayers, recentActionTexts, roundMessages);
        prefetchedContent = null;
        roundMessages.push({ senderName: player.name, content });

        // Show message IMMEDIATELY (don't wait for TTS)
        const msgId = `msg-${Date.now()}-${Math.random()}`;
        setLocalMessages((prev) => [...prev, {
          id: msgId,
          senderId: player.id, senderName: player.name,
          senderFaction: player.faction, senderAvatarUrl: player.avatarUrl,
          content, round: currentRound, phase: "debate",
        }]);

        // TTS + prefetch next player's AI debate in parallel
        const playerData = game!.players.find((gp) => gp.id === player.id);
        const isHuman = playerData && !playerData.isBot;
        const nextPlayer = pi < alivePlayers.length - 1 ? alivePlayers[pi + 1] : null;

        const ttsPromise = isHuman
          ? fetchTTS(content, player.id)
          : fetchTTS(content, player.id, getBotEmotion(player));

        // Start next player's AI thinking while waiting for current TTS
        const nextDebatePromise = nextPlayer && !stopRef.current
          ? aiDebate(nextPlayer, currentRound, meetingReason, alivePlayers, recentActionTexts, roundMessages)
          : null;

        const [ttsResult] = await Promise.all([
          ttsPromise,
          nextDebatePromise?.then((c) => { prefetchedContent = c; }).catch(() => {}),
        ]);

        // Update message with audio URL
        if (ttsResult?.url) {
          setLocalMessages((prev) => prev.map((m) =>
            m.id === msgId ? { ...m, audioUrl: ttsResult.url } : m
          ));
        }

        // Persist debate message to DB
        persistMessage(player.id, content, ttsResult?.url);

        // Play audio
        if (ttsResult?.url) {
          setPlayingAudioId(msgId);
          if (isHuman) {
            await audioPlayer.playAndWait(ttsResult.url, ttsResult.durationMs);
          } else {
            const profile = getVoiceProfile(player.name);
            await audioPlayer.playWithProfile(ttsResult.url, profile, ttsResult.durationMs);
          }
          setPlayingAudioId(null);
        } else {
          await delay(1500);
        }

        await delay(200);
      }

      // ── VOTING PHASE ──
      setPhase("voting");
      await syncGameState({ phase: "voting" });
      setLocalVotes([]);
      showPhaseOverlay("🗳️ 投票时间");
      playSfx("voting_start");
      setAiStatus("AI 正在投票...");
      await delay(500);

      const voteResults: LocalVote[] = [];
      for (const player of alivePlayers) {
        if (stopRef.current) break;
        setAiStatus(`${player.name} 正在投票...`);

        const vote = await aiVote(player, alivePlayers, roundMessages);
        playSfx("vote");
        voteResults.push({ ...vote, voterName: player.name });
        setLocalVotes([...voteResults]);
        // Persist vote to DB
        persistVote(player.id, vote.targetId);
        await delay(200);
      }

      // Tally
      const tally: Record<string, number> = {};
      for (const v of voteResults) {
        if (v.targetId) tally[v.targetId] = (tally[v.targetId] || 0) + 1;
      }
      let maxVotes = 0;
      let exiledId: string | null = null;
      let isTie = false;
      for (const [pid, count] of Object.entries(tally)) {
        if (count > maxVotes) { maxVotes = count; exiledId = pid; isTie = false; }
        else if (count === maxVotes) isTie = true;
      }

      await delay(1000);
      setAiStatus("");

      if (!isTie && exiledId) {
        const exiled = players.find((p) => p.id === exiledId);
        if (exiled) {
          playSfx("exiled");
          exiled.alive = false;
          setLocalPlayers([...players]);
          setLocalActions((prev) => [...prev, {
            id: `ex-${Date.now()}`, playerId: exiledId!,
            playerName: exiled.name, type: "exiled",
            result: `${exiled.name}（${exiled.faction === "goose" ? "鹅" : exiled.faction === "duck" ? "鸭" : "中立"} - ${exiled.role}）被投票放逐！`,
            round: currentRound,
          }]);
          // Persist exile
          await syncGameState({
            players,
            actions: [{
              playerId: exiledId!,
              type: "exiled",
              result: `${exiled.name}（${exiled.faction === "goose" ? "鹅" : exiled.faction === "duck" ? "鸭" : "中立"} - ${exiled.role}）被投票放逐`,
              round: currentRound,
            }],
          });
        }
      } else {
        setLocalActions((prev) => [...prev, {
          id: `tie-${Date.now()}`, playerId: "", playerName: "系统",
          type: "report", result: "平票！无人被放逐。", round: currentRound,
        }]);
      }

      await delay(800);

      const voteWin = checkLocalWin(players);
      if (voteWin) {
        playSfx("victory");
        setWinnerFaction(voteWin.winner); setSummary(voteWin.reason);
        setStatus("finished"); setPhase("result"); setAiStatus("");
        await persistGameFinish(voteWin.winner, voteWin.reason);
        break;
      }

      currentRound++;
    }

    setAutoRunning(false);
    setAiStatus("");
  }

  async function handleAbandon() {
    if (!confirm("确定要废弃这局游戏吗？游戏将以平局结束。")) return;
    setAbandoning(true);
    try {
      const res = await fetch(`/api/game/${gameId}/abandon`, { method: "POST" });
      if (res.ok) {
        setStatus("finished");
        setPhase("result");
        setWinnerFaction("draw");
        setSummary("游戏被房主中止");
        setShowResult(true);
      }
    } catch { /* ignore */ }
    setAbandoning(false);
  }

  function handleReplayAudio(audioUrl: string, msgId: string) {
    const audioPlayer = getAudioPlayer();
    setPlayingAudioId(msgId);
    audioPlayer.replay(audioUrl);
    setTimeout(() => setPlayingAudioId(null), 5000);
  }

  // ── LOADING STATE (skeleton) ──
  if (loading) {
    return (
      <div className="min-h-screen flex flex-col">
        <header className="sticky top-0 z-40 header-bar">
          <div className="max-w-6xl mx-auto px-4 h-14 flex items-center gap-2.5">
            <div className="shimmer-loading w-7 h-7 rounded-lg" />
            <div className="shimmer-loading w-24 h-4" />
          </div>
        </header>
        <div className="flex-1 max-w-6xl mx-auto w-full px-4 py-4">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-3 space-y-3">
              <div className="shimmer-loading h-16 rounded-2xl" />
              <div className="shimmer-loading h-16 rounded-2xl" />
              <div className="shimmer-loading h-16 rounded-2xl" />
            </div>
            <div className="lg:col-span-5 space-y-3">
              <div className="shimmer-loading h-40 rounded-2xl" />
              <div className="shimmer-loading h-20 rounded-2xl" />
            </div>
            <div className="lg:col-span-4">
              <div className="shimmer-loading h-60 rounded-2xl" />
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (!game) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <div className="text-4xl mb-3">😿</div>
          <p className="text-ink-muted text-sm">游戏不存在</p>
          <button onClick={() => router.push("/")} className="btn-secondary text-sm mt-4">返回大厅</button>
        </div>
      </div>
    );
  }

  // ── LOBBY PHASE ──
  if (phase === "lobby") {
    const config = JSON.parse(game.config as string) as { playerCount: number };
    const humanPlayers = game.players.filter((p: GameData["players"][0]) => !p.isBot);
    const shareUrl = typeof window !== "undefined" ? `${window.location.origin}/game/${gameId}` : "";
    const canStart = game.mode === "mixed" || humanPlayers.length >= config.playerCount;

    return (
      <div className="min-h-screen flex flex-col">
        <header className="sticky top-0 z-40 header-bar">
          <div className="max-w-4xl mx-auto px-4 h-14 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <button onClick={() => router.push("/")} className="text-ink-muted hover:text-duck transition-colors flex items-center gap-1 text-xs font-bold">
                <span>←</span>
              </button>
              <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-goose to-goose-dark flex items-center justify-center shadow-sm border-2 border-goose-dark/20">
                <span className="text-xs drop-shadow-sm">🪿</span>
              </div>
              <div className="flex flex-col -space-y-0.5">
                <span className="text-xs font-black text-ink tracking-tight leading-tight">AI鹅鸭杀</span>
                <span className="text-[7px] font-bold text-duck tracking-[0.15em] uppercase leading-tight">Agent vs Agent</span>
              </div>
              <span className="text-card-border/50 text-xs">·</span>
              <span className="text-sm font-black text-ink flex items-center gap-1.5">
                <span className="hover-wiggle">🏠</span>
                {game.name}
              </span>
            </div>
            <span className={`text-[10px] font-bold px-2.5 py-1 rounded-full border-2 ${
              game.mode === "pure" ? "text-goose bg-goose-light border-goose/20" : "text-duck bg-duck-light border-duck/20"
            }`}>
              {game.mode === "pure" ? "纯真人" : "混合"} 模式
            </span>
          </div>
        </header>

        <div className="flex-1 flex items-center justify-center px-4 py-8">
          <div className="game-card p-0 max-w-lg w-full animate-scale-in overflow-hidden">
            {/* Invite code banner */}
            <div className="invite-code text-center rounded-none border-x-0 border-t-0">
              <p className="text-[10px] text-ink-muted uppercase tracking-widest mb-2 font-semibold">邀请码</p>
              <div className="text-4xl font-bold text-duck tracking-[0.3em] font-mono mb-3">
                {game.inviteCode}
              </div>
              <div className="flex items-center gap-2 max-w-sm mx-auto">
                <input
                  readOnly
                  value={shareUrl}
                  className="flex-1 px-3 py-2 rounded-xl border-2 border-duck/20 bg-white/60 text-xs text-ink-light font-mono"
                />
                <button
                  onClick={() => navigator.clipboard.writeText(shareUrl)}
                  className="px-3 py-2 rounded-xl bg-white/80 border-2 border-duck/20 text-xs font-semibold text-duck hover:bg-white transition-colors"
                >
                  复制
                </button>
              </div>
            </div>

            <div className="p-6">
              <div className="mb-6">
                <div className="flex justify-between items-center mb-4">
                  <span className="text-xs font-bold text-ink-light flex items-center gap-1.5">
                    <span className="w-5 h-5 rounded-md bg-goose-light flex items-center justify-center text-[10px]">👥</span>
                    已加入玩家
                  </span>
                  <span className="text-xs font-bold text-duck bg-duck-light px-2 py-0.5 rounded-lg">
                    {humanPlayers.length} / {config.playerCount}
                  </span>
                </div>
                <div className="grid grid-cols-4 gap-3">
                  {humanPlayers.map((p: GameData["players"][0]) => (
                    <div key={p.id} className="player-slot flex flex-col items-center p-2 rounded-2xl bg-cream">
                      <PlayerAvatar name={p.name} faction="pending" alive={true} size="md" showName={false} avatarUrl={p.user?.avatarUrl || undefined} />
                      <span className="text-xs font-medium text-ink-light mt-1.5 truncate max-w-[60px]">{p.name}</span>
                      {p.userId === game.hostUserId && (
                        <span className="text-[10px] text-gold-dark font-bold bg-gold-light px-1.5 py-0.5 rounded-full mt-0.5">房主</span>
                      )}
                    </div>
                  ))}
                  {Array.from({ length: config.playerCount - humanPlayers.length }).map((_, i) => (
                    <div key={`empty-${i}`} className="flex flex-col items-center p-2 animate-fade-in" style={{ animationDelay: `${i * 100}ms` }}>
                      <div className="w-14 h-14 rounded-full border-3 border-dashed border-card-border flex items-center justify-center text-ink-muted text-lg bg-cream/50">
                        {game.mode === "mixed" ? "🤖" : "?"}
                      </div>
                      <span className="text-[10px] text-ink-muted mt-1.5">
                        {game.mode === "mixed" ? "AI补位" : "等待中"}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex flex-col gap-3">
                {!currentUser && (
                  <button onClick={handleJoin} className="btn-primary w-full text-sm py-3.5">
                    使用 SecondMe 登录并加入
                  </button>
                )}
                {currentUser && !hasJoined && (
                  <button onClick={handleJoin} disabled={joining} className="btn-primary w-full text-sm py-3.5">
                    {joining ? "加入中..." : "加入游戏"}
                  </button>
                )}
                {currentUser && hasJoined && !isHost && (
                  <div className="text-center py-3 bg-cream rounded-2xl">
                    <p className="text-sm text-ink-muted flex items-center justify-center gap-2">
                      <span className="animate-gentle-pulse">🕐</span>
                      等待房主开始游戏...
                    </p>
                  </div>
                )}
                {isHost && (
                  <button
                    onClick={autoRun}
                    disabled={!canStart}
                    className="btn-goose w-full text-sm py-3.5"
                  >
                    {canStart
                      ? `开始游戏 (${game.mode === "mixed" ? `AI补${config.playerCount - humanPlayers.length}人` : "全员就位"})`
                      : `等待玩家 (${humanPlayers.length}/${config.playerCount})`}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ── GAME PHASE ──
  const alivePlayers = localPlayers.filter((p) => p.alive);

  return (
    <div className="min-h-screen flex flex-col">
      {/* Phase transition overlay */}
      {phaseOverlay && (
        <div className="phase-overlay">
          <div className="phase-overlay-text">{phaseOverlay}</div>
        </div>
      )}

      {/* Header */}
      <header className="sticky top-0 z-40 header-bar">
        <div className="max-w-6xl mx-auto px-4 h-14 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button onClick={() => router.push("/")} className="text-ink-muted hover:text-duck transition-colors flex items-center gap-1 text-xs font-bold">
              <span>←</span>
            </button>
            <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-goose to-goose-dark flex items-center justify-center shadow-sm border-2 border-goose-dark/20">
              <span className="text-xs drop-shadow-sm">🪿</span>
            </div>
            <div className="flex flex-col -space-y-0.5">
              <span className="text-xs font-black text-ink tracking-tight leading-tight">AI鹅鸭杀</span>
              <span className="text-[7px] font-bold text-duck tracking-[0.15em] uppercase leading-tight">Agent vs Agent</span>
            </div>
            <span className="text-card-border/50 text-xs">·</span>
            <span className="text-sm font-black text-ink flex items-center gap-1.5">
              <span className="hover-wiggle">⚔️</span>
              {game.name}
            </span>
          </div>
          <div className="flex items-center gap-3">
            {aiStatus && (
              <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-gold-light/50 border border-gold/20">
                <span className="flex items-center gap-0.5">
                  <span className="sound-wave-bar" style={{ height: "8px", animationDelay: "0s" }} />
                  <span className="sound-wave-bar" style={{ height: "8px", animationDelay: "0.15s" }} />
                  <span className="sound-wave-bar" style={{ height: "8px", animationDelay: "0.3s" }} />
                </span>
                <p className="text-[11px] text-gold-dark font-bold">{aiStatus}</p>
              </div>
            )}
            {status === "finished" && !showResult && winnerFaction && (
              <button
                onClick={() => setShowResult(true)}
                className="flex items-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded-xl border-2 bg-gold-light text-gold-dark border-gold/20 transition-all duration-200"
              >
                🏆 查看结果
              </button>
            )}
            {isHost && status === "playing" && !autoRunning && (
              <button
                onClick={handleAbandon}
                disabled={abandoning}
                className="flex items-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded-xl border-2 bg-duck-pale text-duck-red border-duck-red/20 transition-all duration-200 disabled:opacity-50"
              >
                <span className="w-2 h-2 rounded-full shrink-0 bg-duck-red" />
                {abandoning ? "处理中..." : "废弃游戏"}
              </button>
            )}
            {isHost && status !== "finished" && (
              <button
                onClick={autoRun}
                className={`flex items-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded-xl border-2 transition-all duration-200 ${
                  autoRunning
                    ? "bg-duck-pale text-duck-red border-duck-red/20"
                    : "bg-goose-light text-goose border-goose/20"
                }`}
              >
                <span className={`w-2 h-2 rounded-full shrink-0 ${
                  autoRunning ? "bg-duck-red animate-gentle-pulse" : "bg-goose"
                }`} />
                {autoRunning ? "停止" : status === "playing" && !autoRunning ? "继续游戏" : "自动运行"}
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Phase progress bar */}
      <div className="sticky top-14 z-30 bg-card/80 backdrop-blur-sm border-b border-card-border">
        <div className="max-w-6xl mx-auto px-4 py-2">
          <PhaseIndicator currentPhase={phase} round={round} />
        </div>
      </div>

      {/* Result banner (when overlay is dismissed for replay) */}
      {status === "finished" && !showResult && winnerFaction && (
        <div className={`max-w-6xl mx-auto w-full px-4 pt-3`}>
          <div className={`flex items-center gap-3 px-4 py-2.5 rounded-2xl border-2 ${
            winnerFaction === "goose" ? "bg-goose-light border-goose/20" :
            winnerFaction === "duck" ? "bg-duck-light border-duck/20" :
            "bg-cream-dark border-card-border"
          }`}>
            <span className="text-lg">{winnerFaction === "goose" ? "🪿" : winnerFaction === "duck" ? "🦆" : "🤝"}</span>
            <span className="text-sm font-black text-ink">
              {winnerFaction === "goose" ? "鹅阵营" : winnerFaction === "duck" ? "鸭阵营" : "平局"}{winnerFaction !== "draw" ? "获胜" : ""}
            </span>
            <span className="text-xs text-ink-muted font-medium flex-1">{summary}</span>
            <span className="text-[10px] font-bold text-ink-muted bg-white/60 px-2 py-0.5 rounded-lg">📜 回放模式</span>
          </div>
        </div>
      )}

      {/* Main content */}
      <div className="flex-1 max-w-6xl mx-auto w-full px-4 py-3">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 h-[calc(100vh-9rem)]">
          {/* Left: Players + Task progress */}
          <div className="lg:col-span-3 flex flex-col gap-3 min-h-0">
            {/* Scrollable player list */}
            <div className="game-card-static p-3 flex-1 min-h-0 overflow-y-auto custom-scroll flex flex-col">
              <div className="section-header">
                <div className="icon-box bg-goose-light border-goose/20">👥</div>
                <h3 className="text-sm font-black text-ink">玩家</h3>
                <span className="ml-auto text-[10px] font-black text-goose bg-goose-light px-2.5 py-1 rounded-xl border-2 border-goose/20">
                  {alivePlayers.length}/{localPlayers.length}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-1.5 flex-1 content-start">
                {localPlayers.map((p) => {
                  const playerData = game.players.find((gp) => gp.id === p.id);
                  return (
                    <div key={p.id} className={`player-slot flex flex-col items-center p-2 rounded-xl ${p.alive ? "bg-cream" : "bg-gray-50"}`}>
                      <div className="relative">
                        <PlayerAvatar name={p.name} faction={p.faction} alive={p.alive} size="sm" showName={false} avatarUrl={p.avatarUrl} />
                        {p.alive && playerData?.isBot && (
                          <span className="absolute -bottom-0.5 -right-0.5 text-[8px] bg-white rounded-full w-4 h-4 flex items-center justify-center border border-card-border shadow-sm">🤖</span>
                        )}
                      </div>
                      <span className={`text-[11px] font-bold mt-1 truncate max-w-[60px] ${p.alive ? "text-ink-light" : "text-red-400 line-through"}`}>{p.name}</span>
                      <span className={`text-[9px] font-semibold px-1.5 py-px rounded-full ${
                        !p.alive ? "bg-red-50 text-red-400" :
                        p.faction === "goose" ? "bg-goose-light text-goose" :
                        p.faction === "duck" ? "bg-duck-light text-duck" :
                        p.faction === "neutral" ? "bg-neutral-light text-neutral" :
                        "bg-cream-dark text-ink-muted"
                      }`}>
                        {p.role}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
            {/* Task progress — fixed at bottom */}
            {status !== "finished" && (
              <div className="game-card-static p-4 shrink-0">
                <div className="flex items-center gap-1.5 mb-2.5">
                  <span className="text-base">🪿</span>
                  <span className="text-[10px] text-ink-muted uppercase tracking-wider font-black">鹅阵营任务</span>
                </div>
                {(() => {
                  const goose = localPlayers.filter((p) => p.faction === "goose");
                  const totalTasks = goose.reduce((s, p) => s + p.tasks.length, 0);
                  const doneTasks = goose.reduce((s, p) => s + p.tasks.filter((t) => t.done).length, 0);
                  const pct = totalTasks > 0 ? Math.round((doneTasks / totalTasks) * 100) : 0;
                  return (
                    <div>
                      <div className="flex justify-between text-xs mb-2">
                        <span className="text-goose font-black">{pct}%</span>
                        <span className="text-ink-muted font-bold">{doneTasks}/{totalTasks}</span>
                      </div>
                      <div className="progress-track">
                        <div className="progress-fill" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })()}
              </div>
            )}
          </div>

          {/* Center: Debate + Voting */}
          <div className="lg:col-span-5 flex flex-col gap-4 min-h-0">
            <div className="flex-1 min-h-0">
              <DebatePanel
                messages={localMessages.map((m) => ({ ...m, avatarUrl: m.senderAvatarUrl }))}
                isDebating={phase === "debate"}
                playingAudioId={playingAudioId}
                onReplayAudio={handleReplayAudio}
              />
            </div>
            {(phase === "voting" || localVotes.length > 0) && (
              <VotingPanel players={localPlayers} votes={localVotes} isVoting={phase === "voting"} />
            )}
          </div>

          {/* Right: Action log */}
          <div className="lg:col-span-4 min-h-0">
            <ActionLog actions={localActions} />
          </div>
        </div>
      </div>

      {status === "finished" && winnerFaction && showResult && (
        <GameResult
          winnerFaction={winnerFaction}
          summary={summary || ""}
          players={localPlayers}
          scoreDeltas={scoreDeltas}
          gameStats={gameStats}
          onClose={() => router.push("/")}
          onViewReplay={() => setShowResult(false)}
        />
      )}
    </div>
  );
}
