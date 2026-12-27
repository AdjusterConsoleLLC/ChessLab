// Emit 32 ms mono frames. The capture context resamples to 16 kHz.
class CoachMic extends AudioWorkletProcessor {
  constructor() {
    super();
    this.frame = new Int16Array(512);
    this.i = 0;
  }
  process(inputs) {
    for (const sample of inputs[0]?.[0] || []) {
      this.frame[this.i++] = Math.max(-32768, Math.min(32767, sample * 32767));
      if (this.i === 512) {
        this.port.postMessage(this.frame, [this.frame.buffer]);
        this.frame = new Int16Array(512);
        this.i = 0;
      }
    }
    return true;
  }
}
registerProcessor("coach-mic", CoachMic);
