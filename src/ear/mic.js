/* Hands microphone sound to the page in small pieces. */
registerProcessor('mic', class extends AudioWorkletProcessor {
  constructor() { super(); this.b = new Float32Array(2048); this.n = 0; }
  process([i]) { const x = i && i[0]; if (x) for (let k = 0; k < x.length; k++) { this.b[this.n++] = x[k]; if (this.n === 2048) { const c = this.b.slice(); this.port.postMessage(c, [c.buffer]); this.n = 0; } } return true; }
});
