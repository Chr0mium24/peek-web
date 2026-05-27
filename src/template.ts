import { icon } from "./icons";

export function appTemplate() {
  return `
    <main class="simulator">
      <section class="device-area" aria-label="设备模拟">
        <div class="device-shell">
          <div class="slot-row" role="group" aria-label="设备槽位">
            <button class="slot-button" data-slot="A" type="button">A</button>
            <button class="slot-button" data-slot="B" type="button">B</button>
          </div>

          <div class="screen-bezel">
            <div class="screen" id="screen">
              <div class="edge-battery edge-battery--local" role="progressbar" aria-label="自己电量" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0">
                <span id="screen-local-battery"></span>
              </div>
              <div class="edge-battery edge-battery--peer" role="progressbar" aria-label="对方电量" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0">
                <span id="screen-peer-battery"></span>
              </div>

              <div class="screen-topline">
                <span class="screen-slot screen-slot--local" id="screen-local-slot">A</span>
                <span class="screen-slot screen-slot--peer" id="screen-peer-slot">B</span>
              </div>

              <div class="pet-stage" id="pet-stage">
                <img class="pet-gif" id="pet-gif" alt="" draggable="false" />
              </div>

              <div class="screen-status-row" aria-label="状态">
                <div class="status-cell status-cell--local" aria-label="自己提醒次数">
                  <strong id="local-wake">0</strong>
                </div>
                <div class="screen-weather-chip" aria-label="天气">
                  <span id="screen-weather-icon">${icon("cloud-sun")}</span>
                  <span id="screen-temp">--</span>
                </div>
                <div class="status-cell status-cell--peer" aria-label="对方提醒次数">
                  <strong id="peer-wake">0</strong>
                </div>
              </div>
            </div>
          </div>

          <button class="hardware-button" id="hardware-button" type="button" aria-label="实体按钮" title="实体按钮">
            ${icon("circle-dot")}
          </button>
        </div>
      </section>

      <aside class="telemetry-panel" aria-label="遥测">
        <div class="panel-header">
          <div>
            <p class="eyebrow">Peek</p>
            <h1>Pair Console</h1>
          </div>
          <span class="status-chip" id="status-chip">${icon("wifi")}<span>连接中</span></span>
        </div>

        <section class="info-block location-block">
          <div class="block-heading">
            <h2>${icon("map-pin")} 城市</h2>
            <span class="mini-state" id="weather-state">--</span>
          </div>
          <form class="city-form" id="city-form">
            <input id="city-input" name="city" type="text" value="Shanghai" autocomplete="address-level2" />
            <button class="icon-button" id="city-submit" type="submit" title="更新城市" aria-label="更新城市">
              ${icon("send")}
            </button>
          </form>
          <div class="weather-readout">
            <span class="weather-large" id="weather-large">${icon("cloud-sun")}</span>
            <div>
              <strong id="weather-temp">--</strong>
              <span id="weather-city">Shanghai</span>
            </div>
            <span id="weather-condition">--</span>
          </div>
        </section>

        <section class="info-block pair-block">
          <div class="block-heading">
            <h2>${icon("battery")} 电量</h2>
            <span id="connection-count">0 + 0</span>
          </div>
          <div class="battery-list">
            <div class="battery-row">
              <span id="battery-a-label">A</span>
              <div class="battery-track"><span id="battery-a-bar"></span></div>
              <strong id="battery-a-value">--</strong>
            </div>
            <div class="battery-row">
              <span id="battery-b-label">B</span>
              <div class="battery-track"><span id="battery-b-bar"></span></div>
              <strong id="battery-b-value">--</strong>
            </div>
          </div>
        </section>

        <section class="info-block compact-block">
          <div class="block-heading">
            <h2>${icon("activity")} IMU</h2>
            <button class="icon-button" id="motion-button" type="button" title="启用手机传感器" aria-label="启用手机传感器">
              ${icon("smartphone")}
            </button>
          </div>
          <div class="metric-grid">
            <div class="metric"><span>P</span><strong id="pitch-value">0</strong></div>
            <div class="metric"><span>R</span><strong id="roll-value">0</strong></div>
            <div class="metric"><span>Y</span><strong id="yaw-value">0</strong></div>
          </div>
          <label class="range-line">
            <span>P</span>
            <input id="pitch-range" type="range" min="-80" max="80" value="0" />
          </label>
          <label class="range-line">
            <span>R</span>
            <input id="roll-range" type="range" min="-80" max="80" value="0" />
          </label>
          <p class="source-line" id="imu-source">idle</p>
        </section>

        <section class="info-block compact-block">
          <div class="block-heading">
            <h2>${icon("vibrate")} 马达</h2>
            <button class="icon-button" id="motor-pulse" type="button" title="触发震动" aria-label="触发震动">
              ${icon("zap")}
            </button>
          </div>
          <div class="motor-readout">
            <span id="motor-state">待机</span>
            <strong id="motor-pulses">0</strong>
          </div>
          <label class="range-line">
            <span>%</span>
            <input id="motor-strength" type="range" min="0" max="100" value="45" />
          </label>
        </section>

        <section class="info-block sync-block">
          <div class="block-heading">
            <h2>${icon("radio")} 同步</h2>
            <div class="peer-strip">
              <span id="local-slot">A</span>
              <span id="peer-slot">B</span>
            </div>
          </div>
          <div class="url-list" id="url-list"></div>
        </section>
      </aside>
    </main>
  `;
}
