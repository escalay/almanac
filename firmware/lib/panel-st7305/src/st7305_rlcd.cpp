#include "st7305_rlcd.h"

#include <Arduino.h>
#include <driver/spi_master.h>
#include <esp_lcd_panel_io.h>

namespace {

constexpr int STRIDE = ST7305_WIDTH / 8;
constexpr int PANEL_BYTES = ST7305_WIDTH * ST7305_HEIGHT / 8;
// The panel stores 2 columns x 4 rows per byte, in columns of HEIGHT/4 bytes, bottom row first.
constexpr int BYTES_PER_COLUMN_PAIR = ST7305_HEIGHT / 4;
constexpr spi_host_device_t HOST = SPI3_HOST;

esp_lcd_panel_io_handle_t io = nullptr;
uint8_t *packed = nullptr;

// Same framing as the vendor driver: the command alone, then each parameter byte in its own transfer.
void command(uint8_t reg) { esp_lcd_panel_io_tx_param(io, reg, nullptr, 0); }

// The only overload that takes parameters: a pointer overload beside it would win overload resolution and
// drop them silently.
template <size_t N>
void command(uint8_t reg, const uint8_t (&params)[N]) {
  command(reg);
  for (size_t i = 0; i < N; i++) esp_lcd_panel_io_tx_param(io, -1, &params[i], 1);
}

void selectFullWindow() {
  command(0x2A, (const uint8_t[]){0x12, 0x2A});
  command(0x2B, (const uint8_t[]){0x00, 0xC7});
}

}  // namespace

void st7305Begin(const St7305Pins &pins) {
  spi_bus_config_t bus = {};
  bus.miso_io_num = -1;
  bus.mosi_io_num = pins.mosi;
  bus.sclk_io_num = pins.sck;
  bus.quadwp_io_num = -1;
  bus.quadhd_io_num = -1;
  bus.max_transfer_sz = ST7305_WIDTH * ST7305_HEIGHT;
  ESP_ERROR_CHECK(spi_bus_initialize(HOST, &bus, SPI_DMA_CH_AUTO));

  esp_lcd_panel_io_spi_config_t config = {};
  config.dc_gpio_num = pins.dc;
  config.cs_gpio_num = pins.cs;
  config.pclk_hz = 10 * 1000 * 1000;
  config.lcd_cmd_bits = 8;
  config.lcd_param_bits = 8;
  config.spi_mode = 0;
  config.trans_queue_depth = 10;
  ESP_ERROR_CHECK(esp_lcd_new_panel_io_spi((esp_lcd_spi_bus_handle_t)HOST, &config, &io));

  packed = (uint8_t *)heap_caps_malloc(PANEL_BYTES, MALLOC_CAP_DMA);
  assert(packed);

  pinMode(pins.rst, OUTPUT);
  digitalWrite(pins.rst, HIGH);
  delay(50);
  digitalWrite(pins.rst, LOW);
  delay(20);
  digitalWrite(pins.rst, HIGH);
  delay(50);

  // Vendor init sequence (Waveshare ESP32-S3-RLCD-4.2 examples, display_bsp.cpp).
  command(0xD6, (const uint8_t[]){0x17, 0x02});  // NVM load
  command(0xD1, (const uint8_t[]){0x01});        // booster on
  command(0xC0, (const uint8_t[]){0x11, 0x04});  // gate voltage
  command(0xC1, (const uint8_t[]){0x69, 0x69, 0x69, 0x69});
  command(0xC2, (const uint8_t[]){0x19, 0x19, 0x19, 0x19});
  command(0xC4, (const uint8_t[]){0x4B, 0x4B, 0x4B, 0x4B});
  command(0xC5, (const uint8_t[]){0x19, 0x19, 0x19, 0x19});
  command(0xD8, (const uint8_t[]){0x80, 0xE9});
  command(0xB2, (const uint8_t[]){0x02});
  command(0xB3, (const uint8_t[]){0xE5, 0xF6, 0x05, 0x46, 0x77, 0x77, 0x77, 0x77, 0x76, 0x45});
  command(0xB4, (const uint8_t[]){0x05, 0x46, 0x77, 0x77, 0x77, 0x77, 0x76, 0x45});
  command(0x62, (const uint8_t[]){0x32, 0x03, 0x1F});
  command(0xB7, (const uint8_t[]){0x13});
  command(0xB0, (const uint8_t[]){0x64});
  command(0x11);  // sleep out
  delay(200);
  command(0xC9, (const uint8_t[]){0x00});
  command(0x36, (const uint8_t[]){0x48});
  command(0x3A, (const uint8_t[]){0x11});
  command(0xB9, (const uint8_t[]){0x20});
  command(0xB8, (const uint8_t[]){0x29});
  command(0x21);
  selectFullWindow();
  command(0x35, (const uint8_t[]){0x00});
  command(0xD0, (const uint8_t[]){0xFF});
  command(0x38);  // high power mode
  command(0x29);  // display on
}

void st7305Flush(const uint8_t *frame) {
  for (int pair = 0; pair < ST7305_WIDTH / 2; pair++) {
    for (int block = 0; block < BYTES_PER_COLUMN_PAIR; block++) {
      uint8_t paper = 0;
      for (int ly = 0; ly < 4; ly++) {
        const uint8_t *row = frame + (ST7305_HEIGHT - 1 - (block * 4 + ly)) * STRIDE;
        for (int lx = 0; lx < 2; lx++) {
          const int x = pair * 2 + lx;
          const bool ink = row[x >> 3] & (0x80 >> (x & 7));
          if (!ink) paper |= 1 << (7 - (ly * 2 + lx));
        }
      }
      packed[pair * BYTES_PER_COLUMN_PAIR + block] = paper;
    }
  }
  selectFullWindow();
  command(0x2C);
  esp_lcd_panel_io_tx_color(io, -1, packed, PANEL_BYTES);
}
