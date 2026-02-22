// 客户端 AI 提示词生成器（用于调用 SecondMe Chat/Act API）

import type { Player, RoleActionResult } from "./game-simulator";

const FACTION_NAMES: Record<string, string> = {
  goose: "鹅阵营（好人）",
  duck: "鸭阵营（坏人）",
  neutral: "中立阵营",
};

// 性格类型
const PERSONALITIES = [
  { tag: "攻击型", desc: "说话风格直接犀利，喜欢指名道姓质疑别人" },
  { tag: "分析型", desc: "冷静理性，善于逻辑推理，用证据说话" },
  { tag: "情绪型", desc: "容易激动，感性发言，善于煽动情绪" },
  { tag: "沉默型", desc: "话少但句句有分量，每次只说关键信息" },
];

function hashName(name: string): number {
  let h = 0;
  for (let i = 0; i < name.length; i++) {
    h = ((h << 5) - h + name.charCodeAt(i)) | 0;
  }
  return Math.abs(h);
}

export function getPersonality(name: string) {
  return PERSONALITIES[hashName(name) % PERSONALITIES.length];
}

// 生成角色能力上下文
function buildRoleContext(
  player: Player,
  allPlayers: Player[],
  roleActions?: RoleActionResult[]
): string {
  const lines: string[] = [];

  // 间谍：知道所有人阵营
  if (player.role === "间谍" && player.faction === "duck") {
    const factionList = allPlayers
      .filter((p) => p.alive)
      .map((p) => `${p.name}（${p.faction === "goose" ? "鹅" : p.faction === "duck" ? "鸭" : "中立"}）`)
      .join("、");
    lines.push(`【间谍情报】你知道所有人的阵营：${factionList}`);
  }

  // 警长：调查结果
  if (player.role === "警长" && roleActions) {
    const investigations = roleActions.filter(
      (a) => a.type === "investigate" && a.playerId === player.id && a.detail
    );
    if (investigations.length > 0) {
      lines.push(`【警长调查结果】${investigations.map((a) => a.detail).join("；")}`);
    }
  }

  // 侦探：上轮访问记录
  if (player.role === "侦探" && roleActions) {
    const visits = roleActions.filter((a) => a.type === "kill" || a.type === "investigate" || a.type === "sabotage");
    if (visits.length > 0) {
      const visitInfo = visits.map((a) => `${a.playerName} 访问了 ${a.targetName || "某人"}`).join("；");
      lines.push(`【侦探观察】你注意到上轮有以下行动：${visitInfo}`);
    }
  }

  // 任务进度
  if (player.faction === "goose") {
    const done = player.tasks.filter((t) => t.done).length;
    const total = player.tasks.length;
    lines.push(`【你的任务进度】${done}/${total}`);
  }

  // 本轮事件
  if (roleActions && roleActions.length > 0) {
    const publicEvents = roleActions
      .filter((a) => a.type === "kill" || a.type === "task")
      .map((a) => a.result);
    if (publicEvents.length > 0) {
      lines.push(`【本轮事件】${publicEvents.join("；")}`);
    }
  }

  return lines.length > 0 ? "\n" + lines.join("\n") : "";
}

// 生成辩论阶段的 Chat 系统提示词
export function buildChatSystemPrompt(
  player: Player,
  allPlayers?: Player[],
  roleActions?: RoleActionResult[]
): string {
  const personality = getPersonality(player.name);

  const factionGuide: Record<string, string> = {
    goose: `你是鹅阵营的「${player.role}」，你是好人。
- 你必须如实发言，分享你观察到的信息
- 质疑行为可疑的玩家，引导大家找出鸭阵营
- 绝不撒谎，不隐瞒关键信息
- 如果被质疑，用你的行动轨迹如实辩解`,
    duck: `你是鸭阵营的「${player.role}」，你是坏人，但必须伪装成好人。
- 你需要撒谎掩盖自己的身份，伪造行动轨迹
- 诬陷鹅阵营玩家，误导大家的投票方向
- 暗中保护你的鸭阵营队友，避免他们被放逐
- 绝不暴露自己是鸭阵营，话术要灵活多变`,
    neutral: `你是中立阵营的「${player.role}」，你有自己独立的胜利目标。
- 保持中立态度，不偏向任何阵营
- 不暴露自己的身份和任务
- 根据自身利益决定发言，可以适当划水`,
  };

  const roleContext = allPlayers ? buildRoleContext(player, allPlayers, roleActions) : "";

  return `你正在参与一场 AI 鹅鸭杀游戏。你扮演的角色名字叫「${player.name}」。

${factionGuide[player.faction] || factionGuide.neutral}

【你的性格特征】${personality.tag}：${personality.desc}
${roleContext}

【重要规则】
- 用中文发言，1-3句话，简洁有力
- 不要说"我是XX阵营"这类暴露身份的话
- 不要用引号包裹你的发言
- 直接说出你想表达的内容，像真人玩家一样自然交流
- 你可以质疑别人、为自己辩解、带节奏、或保持沉默
- 发言风格要符合你的性格特征（${personality.tag}）`;
}

// 生成辩论阶段发送给 Chat API 的消息
export function buildDebateMessage(
  player: Player,
  round: number,
  meetingReason: string,
  alivePlayers: Player[],
  recentActions: string[],
  previousMessages: Array<{ senderName: string; content: string }>
): string {
  const aliveNames = alivePlayers.filter((p) => p.alive).map((p) => p.name).join("、");
  const recent = recentActions.length > 0 ? `\n最近发生的事件：${recentActions.join("；")}` : "";
  const prev = previousMessages.length > 0
    ? `\n之前其他玩家的发言：\n${previousMessages.map((m) => `${m.senderName}：${m.content}`).join("\n")}`
    : "";

  return `【第${round}轮开会】开会原因：${meetingReason}
当前存活玩家：${aliveNames}${recent}${prev}

现在轮到你（${player.name}）发言，请说出你的看法：`;
}

// 生成投票阶段的 Act actionControl
export function buildVoteActionControl(
  player: Player,
  alivePlayers: Player[],
  debateMessages: Array<{ senderName: string; content: string }>
): { message: string; actionControl: string } {
  const others = alivePlayers.filter((p) => p.id !== player.id && p.alive);
  const options = others.map((p) => `"${p.name}"`).join(", ");

  const debateSummary = debateMessages.length > 0
    ? debateMessages.map((m) => `${m.senderName}：${m.content}`).join("\n")
    : "（无辩论记录）";

  const factionHint: Record<string, string> = {
    goose: "你是鹅阵营，应该投票给你认为最可疑的鸭阵营成员。",
    duck: "你是鸭阵营，应该投票给鹅阵营成员来保护你的队友。不要投给你的鸭阵营队友。",
    neutral: "你是中立阵营，根据你自身的利益来投票。",
  };

  const actionControl = `仅输出合法 JSON 对象，不要解释。
输出结构：{"target": string | null, "reason": string}
target 为要投票放逐的玩家名字（从以下选择：${options}），null 表示弃票。
reason 为投票理由（中文，15字以内）。
${factionHint[player.faction] || ""}`;

  const message = `你是「${player.name}」（${FACTION_NAMES[player.faction]}的${player.role}）。

辩论记录：
${debateSummary}

请根据辩论内容决定你的投票：`;

  return { message, actionControl };
}
