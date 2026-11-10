// The board over Web Serial: one JSON object per line each way.
const OPEN_SETTLE_MS = 2500; // opening the port can reset the chip
const REPLY_TIMEOUT_MS = 5000;

export const serialSupported = () => 'serial' in navigator;

/** connectBoard asks for a port and returns { send(command) -> reply, close() }. */
export const connectBoard = async () => {
  const port = await navigator.serial.requestPort();
  await port.open({ baudRate: 115200 });
  const encoder = new TextEncoder();
  const reader = port.readable.pipeThrough(new TextDecoderStream()).getReader();
  const writer = port.writable.getWriter();
  const waiting = [];
  let buffer = '';

  const pump = async () => {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += value;
      let end;
      while ((end = buffer.indexOf('\n')) >= 0) {
        const line = buffer.slice(0, end).trim();
        buffer = buffer.slice(end + 1);
        if (!line.startsWith('{')) continue;
        try {
          waiting.shift()?.(JSON.parse(line));
        } catch {
          // a log line that happens to start with a brace
        }
      }
    }
  };
  pump().catch(() => {});
  await new Promise((resolve) => setTimeout(resolve, OPEN_SETTLE_MS));
  buffer = '';

  const send = (command) =>
    new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        waiting.splice(waiting.indexOf(settle), 1);
        reject(new Error('The board did not answer.'));
      }, REPLY_TIMEOUT_MS);
      const settle = (reply) => {
        clearTimeout(timer);
        resolve(reply);
      };
      waiting.push(settle);
      writer.write(encoder.encode(`${JSON.stringify(command)}\n`)).catch(reject);
    });

  const close = async () => {
    await reader.cancel().catch(() => {});
    writer.releaseLock();
    await port.close().catch(() => {});
  };

  return { send, close };
};
