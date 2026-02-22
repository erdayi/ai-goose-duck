"use client";

const ANIMAL_EMOJIS = ["🐥", "🐣", "🐤", "🦆", "🪿", "🐔", "🦅", "🐧", "🦉", "🦜", "🐦", "🕊️", "🦚", "🦩", "🐓", "🐸", "🦊", "🐰", "🐻", "🐼"];

function getEmoji(name: string) {
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = ((hash << 5) - hash + name.charCodeAt(i)) | 0;
  return ANIMAL_EMOJIS[Math.abs(hash) % ANIMAL_EMOJIS.length];
}

interface Props {
  name: string;
  faction: string;
  alive: boolean;
  size?: "sm" | "md" | "lg";
  showName?: boolean;
  avatarUrl?: string;
}

export default function PlayerAvatar({ name, faction, alive, size = "md", showName = true, avatarUrl }: Props) {
  const sizeMap = {
    sm: {
      box: "w-10 h-10 text-lg", img: "w-10 h-10", border: "border-[2.5px]",
      shadow: "shadow-[0_2px_0_0_rgba(0,0,0,0.1)]",
      badge: "text-[7px] px-1 py-px -bottom-0.5 -right-0.5 min-w-[20px]",
    },
    md: {
      box: "w-14 h-14 text-2xl", img: "w-14 h-14", border: "border-3",
      shadow: "shadow-[0_3px_0_0_rgba(0,0,0,0.1)]",
      badge: "text-[8px] px-1.5 py-0.5 -bottom-1 -right-1 min-w-[24px]",
    },
    lg: {
      box: "w-20 h-20 text-4xl", img: "w-20 h-20", border: "border-4",
      shadow: "shadow-[0_4px_0_0_rgba(0,0,0,0.12)]",
      badge: "text-[9px] px-2 py-0.5 -bottom-1 -right-1 min-w-[28px]",
    },
  };
  const s = sizeMap[size];

  const borderColor = !alive
    ? "border-red-300"
    : faction === "goose" ? "border-goose" : faction === "duck" ? "border-duck" : faction === "neutral" ? "border-neutral" : "border-card-border";

  const bgColor = !alive
    ? "bg-gray-100"
    : faction === "goose" ? "bg-goose-pale" : faction === "duck" ? "bg-duck-pale" : faction === "neutral" ? "bg-neutral-pale" : "bg-cream";

  return (
    <div className="flex flex-col items-center gap-1">
      <div className="relative">
        {avatarUrl ? (
          <img
            src={`/api/proxy/image?url=${encodeURIComponent(avatarUrl)}`}
            alt={name}
            className={`${s.img} rounded-full ${s.border} ${borderColor} object-cover ${alive ? s.shadow : ""} transition-all duration-300 ${!alive ? "opacity-40 grayscale" : "hover:scale-110 hover-wiggle"}`}
          />
        ) : (
          <div className={`${s.box} rounded-full ${s.border} flex items-center justify-center ${borderColor} ${bgColor} ${alive ? s.shadow : ""} transition-all duration-300 ${!alive ? "opacity-40 grayscale" : "hover:scale-110 hover-wiggle"}`}>
            {getEmoji(name)}
          </div>
        )}
        {!alive && (
          <span className={`absolute ${s.badge} bg-red-500 text-white font-black rounded-full text-center leading-tight shadow-sm border-2 border-white`}>
            OUT
          </span>
        )}
      </div>
      {showName && (
        <span className={`text-xs font-bold truncate max-w-[64px] ${!alive ? "text-red-400 line-through" : "text-ink-light"}`}>
          {name}
        </span>
      )}
    </div>
  );
}
