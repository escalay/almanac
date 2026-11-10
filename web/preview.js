// Live preview: the firmware's renderer, compiled to WebAssembly, painted onto a canvas.
const PAPER = [198, 211, 205];
const INK = [52, 40, 58];

export const SKIES = ['Clear', 'Partly', 'Cloudy', 'Fog', 'Drizzle', 'Rain', 'Snow', 'Thunder'];
const MOVING = new Set([4, 5, 6, 7]);

/** loadRenderer fetches ink.wasm and returns { screens, draw(canvas, state) }. */
export const loadRenderer = async (url = 'ink.wasm') => {
  const stubs = new Proxy({}, { get: () => () => 0 });
  const { instance } = await WebAssembly.instantiateStreaming(fetch(url), { wasi_snapshot_preview1: stubs, env: stubs });
  const ink = instance.exports;
  ink._initialize?.();

  const text = (pointer) => {
    const bytes = new Uint8Array(ink.memory.buffer, pointer);
    return new TextDecoder().decode(bytes.subarray(0, bytes.indexOf(0)));
  };
  const screens = Array.from({ length: ink.ink_screen_count() }, (_, index) => ({
    index,
    id: text(ink.ink_screen_id(index)),
    title: text(ink.ink_screen_title(index)),
  }));

  const draw = (canvas, { screen, width, height, minute, sky, tick, battery, charging }) => {
    ink.ink_demo(minute, sky);
    ink.ink_set_battery(battery, charging ? 1 : 0);
    const stride = ink.ink_render(screen, width, height, tick);
    if (!stride) return false;
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    const bits = new Uint8Array(ink.memory.buffer, ink.ink_frame(), stride * height);
    const context = canvas.getContext('2d');
    const image = context.createImageData(width, height);
    for (let y = 0, out = 0; y < height; y++) {
      for (let x = 0; x < width; x++, out += 4) {
        const tone = bits[y * stride + (x >> 3)] & (0x80 >> (x & 7)) ? INK : PAPER;
        image.data[out] = tone[0];
        image.data[out + 1] = tone[1];
        image.data[out + 2] = tone[2];
        image.data[out + 3] = 255;
      }
    }
    context.putImageData(image, 0, 0);
    return true;
  };

  return { screens, draw, moves: (sky) => MOVING.has(sky) };
};
