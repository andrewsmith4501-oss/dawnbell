/// <reference lib="webworker" />
import { renderSample, type RenderJob } from './instruments';

self.onmessage = (e: MessageEvent<RenderJob>) => {
  const j = e.data;
  const r = renderSample(j.id, j.root, j.sr, j.seed);
  (self as unknown as Worker).postMessage({ id: j.id, root: j.root, data: r.data, hz: r.hz }, [r.data.buffer]);
};
