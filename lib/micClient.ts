// lib/micClient.ts
export type MicClientOptions = {
  wsUrl?: string; // Nếu muốn gửi qua WebSocket thật
  onChunk?: (payload: {
    type: string;
    seq: number;
    sr: number;
    pcm16_b64: string;
  }) => void;
};

export class MicClient {
  private audioContext: AudioContext | null = null;
  private workletNode: AudioWorkletNode | null = null;
  private seq = 0;
  private ws: WebSocket | null = null;
  private opts: MicClientOptions;
  private running = false;

  constructor(opts: MicClientOptions) {
    this.opts = opts;
  }

  async start() {
    if (this.running) return;
    this.running = true;

    // Yêu cầu quyền truy cập mic
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });

    // Tạo AudioContext
    this.audioContext = new AudioContext({ sampleRate: 16000 });

    // Load worklet processor từ file public/micProcessor.js
    await this.audioContext.audioWorklet.addModule("/micProcessor.js");

    // Tạo AudioWorkletNode
    this.workletNode = new AudioWorkletNode(
      this.audioContext,
      "mic-processor"
    );

    // Lắng nghe dữ liệu audio từ processor
    this.workletNode.port.onmessage = (event) => {
      const float32Chunk = event.data as Float32Array;
      const pcm16 = this.floatTo16BitPCM(float32Chunk);
      const b64 = this.base64Encode(pcm16);

      const payload = {
        type: "audio",
        seq: this.seq++,
        sr: 16000,
        pcm16_b64: b64,
      };

      // Gửi qua WS nếu có
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        this.ws.send(JSON.stringify(payload));
      }

      // Callback ra ngoài
      if (this.opts.onChunk) {
        this.opts.onChunk(payload);
      }
    };

    // Kết nối mic stream → worklet
    const source = this.audioContext.createMediaStreamSource(stream);
    source.connect(this.workletNode);

    // Mở WS nếu có url
    if (this.opts.wsUrl) {
      this.ws = new WebSocket(this.opts.wsUrl);
    }
  }

  stop() {
    this.running = false;
    this.workletNode?.disconnect();
    this.workletNode = null;
    if (this.audioContext) {
      this.audioContext.close();
      this.audioContext = null;
    }
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
  }

  private floatTo16BitPCM(float32Array: Float32Array): Int16Array {
    const buffer = new Int16Array(float32Array.length);
    for (let i = 0; i < float32Array.length; i++) {
      let s = Math.max(-1, Math.min(1, float32Array[i]));
      buffer[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
    }
    return buffer;
  }

  private base64Encode(int16Array: Int16Array): string {
    let binary = "";
    const bytes = new Uint8Array(int16Array.buffer);
    const chunkSize = 0x8000;
    for (let i = 0; i < bytes.length; i += chunkSize) {
      binary += String.fromCharCode.apply(
        null,
        bytes.subarray(i, i + chunkSize) as any
      );
    }
    return btoa(binary);
  }
}
