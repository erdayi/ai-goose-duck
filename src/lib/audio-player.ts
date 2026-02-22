import { type VoiceProfile, playProcessedAudio } from "./voice-profiles";

const MEDIA_ERROR_NAMES: Record<number, string> = {
  1: "MEDIA_ERR_ABORTED",
  2: "MEDIA_ERR_NETWORK",
  3: "MEDIA_ERR_DECODE",
  4: "MEDIA_ERR_SRC_NOT_SUPPORTED",
};

export class AudioPlayer {
  private audio: HTMLAudioElement | null = null;

  async playAndWait(url: string, durationMs: number): Promise<void> {
    return new Promise((resolve) => {
      try {
        this.stop();
        console.log("[AudioPlayer] Playing:", url, "duration:", durationMs);
        this.audio = new Audio(url);

        const timeout = setTimeout(() => {
          console.log("[AudioPlayer] Timeout reached, resolving");
          this.stop();
          resolve();
        }, durationMs + 3000);

        const cleanup = () => {
          clearTimeout(timeout);
          resolve();
        };

        this.audio.onended = () => {
          console.log("[AudioPlayer] Playback ended");
          cleanup();
        };

        this.audio.onerror = () => {
          const err = this.audio?.error;
          const code = err?.code ?? 0;
          console.error(
            `[AudioPlayer] Playback error: ${MEDIA_ERROR_NAMES[code] || "UNKNOWN"} (code=${code})`,
            err?.message || ""
          );
          cleanup();
        };

        this.audio.play().then(() => {
          console.log("[AudioPlayer] Play started successfully");
        }).catch((err) => {
          console.error("[AudioPlayer] Play rejected:", err.message);
          cleanup();
        });
      } catch (err) {
        console.error("[AudioPlayer] Error:", err);
        resolve();
      }
    });
  }

  async playWithProfile(url: string, profile: VoiceProfile, durationMs: number): Promise<void> {
    this.stop();
    console.log("[AudioPlayer] Playing with voice profile:", profile);
    return playProcessedAudio(url, profile, durationMs);
  }

  replay(url: string): void {
    try {
      this.stop();
      this.audio = new Audio(url);
      this.audio.onerror = () => {
        const err = this.audio?.error;
        const code = err?.code ?? 0;
        console.error(
          `[AudioPlayer] Replay error: ${MEDIA_ERROR_NAMES[code] || "UNKNOWN"} (code=${code})`,
          err?.message || ""
        );
      };
      this.audio.play().catch((err) => {
        console.error("[AudioPlayer] Replay failed:", err.message);
      });
    } catch {
      // ignore
    }
  }

  stop(): void {
    if (this.audio) {
      this.audio.pause();
      this.audio.removeAttribute("src");
      this.audio.load();
      this.audio = null;
    }
  }
}

// Singleton
let playerInstance: AudioPlayer | null = null;
export function getAudioPlayer(): AudioPlayer {
  if (!playerInstance) playerInstance = new AudioPlayer();
  return playerInstance;
}
