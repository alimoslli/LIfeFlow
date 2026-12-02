import { fitLongSide, loopBounds, SCREEN_JPEG_QUALITY, SCREEN_LONG_SIDE, type Point } from "@/lib/screen";

/**
 * Pictures of the person's screen in the browser (sees-your-screen, owner 2026-12-02): one frame of what they chose to share, or a
 * screenshot they attached. Everything lives in memory: a canvas, a data URL, nothing written anywhere. Always a JPEG at quality 0.8 whose
 * long side is at most 1280.
 */
type Source = CanvasImageSource & { width?: number; height?: number };

const sizeOf = (s: Source) => {
  const any = s as unknown as { videoWidth?: number; videoHeight?: number; naturalWidth?: number; naturalHeight?: number; width: number; height: number };
  return { w: any.videoWidth || any.naturalWidth || any.width, h: any.videoHeight || any.naturalHeight || any.height };
};

/** The whole picture, scaled down to the sending size. */
export function scaledJpeg(source: Source): string {
  const { w, h } = sizeOf(source);
  const to = fitLongSide(w, h, SCREEN_LONG_SIDE);
  const c = document.createElement("canvas");
  c.width = to.width;
  c.height = to.height;
  c.getContext("2d")!.drawImage(source, 0, 0, to.width, to.height);
  return c.toDataURL("image/jpeg", SCREEN_JPEG_QUALITY);
}

/**
 * Only the circled part: the loop's box, with everything outside the loop painted plain white, then scaled to the sending size.
 * `loop` is in the preview's own pixels and `scale` is the picture's pixels per preview pixel.
 */
export function circledJpeg(source: Source, loop: Point[], scale: number): string | null {
  const box = loopBounds(loop);
  if (!box) return null;
  const x = Math.max(0, Math.floor(box.x * scale));
  const y = Math.max(0, Math.floor(box.y * scale));
  const { w, h } = sizeOf(source);
  const width = Math.min(w - x, Math.ceil(box.width * scale));
  const height = Math.min(h - y, Math.ceil(box.height * scale));
  if (width < 8 || height < 8) return null;
  const c = document.createElement("canvas");
  c.width = width;
  c.height = height;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, width, height);
  ctx.save();
  ctx.beginPath();
  loop.forEach((p, i) => (i ? ctx.lineTo(p.x * scale - x, p.y * scale - y) : ctx.moveTo(p.x * scale - x, p.y * scale - y)));
  ctx.closePath();
  ctx.clip();
  ctx.drawImage(source, -x, -y);
  ctx.restore();
  return scaledJpeg(c);
}

/** One frame of a screen, window or tab the person picks in the browser's own picker, and the share is stopped at once. */
export async function shareOneFrame(): Promise<string> {
  const stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
  try {
    const video = document.createElement("video");
    video.muted = true;
    video.srcObject = stream;
    await video.play();
    // the first frame that really has a picture in it
    await new Promise<void>((done) => {
      const v = video as HTMLVideoElement & { requestVideoFrameCallback?: (cb: () => void) => void };
      if (v.requestVideoFrameCallback) v.requestVideoFrameCallback(() => done());
      else setTimeout(done, 400);
    });
    return scaledJpeg(video);
  } finally {
    // the browser's sharing light goes out the moment the one frame is taken
    stream.getTracks().forEach((t) => t.stop());
  }
}

/** A screenshot or photo they attached (a phone can't share its screen), read into memory and scaled. */
export async function fromFile(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  try {
    return scaledJpeg(bitmap);
  } finally {
    bitmap.close();
  }
}
