// 游戏模拟器 - 在客户端驱动一局完整的AI鹅鸭杀游戏

export interface Player {
  id: string;
  name: string;
  faction: string;
  role: string;
  alive: boolean;
  tasks: Array<{ name: string; done: boolean }>;
  position: string;
  avatarUrl?: string;
  cooldown?: boolean;
}

export interface RoleActionResult {
  type: string;
  playerId: string;
  playerName: string;
  target?: string;
  targetName?: string;
  result: string;
  detail?: string; // 用于注入 AI prompt 的额外信息
}

export interface GameState {
  id: string;
  status: string;
  phase: string;
  round: number;
  players: Player[];
  messages: Array<{
    id: string;
    senderId: string;
    senderName: string;
    content: string;
    round: number;
    phase: string;
  }>;
  actions: Array<{
    id: string;
    playerId: string;
    playerName: string;
    type: string;
    result: string;
    round: number;
  }>;
  winnerFaction?: string;
  summary?: string;
}

export type GameEvent =
  | { type: "phase_change"; phase: string; round: number }
  | { type: "action"; playerName: string; actionType: string; result: string }
  | { type: "message"; playerName: string; content: string; faction?: string }
  | { type: "vote_result"; exiledName?: string; exiledFaction?: string; exiledRole?: string; isTie: boolean }
  | { type: "game_over"; winner: string; reason: string };

// 模拟AI自主行动阶段（带角色能力）
export function simulateActionPhase(players: Player[], round: number = 1): RoleActionResult[] {
  const actions: RoleActionResult[] = [];
  const alive = players.filter((p) => p.alive);
  let killHappened = false;

  // 重置上轮冷却
  for (const p of alive) {
    if (p.cooldown) p.cooldown = false;
  }

  // ── 鹅阵营行动 ──
  for (const player of alive.filter((p) => p.faction === "goose")) {
    switch (player.role) {
      case "警长": {
        // 调查1人，70%概率正确
        const targets = alive.filter((p) => p.id !== player.id);
        if (targets.length > 0) {
          const target = targets[Math.floor(Math.random() * targets.length)];
          const correct = Math.random() < 0.7;
          const reportedFaction = correct ? target.faction : (target.faction === "goose" ? "duck" : "goose");
          const resultText = `${player.name}（警长）暗中调查了 ${target.name}`;
          actions.push({
            type: "investigate",
            playerId: player.id,
            playerName: player.name,
            target: target.id,
            targetName: target.name,
            result: resultText,
            detail: `调查结果：${target.name} 看起来像是${reportedFaction === "goose" ? "鹅阵营" : "鸭阵营"}（${correct ? "正确" : "误判"}）`,
          });
        }
        // 警长也做1个任务
        const undone = player.tasks.find((t) => !t.done);
        if (undone) {
          undone.done = true;
          actions.push({
            type: "task",
            playerId: player.id,
            playerName: player.name,
            result: `${player.name} 完成了任务「${undone.name}」`,
          });
        }
        break;
      }
      case "工程师": {
        // 完成2个任务
        for (let i = 0; i < 2; i++) {
          const undone = player.tasks.find((t) => !t.done);
          if (undone) {
            undone.done = true;
            actions.push({
              type: "task",
              playerId: player.id,
              playerName: player.name,
              result: `${player.name}（工程师）完成了任务「${undone.name}」`,
            });
          }
        }
        break;
      }
      case "侦探": {
        // 侦探能看到上轮谁访问了谁（在 prompt 中处理），正常做任务
        const undone = player.tasks.find((t) => !t.done);
        if (undone) {
          undone.done = true;
          actions.push({
            type: "task",
            playerId: player.id,
            playerName: player.name,
            result: `${player.name} 完成了任务「${undone.name}」`,
          });
        }
        break;
      }
      default: {
        // 普通鹅：做1个任务
        const undone = player.tasks.find((t) => !t.done);
        if (undone) {
          undone.done = true;
          actions.push({
            type: "task",
            playerId: player.id,
            playerName: player.name,
            result: `${player.name} 完成了任务「${undone.name}」`,
          });
        }
        break;
      }
    }
  }

  // ── 鸭阵营行动 ──
  for (const player of alive.filter((p) => p.faction === "duck")) {
    if (killHappened) break; // 每轮最多1次击杀

    const baseKillChance = (() => {
      switch (player.role) {
        case "刺客": return 0.50;
        case "间谍": return 0.20;
        case "破坏者": return 0.20;
        default: return 0.30; // 普通鸭
      }
    })();

    // 击杀概率随轮次微增
    const killChance = Math.min(baseKillChance + round * 0.03, 0.5);

    // 破坏者特殊能力：40%概率回退1个鹅的已完成任务
    if (player.role === "破坏者") {
      if (Math.random() < 0.4) {
        const gooseWithDone = alive.filter((p) => p.faction === "goose" && p.tasks.some((t) => t.done));
        if (gooseWithDone.length > 0) {
          const target = gooseWithDone[Math.floor(Math.random() * gooseWithDone.length)];
          const doneTask = target.tasks.filter((t) => t.done);
          if (doneTask.length > 0) {
            const taskToUndo = doneTask[Math.floor(Math.random() * doneTask.length)];
            taskToUndo.done = false;
            actions.push({
              type: "sabotage",
              playerId: player.id,
              playerName: player.name,
              target: target.id,
              targetName: target.name,
              result: `${player.name}（破坏者）暗中破坏了 ${target.name} 的任务「${taskToUndo.name}」`,
              detail: `破坏成功：${target.name} 的任务「${taskToUndo.name}」被回退`,
            });
          }
        }
      }
    }

    // 间谍知道所有人阵营（注入 prompt），不在这里处理，只做击杀判定
    if (Math.random() < killChance) {
      const gooseTargets = alive.filter(
        (p) => p.faction === "goose" && p.id !== player.id
      );
      if (gooseTargets.length > 0) {
        const target = gooseTargets[Math.floor(Math.random() * gooseTargets.length)];
        target.alive = false;
        player.cooldown = true;
        killHappened = true;
        actions.push({
          type: "kill",
          playerId: player.id,
          playerName: player.name,
          target: target.id,
          targetName: target.name,
          result: `${player.name} 在暗处刀杀了 ${target.name}！`,
        });
      }
    }
  }

  return actions;
}

