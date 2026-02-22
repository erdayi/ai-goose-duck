"use client";

import { useRef, useEffect } from "react";
import PlayerAvatar from "./PlayerAvatar";

interface Message {
  id: string;
  senderId: string;
  senderName: string;
  senderFaction?: string;
  avatarUrl?: string;
  content: string;
  round: number;
  phase: string;
  audioUrl?: string;
}

interface Props {
  messages: Message[];
  isDebating?: boolean;
  playingAudioId?: string | null;
  onReplayAudio?: (audioUrl: string, msgId: string) => void;
}

export default function DebatePanel({ messages, isDebating, playingAudioId, onReplayAudio }: Props) {
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  return (
    <div className="game-card-static p-4 flex flex-col h-full">
      <div className="section-header">
        <div className="icon-box bg-duck-light border-duck/20">💬</div>
        <h3 className="text-sm font-black text-ink">辩论会议</h3>
        {isDebating && (
          <span className="flex items-center gap-0.5 ml-1">
            <span className="sound-wave-bar" style={{ animationDelay: "0s" }} />
            <span className="sound-wave-bar" style={{ animationDelay: "0.15s" }} />
            <span className="sound-wave-bar" style={{ animationDelay: "0.3s" }} />
          </span>
        )}
        {messages.length > 0 && (
          <span className="ml-auto text-[10px] font-bold text-ink-muted bg-cream-dark px-2 py-0.5 rounded-lg">
            {messages.length} 条
          </span>
        )}
      </div>
      <div className="flex-1 overflow-y-auto custom-scroll space-y-3 min-h-0 pr-1">
        {messages.length === 0 && (
          <div className="flex flex-col items-center justify-center py-16 text-ink-muted">
            <div className="text-5xl mb-3 opacity-20 animate-float">💬</div>
            <p className="text-xs font-bold">等待开会...</p>
          </div>
        )}
        {messages.map((msg, i) => {
          const isPlaying = playingAudioId === msg.id;
          return (
            <div
              key={msg.id || i}
              className="flex items-start gap-2.5 animate-fade-up"
              style={{ animationDelay: `${Math.min(i * 50, 500)}ms` }}
            >
              <div className="shrink-0 mt-0.5">
                <PlayerAvatar
                  name={msg.senderName}
                  faction={msg.senderFaction || "unknown"}
                  alive={true}
                  size="sm"
                  showName={false}
                  avatarUrl={msg.avatarUrl}
                />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-1.5 mb-1">
                  <span className="text-xs font-black text-ink">{msg.senderName}</span>
                  {isPlaying && (
                    <span className="flex items-center gap-px">
                      <span className="sound-wave-bar" style={{ height: "8px", animationDelay: "0s" }} />
                      <span className="sound-wave-bar" style={{ height: "8px", animationDelay: "0.15s" }} />
                      <span className="sound-wave-bar" style={{ height: "8px", animationDelay: "0.3s" }} />
                    </span>
                  )}
                  {msg.audioUrl && !isPlaying && onReplayAudio && (
                    <button
                      onClick={() => onReplayAudio(msg.audioUrl!, msg.id)}
                      className="w-6 h-6 rounded-full bg-duck-light flex items-center justify-center text-[10px] text-duck border-2 border-duck/20 hover:scale-110 hover:bg-duck hover:text-white transition-all shadow-[0_1px_0_0_rgba(0,0,0,0.06)]"
                      title="重播语音"
                    >
                      ▶
                    </button>
                  )}
                </div>
                <div className={`chat-bubble text-sm leading-relaxed transition-all duration-300 ${isPlaying ? "active" : ""}`}>
                  <span className="text-ink-light">{msg.content}</span>
                </div>
              </div>
            </div>
          );
        })}
        <div ref={bottomRef} />
      </div>
    </div>
  );
}
