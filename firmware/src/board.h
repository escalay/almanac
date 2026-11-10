// One header per board: panel size and pace, pins, and panelBegin/panelFlush (false = the panel did not take the frame). A pin of -1 means the board has none.
#pragma once
#if defined(BOARD_WAVESHARE_ESP32S3_RLCD_4_2)
#include "boards/waveshare_esp32s3_rlcd_4_2.h"
#elif defined(BOARD_SEEED_XIAO_EPAPER_7_5)
#include "boards/seeed_xiao_epaper_7_5.h"
#elif defined(BOARD_WAVESHARE_EPAPER_5_83)
#include "boards/waveshare_epaper_5_83.h"
#elif defined(BOARD_WAVESHARE_ESP32S3_TOUCH_LCD_4)
#include "boards/waveshare_esp32s3_touch_lcd_4.h"
#else
#error "No board selected: add -DBOARD_<NAME> in platformio.ini and a header in src/boards/"
#endif