// 生成模拟辩论话术（本地生成，不调用API时使用）
export function generateLocalDebate(
  player: Player,
  round: number,
  recentActions: string[],
  alivePlayers: Player[]
): string {
  const templates: Record<string, string[]> = {
    goose: [
      `我刚才一直在做任务，没有看到任何可疑行为。`,
      `我觉得{suspect}有点可疑，刚才看到ta在隐蔽区域徘徊。`,
      `大家冷静分析一下，谁刚才的行动轨迹最不正常？`,
      `我可以证明我的清白，我已经完成了好几个任务了。`,
      `{suspect}说的话漏洞百出，我建议大家投ta。`,
      `我注意到{suspect}一直在跟踪别人，这很不正常。`,
      `有人能证明我当时在做任务吗？我需要自证清白。`,
      `从时间线来看，{suspect}有很大的作案嫌疑。`,
      `我们不能浪费投票机会，这轮必须投出一个鸭。`,
      `{suspect}之前的发言跟现在矛盾了，大家注意。`,
      `我完成了很多任务，大家可以看进度条验证。`,
      `冷静分析一下，谁到现在都没做什么任务？`,
      `我觉得凶手就在那几个一直沉默的人里面。`,
      `{suspect}解释一下你刚才在哪里？`,
      `别慌，按逻辑推理，排除不可能的就能找到鸭。`,
    ],
    duck: [
      `我也是无辜的，刚才一直在做任务呢。`,
      `我觉得{suspect}比我更可疑，大家别被带节奏了。`,
      `别看我，我什么都没做，倒是{suspect}一直在角落里鬼鬼祟祟的。`,
      `冤枉啊！我真的是好人，你们投错了就输了！`,
      `大家理性一点，不要随便投人，先看看有没有更明确的证据。`,
      `我刚从那边做完任务回来，怎么可能是我？`,
      `{suspect}别再甩锅了，大家看看谁最心虚。`,
      `我可以作证，刚才看到{suspect}在可疑区域出现。`,
      `我建议大家把注意力放在{suspect}身上，ta的行为最反常。`,
      `别被表面迷惑了，真正的鸭会装得很无辜。`,
      `我任务进度很高，大家查验就知道了。`,
      `这轮我建议跳过投票，信息还不够充分。`,
      `{suspect}老是指控别人，是不是在转移注意力？`,
      `我一直跟着大部队走，不可能有机会杀人。`,
      `{suspect}的说辞跟上轮完全不一样，非常可疑。`,
    ],
    neutral: [
      `我不参与你们的争论，各有各的道理。`,
      `我觉得还是再观察一下比较好，现在信息不够。`,
      `两边说的都有道理，我选择跳过这次投票。`,
    ],
    // 角色专属模板
    sheriff: [
      `我有一些调查信息，{suspect}非常可疑。`,
      `根据我掌握的线索，大家应该重点关注{suspect}。`,
      `我的情报显示某些人不太对劲，但我不能全说。`,
    ],
    spy: [
      `我觉得大家都是好人啊，不要互相怀疑了。`,
      `{suspect}这么急着投人，是不是想趁乱浑水摸鱼？`,
      `我建议保守一点，这轮先别投了。`,
    ],
  };

  // 根据角色选择专属模板或通用模板
  let pool: string[];
  if (player.role === "警长" && Math.random() < 0.3) {
    pool = templates.sheriff;
  } else if (player.role === "间谍" && Math.random() < 0.3) {
    pool = templates.spy;
  } else {
    pool = templates[player.faction] || templates.neutral;
  }

  let text = pool[Math.floor(Math.random() * pool.length)];

  // 替换嫌疑人名
  const suspects = alivePlayers.filter((p) => p.id !== player.id && p.alive);
  if (suspects.length > 0) {
    const suspect = suspects[Math.floor(Math.random() * suspects.length)];
    text = text.replace(/\{suspect\}/g, suspect.name);
  }

  return text;
}

