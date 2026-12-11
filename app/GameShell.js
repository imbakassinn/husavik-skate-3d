'use client';

import { useEffect } from 'react';

export default function GameShell() {
  useEffect(() => {
    if (window.__HUSAVIK_GAME_BOOTED) return;
    window.__HUSAVIK_GAME_BOOTED = true;
    const s = document.createElement('script');
    s.type = 'module';
    s.src = '/game.js?v=11';
    document.body.appendChild(s);
  }, []);

  return (
    <>
      <div id="canvas-container" />

      {/* Loading Overlay */}
      <div id="loading-screen">
        <div className="loading-card">
          <div className="badge">HÚSAVÍK • SKJÁLFANDI</div>
          <h1>HÚSAVÍK SKATE 3D</h1>
          <p id="loading-status">Hleð inn þrívíddarlíkani af Húsavík...</p>
          <div className="progress-track">
            <div id="progress-bar" />
          </div>
          <div className="controls-preview">
            <span><b>W / ↑</b> Ýta</span>
            <span><b>A / D</b> Beygja</span>
            <span><b>Space</b> Ollie</span>
            <span><b>J / K</b> Trikk</span>
            <span><b>Shift</b> Brekkubrun</span>
          </div>
        </div>
      </div>

      {/* Main HUD */}
      <div id="hud" className="hidden">
        <div className="hud-top-left">
          <div className="panel score-panel">
            <div className="label">STIG</div>
            <div id="score-val" className="big-num">0</div>
            <div className="sub-row">
              <span>★ <span id="stars-val">0</span>/<span id="stars-total">0</span></span>
              <span>Besta: <span id="best-val">0</span></span>
            </div>
          </div>
          <div id="combo-box" className="panel combo-panel hidden">
            <div id="combo-tricks" className="combo-tricks">OLLIE</div>
            <div id="combo-points" className="combo-points">+100 × 1</div>
          </div>
        </div>

        <div className="hud-top-center">
          <div className="location-pill">
            <span className="dot" />
            <span id="location-name">Garðarsbraut • Húsavíkurkirkja</span>
          </div>
          <div id="trick-toast" className="trick-toast" />
        </div>

        <div className="hud-top-right">
          <div className="panel minimap-panel">
            <canvas id="minimap" width="180" height="180" />
            <div className="minimap-label">Kort af Húsavík</div>
          </div>
          <button
            id="fixes-toggle-btn"
            className="fixes-toggle-btn"
            title="Skoða vistaðar lagfæringartillögur"
          >
            🛠 Tillögur (<span id="fixes-count">0</span>)
          </button>
          <div className="click-hint">Smelltu á hús til að leggja til lagfæringu</div>
        </div>

        <div className="hud-bottom-left">
          <div className="panel teleport-panel">
            <div className="label">FLÝTIFLUTNINGUR (1–5)</div>
            <div className="spot-buttons">
              <button data-spot="0" className="active">1. Kirkjan</button>
              <button data-spot="1">2. Höfnin</button>
              <button data-spot="2">3. Borgarhóll (Brekka!)</button>
              <button data-spot="3">4. Hafnarstétt</button>
              <button data-spot="4">5. Vitinn</button>
            </div>
          </div>
        </div>

        <div className="hud-bottom-center">
          <div className="controls-bar">
            <span><b>WASD/Örvar</b> Akstur</span>
            <span><b>Space</b> Ollie</span>
            <span><b>J</b> Kickflip</span>
            <span><b>K</b> Shuvit</span>
            <span><b>Shift</b> Turbo</span>
            <span><b>C</b> Myndavél</span>
            <span><b>M</b> <span id="sound-status">Hljóð: Á</span></span>
            <span><b>R</b> Endurræsa</span>
          </div>
        </div>

        <div className="hud-bottom-right">
          <div className="panel speed-panel">
            <div className="speed-row">
              <span id="speed-val" className="big-num">0</span>
              <span className="unit">km/klst</span>
            </div>
            <div className="charge-label">OLLIE HLEÐSLA</div>
            <div className="charge-track">
              <div id="ollie-bar" />
            </div>
            <div id="surface-tag" className="surface-tag">MALBIK</div>
          </div>
        </div>
      </div>

      {/* Building Fix Suggestion Modal */}
      <div id="fix-modal" className="fix-modal hidden">
        <div className="fix-card">
          <div className="fix-header">
            <div>
              <div className="fix-kicker">LAGFÆRINGARTILLAGA</div>
              <h2 id="fix-address">Hús</h2>
              <div id="fix-building-id" className="fix-id" />
            </div>
            <button id="fix-close-x" className="fix-x" aria-label="Loka">×</button>
          </div>

          <div className="fix-shot-wrap">
            <img id="fix-shot-preview" className="fix-shot-preview" alt="Skjáskot af húsi" />
          </div>

          <div className="fix-tags" id="fix-tags">
            <button type="button" className="tag-chip" data-tag="Litur">🎨 Litur</button>
            <button type="button" className="tag-chip" data-tag="Þak">🏠 Þak</button>
            <button type="button" className="tag-chip" data-tag="Gluggar">🪟 Gluggar</button>
            <button type="button" className="tag-chip" data-tag="Hæð / stærð">📏 Hæð / stærð</button>
            <button type="button" className="tag-chip" data-tag="Staðsetning">📍 Staðsetning</button>
            <button type="button" className="tag-chip" data-tag="Annað">🔧 Annað</button>
          </div>

          <textarea
            id="fix-note"
            rows={3}
            placeholder="Lýstu því sem þarf að laga (t.d. „Rautt þak, hvítir veggir, 2 hæðir“)..."
          />

          <div id="fix-error-msg" className="fix-error hidden" />

          <div className="fix-actions">
            <button id="fix-cancel-btn" type="button" className="btn-secondary">Hætta við (Esc)</button>
            <button id="fix-save-btn" type="button" className="btn-primary">Vista tillögu</button>
          </div>

          <div id="fix-existing-wrap" className="fix-existing hidden">
            <div className="fix-existing-title">Fyrri tillögur fyrir þetta hús:</div>
            <div id="fix-existing-list" />
          </div>
        </div>
      </div>

      {/* Saved Fixes List Drawer */}
      <div id="fixes-drawer" className="fixes-drawer hidden">
        <div className="fixes-drawer-header">
          <span>🛠 Vistaðar tillögur (GitHub)</span>
          <button id="fixes-drawer-close" className="fix-x" aria-label="Loka">×</button>
        </div>
        <div id="fixes-drawer-list" className="fixes-drawer-list" />
      </div>
    </>
  );
}
