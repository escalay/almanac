// The store: shared state, written by net/room/console, read by the render loop.
#pragma once
#include <stdint.h>

#include "ink/model.h"

#ifndef ALMANAC_FW_VERSION
#define ALMANAC_FW_VERSION "dev"
#endif

struct Settings {
  char ssid[33];
  char pass[65];
  char api[96];
  bool hasPlace;  // false = let the API locate the board by its IP
  float lat, lon;
  char method[16];
  char asr[10];
  char screen[16];
  uint16_t cycleSeconds;  // 0 = stay on one screen
};

struct App {
  ink::Model model;
  ink::History history;
  Settings settings;
  bool clockValid;
  bool demo;
  bool dirty;  // something visible changed; redraw on the next loop
  int32_t utcOffsetSeconds;
  uint32_t lastFetchEpoch;
  float soundPeak;  // loudest reading since the last history sample
  const char *netState;
  char lastError[80];
};
extern App app;

void settingsLoad(Settings &settings);
void settingsSave(const Settings &settings);

void netBegin();
void netTick();
void netRefreshSoon();
bool netIdle();

void roomBegin();
void roomTick();

void soundBegin();
void soundTick();

void consoleTick();
