import { prisma } from "./prisma";

// 阵营类型
export type Faction = "goose" | "duck" | "neutral";

// 角色配置
export const GOOSE_ROLES = ["普通鹅", "警长", "工程师", "侦探"];
export const DUCK_ROLES = ["普通鸭", "间谍", "刺客", "破坏者"];
export const NEUTRAL_ROLES = ["幸存者", "复仇者", "隐士"];

// AI 智能体名称池
const AI_NAMES = [
  "小白", "阿黄", "大灰", "花花", "点点",
  "豆豆", "球球", "团团", "圆圆", "乐乐",
  "欢欢", "美美", "甜甜", "萌萌", "皮皮",
  "闹闹", "憨憨", "呆呆", "聪聪", "壮壮",
];

export interface GameConfig {
  playerCount: number;
  gooseRatio: number; // 0.5 - 0.6
  duckRatio: number;  // 0.2 - 0.3
  neutralRatio: number; // 0.1 - 0.2
  killCooldown: number; // seconds
  sabotageCooldown: number;
  debateTime: number; // seconds per player
  voteTime: number; // seconds
}

export const DEFAULT_CONFIG: GameConfig = {
  playerCount: 8,
  gooseRatio: 0.5,
  duckRatio: 0.25,
  neutralRatio: 0.25,
  killCooldown: 60,
  sabotageCooldown: 40,
  debateTime: 30,
  voteTime: 60,
};

// 分配阵营和角色（带名称，用于旧模式兼容）
export function assignRoles(playerCount: number, config: GameConfig) {
  const assignments = assignFactionRoles(playerCount, config);
  const usedNames = new Set<string>();

  function pickName() {
    const available = AI_NAMES.filter((n) => !usedNames.has(n));
    const name = available[Math.floor(Math.random() * available.length)] || `AI-${usedNames.size + 1}`;
    usedNames.add(name);
    return name;
  }

  return assignments.map((a) => ({ ...a, name: pickName() }));
}

// 只分配阵营和角色（不分配名称，用于多人模式）
export function assignFactionRoles(playerCount: number, config: GameConfig): Array<{ faction: Faction; role: string }> {
  const gooseCount = Math.max(2, Math.round(playerCount * config.gooseRatio));
  const duckCount = Math.max(1, Math.round(playerCount * config.duckRatio));
  const neutralCount = Math.max(0, playerCount - gooseCount - duckCount);

  const assignments: Array<{ faction: Faction; role: string }> = [];

  for (let i = 0; i < gooseCount; i++) {
    const role = i === 0 ? "警长" : i < 2 ? GOOSE_ROLES[Math.floor(Math.random() * GOOSE_ROLES.length)] : "普通鹅";
    assignments.push({ faction: "goose", role });
  }

  for (let i = 0; i < duckCount; i++) {
    const role = i === 0 ? "间谍" : DUCK_ROLES[Math.floor(Math.random() * DUCK_ROLES.length)];
    assignments.push({ faction: "duck", role });
  }

  for (let i = 0; i < neutralCount; i++) {
    const role = NEUTRAL_ROLES[i % NEUTRAL_ROLES.length];
    assignments.push({ faction: "neutral", role });
  }

  return assignments.sort(() => Math.random() - 0.5);
}

// 生成 bot 填充数据（用于混合模式，填充空余位置）
export function generateBotSlots(
  count: number,
  existingNames: string[]
): Array<{ name: string; isBot: true }> {
  const usedNames = new Set(existingNames);
  const bots: Array<{ name: string; isBot: true }> = [];
  for (let i = 0; i < count; i++) {
    const available = AI_NAMES.filter((n) => !usedNames.has(n));
    const name = available[Math.floor(Math.random() * available.length)] || `AI-${usedNames.size + 1}`;
    usedNames.add(name);
    bots.push({ name, isBot: true });
  }
  return bots;
}

// 生成初始任务列表
export function generateTasks(role: string): string[] {
  const baseTasks = ["检查电路", "清理通道", "校准仪器", "整理仓库", "修复管道"];
  const count = role === "工程师" ? 4 : role === "普通鹅" ? 3 : 2;
  const shuffled = baseTasks.sort(() => Math.random() - 0.5);
  return shuffled.slice(0, count);
}

