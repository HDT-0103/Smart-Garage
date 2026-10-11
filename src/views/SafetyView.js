// Tab An toàn: báo cháy + quạt hút + môi trường.
// Gộp chung vì cùng một chuỗi xử lý (gas tăng -> quạt -> báo cháy) và cùng do ESP32 trung tâm phụ trách.
import { html, $ } from '../utils/dom.js';
import { createFirePanel } from './safety/FirePanel.js';
import { createFanPanel } from './safety/FanPanel.js';
import { createEnvPanels } from './safety/EnvPanels.js';

export function createSafetyView(ctx) {
  const el = html(`<section class="view"><div class="grid"></div></section>`);
  const fire = createFirePanel(ctx);
  const fan = createFanPanel();
  const env = createEnvPanels();
  $('.grid', el).append(fire.el, fan.el, ...env.els);

  function update(state) {
    fire.update(state);
    fan.update(state);
    env.update(state);
  }

  return { el, update };
}
