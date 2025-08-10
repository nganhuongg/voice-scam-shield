class MicProcessor extends AudioWorkletProcessor {
  process(inputs) {
    const input = inputs[0];
    if (input && input[0]) {
      // Gửi chunk Float32Array ra main thread
      this.port.postMessage(input[0]);
    }
    return true; // keep alive
  }
}

registerProcessor("mic-processor", MicProcessor);