// 检查胜负条件
export async function checkWinCondition(gameId: string): Promise<{ winner: Faction | "draw" | null; reason: string } | null> {
  const players = await prisma.gamePlayer.findMany({
    where: { gameId },
  });

  const alive = players.filter((p) => p.alive);
  const aliveGoose = alive.filter((p) => p.faction === "goose");
  const aliveDuck = alive.filter((p) => p.faction === "duck");
  const aliveNeutral = alive.filter((p) => p.faction === "neutral");

  // 鸭阵营全部被淘汰 → 鹅胜利
  if (aliveDuck.length === 0 && aliveGoose.length > 0) {
    return { winner: "goose", reason: "所有鸭阵营成员已被淘汰，鹅阵营获胜！" };
  }

  // 鹅阵营人数 <= 鸭阵营 → 鸭胜利
  if (aliveGoose.length <= aliveDuck.length) {
    return { winner: "duck", reason: "鹅阵营人数不足，鸭阵营获胜！" };
  }

  // 所有人被淘汰
  if (alive.length === 0) {
    return { winner: "draw", reason: "所有玩家均被淘汰，平局！" };
  }

  // 检查中立阵营胜利条件
  for (const neutral of aliveNeutral) {
    if (neutral.role === "幸存者" && alive.length <= 2) {
      return { winner: "neutral", reason: `${neutral.name}（幸存者）成功存活到最后！` };
    }
  }

  // 检查任务完成度（鹅全部完成任务）
  const goosePlayers = players.filter((p) => p.faction === "goose");
  const allTasksDone = goosePlayers.every((p) => {
    const tasks = JSON.parse(p.tasks) as Array<{ name: string; done: boolean }>;
    return tasks.every((t) => t.done);
  });

  if (allTasksDone && goosePlayers.length > 0) {
    return { winner: "goose", reason: "鹅阵营完成了所有任务，鹅阵营获胜！" };
  }

  return null;
}

// 获取投票结果
export async function tallyVotes(gameId: string, round: number) {
  const votes = await prisma.vote.findMany({
    where: { gameId, round },
    include: { voter: true, target: true },
  });

  const tally = new Map<string, number>();
  let abstainCount = 0;

  for (const vote of votes) {
    if (vote.targetId) {
      tally.set(vote.targetId, (tally.get(vote.targetId) || 0) + 1);
    } else {
      abstainCount++;
    }
  }

  // 找到最高票数
  let maxVotes = 0;
  let exiledId: string | null = null;
  let isTie = false;

  for (const [playerId, count] of tally) {
    if (count > maxVotes) {
      maxVotes = count;
      exiledId = playerId;
      isTie = false;
    } else if (count === maxVotes) {
      isTie = true;
    }
  }

  return {
    votes,
    tally: Object.fromEntries(tally),
    abstainCount,
    exiledId: isTie ? null : exiledId,
    isTie,
    maxVotes,
  };
}

// 生成 AI 辩论话术的 prompt
export function buildDebatePrompt(
  player: { name: string; faction: string; role: string; alive: boolean },
  context: {
    round: number;
    meetingReason: string;
    alivePlayers: Array<{ name: string; alive: boolean }>;
    recentActions: string[];
    previousMessages: string[];
  }
) {
  const factionPrompts: Record<string, string> = {
    goose: `你是鹅阵营的${player.role}。你必须如实发言，分享你观察到的信息，质疑可疑的玩家。不要撒谎。你的目标是找出所有鸭阵营成员并投票放逐他们。`,
    duck: `你是鸭阵营的${player.role}。你需要撒谎掩盖自己的身份，伪造行动轨迹，诬陷鹅阵营玩家，误导大家的投票。保护你的队友。绝不暴露自己是鸭阵营。`,
    neutral: `你是中立阵营的${player.role}。你不属于鹅或鸭阵营，有自己的独立目标。保持中立态度，不要暴露自己的身份。根据自身利益决定发言内容。`,
  };

  return `你正在玩AI鹅鸭杀游戏。你的名字是"${player.name}"。
${factionPrompts[player.faction]}

当前是第${context.round}轮，开会原因：${context.meetingReason}。
存活玩家：${context.alivePlayers.filter((p) => p.alive).map((p) => p.name).join("、")}。
${context.recentActions.length > 0 ? `最近发生的事件：${context.recentActions.join("；")}` : ""}
${context.previousMessages.length > 0 ? `之前的发言：\n${context.previousMessages.join("\n")}` : ""}

请用中文发言，1-3句话，简洁有力，贴合你的身份和策略。不要暴露你的真实身份（阵营和角色）。`;
}

// 生成 AI 投票决策的 actionControl
export function buildVoteActionControl(
  player: { name: string; faction: string; role: string },
  alivePlayers: Array<{ id: string; name: string }>,
  debateMessages: string[]
) {
  const playerOptions = alivePlayers
    .filter((p) => p.name !== player.name)
    .map((p) => `"${p.id}"`)
    .join(" | ");

  return `仅输出合法 JSON 对象，不要解释。
输出结构：{"targetId": ${playerOptions} | null, "reason": string}。
targetId 为要投票放逐的玩家ID，null 表示弃票。reason 为投票理由（中文，10字以内）。
你是${player.name}，${player.faction === "goose" ? "鹅阵营" : player.faction === "duck" ? "鸭阵营" : "中立阵营"}的${player.role}。
根据辩论内容决定投票：
${debateMessages.join("\n")}
${player.faction === "goose" ? "投票给你认为最可疑的鸭阵营成员。" : ""}
${player.faction === "duck" ? "投票给鹅阵营成员，保护你的队友。" : ""}
${player.faction === "neutral" ? "根据自身利益投票。" : ""}`;
}
