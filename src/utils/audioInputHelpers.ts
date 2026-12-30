export interface AudioAsset {
  kind: 'audio';
  blob: Blob;
  url: string;
  filename: string;
  mimeType: string;
  durationSec: number;
  sampleRate: number;
  channels: number;
  peaks: number[];
}

let sharedAudioCtx: AudioContext | null = null;

function getDecodeContext(): AudioContext {
  if (!sharedAudioCtx) {
    const Ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    sharedAudioCtx = new Ctor();
  }
  return sharedAudioCtx;
}

export function computePeaks(buffer: AudioBuffer, bars = 72): number[] {
  const channel = buffer.getChannelData(0);
  const blockSize = Math.max(1, Math.floor(channel.length / bars));
  const peaks: number[] = [];
  for (let i = 0; i < bars; i++) {
    const start = i * blockSize;
    const end = Math.min(channel.length, start + blockSize);
    let max = 0;
    for (let j = start; j < end; j++) {
      const abs = Math.abs(channel[j]);
      if (abs > max) max = abs;
    }
    peaks.push(Number(Math.min(1, max).toFixed(3)));
  }
  return peaks;
}

export function audioBufferToWavBlob(buffer: AudioBuffer): Blob {
  const numChannels = buffer.numberOfChannels;
  const sampleRate = buffer.sampleRate;
  const numFrames = buffer.length;
  const bytesPerSample = 2;
  const blockAlign = numChannels * bytesPerSample;
  const dataByteLength = numFrames * blockAlign;
  const totalByteLength = 44 + dataByteLength;

  const arrayBuffer = new ArrayBuffer(totalByteLength);
  const view = new DataView(arrayBuffer);

  const writeString = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeString(0, 'RIFF');
  view.setUint32(4, totalByteLength - 8, true);
  writeString(8, 'WAVE');
  writeString(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeString(36, 'data');
  view.setUint32(40, dataByteLength, true);

  const channels: Float32Array[] = [];
  for (let c = 0; c < numChannels; c++) {
    channels.push(buffer.getChannelData(c));
  }

  let offset = 44;
  for (let i = 0; i < numFrames; i++) {
    for (let c = 0; c < numChannels; c++) {
      const sample = Math.max(-1, Math.min(1, channels[c][i]));
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      offset += 2;
    }
  }

  return new Blob([arrayBuffer], { type: 'audio/wav' });
}

export function audioBufferToAsset(buffer: AudioBuffer, filename: string): AudioAsset {
  const blob = audioBufferToWavBlob(buffer);
  const url = URL.createObjectURL(blob);
  return {
    kind: 'audio',
    blob,
    url,
    filename: filename.endsWith('.wav') ? filename : `${filename}.wav`,
    mimeType: 'audio/wav',
    durationSec: Number(buffer.duration.toFixed(3)),
    sampleRate: buffer.sampleRate,
    channels: buffer.numberOfChannels,
    peaks: computePeaks(buffer),
  };
}

export async function decodeAudioBlob(blob: Blob): Promise<AudioBuffer> {
  const ctx = getDecodeContext();
  const arrayBuffer = await blob.arrayBuffer();
  return await ctx.decodeAudioData(arrayBuffer.slice(0));
}

export async function blobToAudioAsset(blob: Blob, filename: string): Promise<AudioAsset> {
  const buffer = await decodeAudioBlob(blob);
  const url = URL.createObjectURL(blob);
  return {
    kind: 'audio',
    blob,
    url,
    filename,
    mimeType: blob.type || 'audio/wav',
    durationSec: Number(buffer.duration.toFixed(3)),
    sampleRate: buffer.sampleRate,
    channels: buffer.numberOfChannels,
    peaks: computePeaks(buffer),
  };
}

export async function generateTestVocalSample(durationSec = 2.6): Promise<AudioAsset> {
  const sampleRate = 24000;
  const totalSamples = Math.floor(sampleRate * durationSec);
  const offline = new OfflineAudioContext(1, totalSamples, sampleRate);

  const notes = [220, 246.94, 293.66, 261.63, 220];
  const segDur = durationSec / notes.length;

  notes.forEach((freq, idx) => {
    const start = idx * segDur;
    const stop = start + segDur * 0.92;

    const osc1 = offline.createOscillator();
    const osc2 = offline.createOscillator();
    osc1.type = 'sawtooth';
    osc2.type = 'triangle';
    osc1.frequency.setValueAtTime(freq, start);
    osc2.frequency.setValueAtTime(freq * 2, start);

    const formant = offline.createBiquadFilter();
    formant.type = 'bandpass';
    formant.frequency.setValueAtTime(680 + idx * 90, start);
    formant.Q.setValueAtTime(2.6, start);

    const env = offline.createGain();
    env.gain.setValueAtTime(0.0001, start);
    env.gain.exponentialRampToValueAtTime(0.45, start + 0.06);
    env.gain.exponentialRampToValueAtTime(0.28, stop - 0.06);
    env.gain.exponentialRampToValueAtTime(0.0001, stop);

    osc1.connect(formant);
    osc2.connect(formant);
    formant.connect(env);
    env.connect(offline.destination);

    osc1.start(start);
    osc2.start(start);
    osc1.stop(stop);
    osc2.stop(stop);
  });

  const rendered = await offline.startRendering();
  return audioBufferToAsset(rendered, 'Voix_Test_Local.wav');
}

export async function generateAmbientBedSample(durationSec = 6.0): Promise<AudioAsset> {
  const sampleRate = 24000;
  const totalSamples = Math.floor(sampleRate * durationSec);
  const offline = new OfflineAudioContext(2, totalSamples, sampleRate);

  const chord = [146.83, 220.0, 293.66, 329.63];
  const master = offline.createGain();
  master.gain.setValueAtTime(0.001, 0);
  master.gain.linearRampToValueAtTime(0.28, 0.8);
  master.gain.setValueAtTime(0.28, Math.max(0.8, durationSec - 0.8));
  master.gain.linearRampToValueAtTime(0.001, durationSec);

  const lp = offline.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 950;
  lp.connect(master);
  master.connect(offline.destination);

  chord.forEach((freq, idx) => {
    const osc = offline.createOscillator();
    osc.type = idx % 2 === 0 ? 'sine' : 'triangle';
    osc.frequency.value = freq;

    const pan = offline.createStereoPanner();
    pan.pan.value = idx % 2 === 0 ? -0.35 : 0.35;

    const g = offline.createGain();
    g.gain.value = 0.18 / (idx + 1);

    osc.connect(g);
    g.connect(pan);
    pan.connect(lp);
    osc.start(0);
    osc.stop(durationSec);
  });

  for (let t = 0.25; t < durationSec - 0.3; t += 1.5) {
    const kick = offline.createOscillator();
    kick.type = 'sine';
    kick.frequency.setValueAtTime(110, t);
    kick.frequency.exponentialRampToValueAtTime(55, t + 0.18);

    const kGain = offline.createGain();
    kGain.gain.setValueAtTime(0.001, t);
    kGain.gain.linearRampToValueAtTime(0.22, t + 0.015);
    kGain.gain.exponentialRampToValueAtTime(0.001, t + 0.26);

    kick.connect(kGain);
    kGain.connect(master);
    kick.start(t);
    kick.stop(t + 0.28);
  }

  const rendered = await offline.startRendering();
  return audioBufferToAsset(rendered, 'Fond_Sonore_Doux.wav');
}
