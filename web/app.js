import { connectBoard, serialSupported } from './device.js';
import { loadRenderer, SKIES } from './preview.js';

const $ = (id) => document.getElementById(id);

// Prayer calculation methods the almanac API accepts; '' lets the API use its default.
const METHODS = [
  ['', 'Muslim World League (default)'],
  ['egyptian', 'Egyptian General Authority'],
  ['karachi', 'University of Islamic Sciences, Karachi'],
  ['ummalqura', 'Umm al-Qura, Makkah'],
  ['dubai', 'Dubai'],
  ['moonsighting', 'Moonsighting Committee'],
  ['isna', 'ISNA, North America'],
  ['kuwait', 'Kuwait'],
  ['qatar', 'Qatar'],
  ['singapore', 'Singapore'],
  ['tehran', 'Tehran'],
  ['turkey', 'Diyanet, Turkey'],
];

const POWER = [
  { label: 'Battery 82%', battery: 82, charging: false },
  { label: 'Charging', battery: 64, charging: true },
  { label: 'Low 9%', battery: 9, charging: false },
  { label: 'No battery', battery: -1, charging: false },
];

const state = { screen: 0, width: 400, height: 300, minute: 872, sky: 0, tick: 0, battery: 82, charging: false };
let board = null;

const clock = (minute) => `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`;

const radioGroup = (container, options, selected, onPick) => {
  container.replaceChildren(
    ...options.map(({ label, value }) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.role = 'radio';
      button.textContent = label;
      button.setAttribute('aria-checked', String(value === selected));
      button.addEventListener('click', () => {
        for (const other of container.children) other.setAttribute('aria-checked', String(other === button));
        onPick(value);
      });
      return button;
    }),
  );
};

const fillSelect = (select, options) => {
  select.replaceChildren(...options.map(([value, label]) => new Option(label, value)));
};

const startPreview = async (boards) => {
  const renderer = await loadRenderer();
  const canvas = $('panel');
  const paint = () => renderer.draw(canvas, state);

  radioGroup($('screens'), renderer.screens.map((s) => ({ label: s.title, value: s.index })), state.screen, (value) => {
    state.screen = value;
    $('screen').value = renderer.screens[value].id;
    paint();
  });
  radioGroup($('skies'), SKIES.map((label, value) => ({ label, value })), state.sky, (value) => {
    state.sky = value;
    paint();
  });
  radioGroup($('power'), POWER.map(({ label }, value) => ({ label, value })), 0, (value) => {
    Object.assign(state, { battery: POWER[value].battery, charging: POWER[value].charging });
    paint();
  });
  const shapes = boards.map((b) => ({ name: b.kind, panel: b.panel }));
  radioGroup(
    $('shapes'),
    shapes.map((shape, value) => ({ label: `${shape.name} · ${shape.panel.join('×')}`, value })),
    0,
    (value) => {
      [state.width, state.height] = shapes[value].panel;
      paint();
    },
  );
  $('time').addEventListener('input', (event) => {
    state.minute = Number(event.target.value);
    $('timeOut').value = clock(state.minute);
    paint();
  });
  fillSelect($('screen'), renderer.screens.map((s) => [s.id, s.title]));
  $('screen').addEventListener('change', (event) => {
    state.screen = renderer.screens.findIndex((s) => s.id === event.target.value);
    $('screens').children[state.screen]?.click();
  });

  // Weather in motion redraws four times a second, like the board.
  setInterval(() => {
    if (!renderer.moves(state.sky) || document.hidden) return;
    state.tick += 1;
    paint();
  }, 250);
  paint();
};

const showStatus = (status) => {
  const { config, state: live } = status;
  $('readout').hidden = false;
  $('rBoard').textContent = `${status.board} · ${status.panel.join('×')}`;
  $('rFirmware').textContent = status.fw;
  $('rNet').textContent = config.ssid ? `${config.ssid} · ${live.net}` : 'Wi-Fi not set';
  $('rPlace').textContent = live.city || (live.day ? 'unknown' : 'not loaded yet');
  const sound = live.roomSound === undefined ? '' : ` · ${Math.round(live.roomSound)} dB`;
  $('rRoom').textContent = live.roomTemp === undefined ? '-' : `${live.roomTemp} °C · ${live.roomHumidity} %${sound}`;
  $('rPower').textContent = live.battery === undefined ? '-' : `${live.battery} %${live.charging ? ' · on external power' : ''}`;
  $('rError').textContent = live.error || 'none';

  $('ssid').value = config.ssid;
  $('method').value = config.method;
  $('asr').value = config.asr;
  $('screen').value = config.screen;
  $('cycle').value = String(config.cycle);
  const pinned = config.lat !== undefined;
  setPlaceMode(pinned ? 'pin' : 'auto');
  if (pinned) {
    $('lat').value = config.lat;
    $('lon').value = config.lon;
  }
};

