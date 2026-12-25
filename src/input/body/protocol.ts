/** Messages between the page and the pose worker. All times are absolute epoch ms (timeOrigin + now). */
export type Delegate = 'GPU' | 'CPU';

export interface InitMsg {
  type: 'init';
  loaderUrl: string;
  wasmUrl: string;
  modelUrl: string;
  /** Force a delegate (test bench). Default: GPU, falling back to CPU. */
  delegate?: Delegate;
  /** Test bench: read the binary frame number painted in the top-left corner of the synthetic clip. */
  probe?: boolean;
  /** Test bench: keep MediaPipe's own landmark smoothing at its default (laggy) strength. */
  stockSmoothing?: boolean;
}
export type ToWorker =
  | InitMsg
  | { type: 'stream'; readable: ReadableStream<VideoFrame> }
  | { type: 'frame'; frame: VideoFrame | ImageBitmap; capture: number; arrival: number }
  | { type: 'stop' };

export interface PoseMsg {
  type: 'pose';
  /** Best estimate of when the light hit the sensor. */
  capture: number;
  /** True when `capture` comes from the browser, false when it is only the frame arrival time. */
  captureKnown: boolean;
  /** The frame's own media timestamp, ms; NaN when unknown. */
  media: number;
  /** When the frame reached our code. */
  arrival: number;
  /** Pure inference time. */
  inferMs: number;
  /** When the worker posted this message. */
  posted: number;
  /** width / height of the frame. */
  aspect: number;
  /** 33 x (x, y, z, visibility), normalised image coordinates, not mirrored; null = nobody there. */
  lm: Float32Array | null;
  /** 33 x (x, y, z) in metres; null = nobody there. */
  world: Float32Array | null;
  /** Frames discarded since the previous message because a newer one was waiting. */
  skipped: number;
  probe?: number;
  /** Which one produced this pose; it can change while playing. */
  delegate: Delegate;
}
export type FromWorker =
  | { type: 'progress'; frac: number }
  | { type: 'ready'; delegate: Delegate; renderer: string }
  | { type: 'error'; stage: 'model' | 'wasm' | 'run'; message: string }
  | PoseMsg;

export const absNow = () => performance.timeOrigin + performance.now();
