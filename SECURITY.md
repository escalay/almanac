# Security

## Reporting

Please report a vulnerability privately: on this repository open **Security → Report a vulnerability**. Do not open a
public issue for it. You will get an answer within a week.

## What is in scope

- The API (`api/`): anything that lets a caller bypass the rate limit at scale, reach another origin through the
  weather or geocoding lookups, or make the Worker store or log a client address or location.
- The firmware (`firmware/`): anything a network peer or a malicious API answer can do to the device beyond showing
  wrong data.
- The setup page (`web/`): anything that makes it flash or send to a device something other than what it shows.

## What to know

- The API has no accounts and no keys, and stores nothing. A caller's address is used only as the key of an in-memory
  rate counter.
- The device keeps its Wi-Fi password in flash (NVS), unencrypted, as ESP32 boards do by default. Anyone holding the
  board can read it. The password is never sent back over the serial protocol.
- The serial configuration protocol is unauthenticated by design: it needs physical USB access.
