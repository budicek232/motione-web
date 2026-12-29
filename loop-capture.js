/**
 * Records its input between two exact sample positions and from then on repeats it.
 * Recording and playback share one clock, so a loop never drifts and starts without a gap.
 */
const TAIL = 720;

class LoopCapture extends AudioWorkletProcessor {
  constructor({ processorOptions: { from, length } }) {
    super();
    this.from = from;
    this.length = length;
    this.done = false;
    this.ended = false;
    // Two inputs with two channels each.
    this.channels = [0, 1, 2, 3].map(() => new Float32Array(length + TAIL));
    this.port.onmessage = ({ data }) => {
      if (data === 'end') this.ended = true;
      else this.length = Math.min(this.length, data);
    };
  }

  process(inputs, outputs) {
    if (this.ended) return false;
    const frames = outputs[0][0].length;
    for (let i = 0; i < frames; i++) {
      const at = currentFrame + i - this.from;
      if (at < 0) continue;
      const round = at % this.length;
      for (let c = 0; c < 4; c++) {
        const loop = this.channels[c];
        const input = inputs[c >> 1];
        const live = input.length ? (input[c & 1] ?? input[0])[i] : 0;
        // A little more than the loop is recorded, so its end can fade across the seam.
        if (at < this.length + TAIL) loop[at] = live;
        if (at < this.length) continue;
        const rise = Math.min(1, round / 72);
        const tail = round < TAIL ? loop[this.length + round] * (1 - round / TAIL) ** 2 : 0;
        outputs[c >> 1][c & 1][i] = loop[round] * rise + tail;
      }
      if (at === this.length && !this.done) {
        this.done = true;
        this.port.postMessage('recorded');
      }
    }
    return true;
  }
}

registerProcessor('loop-capture', LoopCapture);
