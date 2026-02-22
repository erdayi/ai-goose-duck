// 语音音色差异化处理 - 使用 Web Audio API 后处理实现不同 bot 声音

export interface VoiceProfile {
  playbackRate: number;   // 0.88 ~ 1.15
  detune: number;         // -200 ~ +300 cents
  filterFreq: number;     // 2500 ~ 7000 Hz (低通滤波)
  gainBoost: number;      // 0.85 ~ 1.15
}

function hashName(name: string): number {
  let h = 0;
  for (let i = 0; i < name.length; i++) {
    h = ((h << 5) - h + name.charCodeAt(i)) | 0;
  }
  return Math.abs(h);
}

// 根据名字生成固定的音色配置
export function getVoiceProfile(name: string): VoiceProfile {
  const h = hashName(name);
  return {
    playbackRate: 0.88 + (h % 270) / 1000,         // 0.88 ~ 1.15
    detune: -200 + (h % 500),                       // -200 ~ +300
    filterFreq: 2500 + ((h >> 8) % 4500),           // 2500 ~ 7000
    gainBoost: 0.85 + ((h >> 16) % 300) / 1000,     // 0.85 ~ 1.15
  };
}

// 使用 Web Audio API 处理音频并播放
export async function playProcessedAudio(
  url: string,
  profile: VoiceProfile,
  durationMs: number
): Promise<void> {
  return new Promise(async (resolve) => {
    try {
      const response = await fetch(url);
      const arrayBuffer = await response.arrayBuffer();

      const audioCtx = new AudioContext();
      const audioBuffer = await audioCtx.decodeAudioData(arrayBuffer);

      // 创建离线上下文以应用效果
      const offlineCtx = new OfflineAudioContext(
        audioBuffer.numberOfChannels,
        Math.ceil(audioBuffer.length / profile.playbackRate),
        audioBuffer.sampleRate
      );

      const source = offlineCtx.createBufferSource();
      source.buffer = audioBuffer;
      source.playbackRate.value = profile.playbackRate;
      source.detune.value = profile.detune;

      // 低通滤波器 - 改变音色明暗
      const filter = offlineCtx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = profile.filterFreq;
      filter.Q.value = 0.7;

      // 音量调节
      const gain = offlineCtx.createGain();
      gain.gain.value = profile.gainBoost;

      // 链式连接
      source.connect(filter);
      filter.connect(gain);
      gain.connect(offlineCtx.destination);

      source.start(0);
      const renderedBuffer = await offlineCtx.startRendering();

      // 播放处理后的音频
      const playCtx = new AudioContext();
      const playSource = playCtx.createBufferSource();
      playSource.buffer = renderedBuffer;
      playSource.connect(playCtx.destination);

      const timeout = setTimeout(() => {
        playSource.stop();
        playCtx.close();
        resolve();
      }, durationMs + 3000);

      playSource.onended = () => {
        clearTimeout(timeout);
        playCtx.close();
        resolve();
      };

      playSource.start(0);
    } catch (err) {
      console.error("[VoiceProfile] Processing failed, skipping:", err);
      resolve();
    }
  });
}
