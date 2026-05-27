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
              <svg class="edge-battery-rings" viewBox="0 0 100 100" aria-hidden="true">
                <path class="edge-battery-track" d="M 50 99 A 49 49 0 0 1 50 1" />
                <path class="edge-battery-track" d="M 50 99 A 49 49 0 0 0 50 1" />
                <path class="edge-battery-fill edge-battery-fill--local" id="screen-local-battery" d="M 50 99 A 49 49 0 0 1 50 1" pathLength="100" />
                <path class="edge-battery-fill edge-battery-fill--peer" id="screen-peer-battery" d="M 50 99 A 49 49 0 0 0 50 1" pathLength="100" />
              </svg>
              <span class="sr-only" id="screen-local-battery-label">自己电量 --</span>
              <span class="sr-only" id="screen-peer-battery-label">对方电量 --</span>
              <div class="screen-mode-indicator" id="screen-mode-indicator" aria-label="设置模式">
                ${icon("settings")}
              </div>

              <div class="pet-stage" id="pet-stage">
                <img class="pet-gif" id="pet-gif" alt="" draggable="false" />
              </div>

              <div class="screen-status-row" aria-label="状态">
                <div class="status-side status-side--local" aria-label="自己状态">
                  <div class="status-cell" aria-label="自己提醒次数">
                    <strong id="local-wake">0</strong>
                  </div>
                  <div class="screen-weather-chip" aria-label="自己天气">
                    <span id="screen-local-weather-icon">${icon("cloud-sun")}</span>
                    <span id="screen-local-temp">--</span>
                  </div>
                </div>
                <div class="status-side status-side--peer" aria-label="对方状态">
                  <div class="screen-weather-chip" aria-label="对方天气">
                    <span id="screen-peer-weather-icon">${icon("cloud-sun")}</span>
                    <span id="screen-peer-temp">--</span>
                  </div>
                  <div class="status-cell" aria-label="对方提醒次数">
                    <strong id="peer-wake">0</strong>
                  </div>
                </div>
              </div>

              <div class="screen-settings-page" id="screen-settings-page" aria-label="屏幕设置页">
                <div class="screen-settings-header">
                  <span>${icon("settings")}</span>
                  <strong id="screen-daily-total">--</strong>
                  <strong id="screen-week-total">--</strong>
                </div>
                <div class="screen-settings-chart" id="screen-daily-chart" aria-label="屏幕今日互动图表"></div>
                <div class="screen-settings-grid">
                  <div class="screen-setting-item">
                    <span>${icon("clock-3")}</span>
                    <strong id="screen-sleep-window">--</strong>
                  </div>
                  <div class="screen-setting-item">
                    <span>${icon("activity")}</span>
                    <strong id="screen-threshold-value">--</strong>
                  </div>
                  <div class="screen-setting-item">
                    <span>${icon("vibrate")}</span>
                    <strong id="screen-motor-value">--</strong>
                  </div>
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

        <div class="panel-tabs" role="tablist" aria-label="面板">
          <button class="panel-tab is-active" id="dashboard-tab" type="button" role="tab" aria-selected="true">
            ${icon("activity")}<span>状态</span>
          </button>
          <button class="panel-tab" id="settings-tab" type="button" role="tab" aria-selected="false">
            ${icon("settings")}<span>调试</span>
          </button>
        </div>

        <div class="panel-page panel-page--dashboard" id="dashboard-page">
        <section class="info-block location-block">
          <div class="block-heading">
            <h2>${icon("map-pin")} 城市</h2>
            <span class="mini-state" id="weather-state">--</span>
          </div>
          <form class="city-form" id="city-form">
            <span>自己</span>
            <input id="local-city-input" name="city" type="text" value="Shanghai" autocomplete="address-level2" />
            <button class="icon-button" id="local-city-submit" type="submit" title="更新自己城市" aria-label="更新自己城市">
              ${icon("send")}
            </button>
          </form>
          <form class="city-form" id="peer-city-form">
            <span>对方</span>
            <input id="peer-city-input" name="city" type="text" value="Shanghai" autocomplete="address-level2" />
            <button class="icon-button" id="peer-city-submit" type="submit" title="更新对方城市" aria-label="更新对方城市">
              ${icon("send")}
            </button>
          </form>
          <div class="weather-readout weather-readout--local">
            <span class="weather-large" id="local-weather-large">${icon("cloud-sun")}</span>
            <div>
              <strong id="local-weather-temp">--</strong>
              <span id="local-weather-city">Shanghai</span>
            </div>
            <span id="local-weather-condition">--</span>
          </div>
          <div class="weather-readout weather-readout--peer">
            <span class="weather-large" id="peer-weather-large">${icon("cloud-sun")}</span>
            <div>
              <strong id="peer-weather-temp">--</strong>
              <span id="peer-weather-city">Shanghai</span>
            </div>
            <span id="peer-weather-condition">--</span>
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
        </div>

        <div class="panel-page panel-page--settings" id="settings-page" hidden>
          <section class="info-block settings-block">
            <div class="block-heading">
              <h2>${icon("bar-chart-3")} 互动</h2>
              <span id="weekly-total">--</span>
            </div>
            <div class="chart-card">
              <div class="chart-header">
                <span>今日</span>
                <strong id="daily-total">--</strong>
              </div>
              <div class="daily-chart" id="daily-chart" aria-label="今日每五分钟互动图表"></div>
            </div>
            <div class="chart-card">
              <div class="chart-header">
                <span>本周</span>
                <strong id="week-total">--</strong>
              </div>
              <div class="weekly-chart" id="weekly-chart" aria-label="本周互动图表"></div>
            </div>
          </section>

          <section class="info-block settings-block">
            <div class="block-heading">
              <h2>${icon("sliders-horizontal")} 参数</h2>
              <span class="mini-state" id="settings-state">就绪</span>
            </div>
            <label class="setting-line">
              <span>${icon("clock-3")} 休眠开始</span>
              <input id="sleep-start-input" type="time" value="23:00" />
            </label>
            <label class="setting-line">
              <span>${icon("clock-3")} 休眠结束</span>
              <input id="sleep-end-input" type="time" value="07:00" />
            </label>
            <label class="setting-line setting-line--range">
              <span>${icon("activity")} 传感器阈值</span>
              <strong id="sensor-threshold-value">40°</strong>
              <input id="sensor-threshold-range" type="range" min="15" max="75" value="40" />
            </label>
            <label class="setting-line setting-line--range">
              <span>${icon("vibrate")} 马达力度</span>
              <strong id="motor-default-value">45%</strong>
              <input id="motor-default-range" type="range" min="0" max="100" value="45" />
            </label>
          </section>
        </div>
      </aside>
    </main>
  `;
}