const setPlaceMode = (mode) => {
  for (const button of $('placeMode').children) button.setAttribute('aria-checked', String(button.dataset.value === mode));
  $('pinFields').hidden = mode !== 'pin';
};
const placeMode = () => $('placeMode').querySelector('[aria-checked="true"]').dataset.value;

const wireBoard = () => {
  if (!serialSupported()) {
    $('connect').disabled = true;
    $('serialNote').hidden = false;
    $('serialNote').textContent = 'This browser cannot open USB serial ports. Use Chrome or Edge on a computer.';
  }
  $('connect').addEventListener('click', async () => {
    $('serialNote').hidden = true;
    try {
      await board?.close();
      $('connect').textContent = 'Connecting…';
      board = await connectBoard();
      showStatus(await board.send({ cmd: 'status' }));
      $('configFields').disabled = false;
      $('connect').textContent = 'Reconnect';
    } catch (error) {
      $('connect').textContent = 'Connect to the board';
      if (error.name === 'NotFoundError') return; // the port picker was dismissed
      $('serialNote').hidden = false;
      $('serialNote').textContent = `${error.message} Close any serial monitor using the port, then try again.`;
    }
  });

  for (const button of $('placeMode').children) button.addEventListener('click', () => setPlaceMode(button.dataset.value));
  $('locate').addEventListener('click', () => {
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        $('lat').value = coords.latitude.toFixed(4);
        $('lon').value = coords.longitude.toFixed(4);
      },
      () => {
        $('saved').textContent = 'This computer would not share its location; type the coordinates instead.';
      },
    );
  });

  $('config').addEventListener('submit', async (event) => {
    event.preventDefault();
    const settings = {
      cmd: 'config',
      screen: $('screen').value,
      cycle: Number($('cycle').value),
      method: $('method').value,
      asr: $('asr').value,
    };
    if (placeMode() === 'pin') {
      const lat = Number($('lat').value);
      const lon = Number($('lon').value);
      if (!$('lat').value || !$('lon').value || Math.abs(lat) > 90 || Math.abs(lon) > 180) {
        $('saved').textContent = 'Latitude must be between -90 and 90, longitude between -180 and 180.';
        return;
      }
      Object.assign(settings, { lat, lon });
    } else {
      settings.place = 'auto';
    }
    try {
      const wifiChanged = $('pass').value || $('ssid').value !== $('ssid').defaultValue;
      if (wifiChanged && $('ssid').value) {
        const wifi = { cmd: 'wifi', ssid: $('ssid').value };
        if ($('pass').value) wifi.pass = $('pass').value;
        await board.send(wifi);
        $('pass').value = '';
      }
      const reply = await board.send(settings);
      if (!reply.ok) throw new Error(reply.error);
      showStatus(reply);
      $('saved').textContent = 'Saved. The board is updating.';
    } catch (error) {
      $('saved').textContent = `Not saved: ${error.message}`;
    }
  });
  $('refetch').addEventListener('click', async () => {
    await board.send({ cmd: 'fetch' });
    $('saved').textContent = 'Asked the board to fetch today again.';
  });
};

const API = 'https://almanac.aaho.cloud';

/** Where to buy each board, from the almanac API; the page works without it. */
const loadShop = () =>
  fetch(`${API}/api/v1/devices`).then((r) => (r.ok ? r.json() : null)).catch(() => null);

const showBuyLink = (shop, boardId) => {
  const device = shop?._embedded.devices.find((d) => d.id === boardId);
  $('buy').hidden = !device;
  if (!device) return;
  $('buyLink').href = device._links.buy.href;
  $('buyLink').textContent = `Get the ${device.name} from ${device.maker}`;
  $('buyNote').textContent = (device.note ? `. ${device.note.replace(/\.$/, '')}` : '') + (shop.affiliate ? '. This is a referral link: buying through it may earn us a commission at no extra cost to you.' : '.');
};

const wireFlasher = async (boards) => {
  fillSelect($('board'), boards.map((b) => [b.id, `${b.name} · ${b.kind}`]));
  const asked = new URLSearchParams(location.search).get('board');
  if (boards.some((b) => b.id === asked)) $('board').value = asked;
  const shop = loadShop();
  const pick = async () => {
    const chosen = boards.find((b) => b.id === $('board').value);
    const manifest = chosen.manifest && (await fetch(chosen.manifest, { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).catch(() => null));
    $('install').hidden = !manifest;
    if (manifest) $('install').manifest = chosen.manifest;
    $('firmwareNote').textContent = manifest
      ? `Firmware ${manifest.version} is ready for this board.`
      : 'The screens are drawn for this panel, but its firmware is not published yet. Pick it under Panel above to see them.';
    showBuyLink(await shop, chosen.id);
  };
  $('board').addEventListener('change', pick);
  await pick();
};

const boards = await fetch('boards.json').then((r) => r.json());
$('today').textContent = new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
fillSelect($('method'), METHODS);
wireBoard();
await Promise.all([startPreview(boards), wireFlasher(boards)]);