// 模拟投票（优化：根据辩论被指控次数决定投票目标）
export function simulateVote(
  player: Player,
  alivePlayers: Player[],
  debateMessages?: Array<{ senderName: string; content: string }>
): { targetId: string | null; targetName: string | null } {
  const others = alivePlayers.filter((p) => p.id !== player.id && p.alive);
  if (others.length === 0) return { targetId: null, targetName: null };

  // 弃票概率
  if (Math.random() < 0.1) return { targetId: null, targetName: null };

  // 根据辩论被提及次数投票（如有辩论记录）
  if (debateMessages && debateMessages.length > 0) {
    const mentionCount: Record<string, number> = {};
    for (const msg of debateMessages) {
      if (msg.senderName === player.name) continue;
      for (const other of others) {
        if (msg.content.includes(other.name)) {
          mentionCount[other.id] = (mentionCount[other.id] || 0) + 1;
        }
      }
    }

    // 如果有被指控最多的人，优先投
    const entries = Object.entries(mentionCount);
    if (entries.length > 0 && Math.random() < 0.5) {
      entries.sort((a, b) => b[1] - a[1]);
      const topId = entries[0][0];
      const target = others.find((p) => p.id === topId);
      if (target) return { targetId: target.id, targetName: target.name };
    }
  }

  if (player.faction === "goose") {
    // 鹅优先投鸭
    const ducks = others.filter((p) => p.faction === "duck");
    if (ducks.length > 0 && Math.random() < 0.4) {
      const target = ducks[Math.floor(Math.random() * ducks.length)];
      return { targetId: target.id, targetName: target.name };
    }
  } else if (player.faction === "duck") {
    // 鸭投鹅
    const geese = others.filter((p) => p.faction === "goose");
    if (geese.length > 0) {
      const target = geese[Math.floor(Math.random() * geese.length)];
      return { targetId: target.id, targetName: target.name };
    }
  }

  // 随机投
  const target = others[Math.floor(Math.random() * others.length)];
  return { targetId: target.id, targetName: target.name };
}
