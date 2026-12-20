(function() {
  // === 1. ПАТЧ АПГРЕЙДЕРА (Отрисовка на Canvas: сектор и стрелка не пропадают) ===
  function initUpgraderPatch() {
    const upgTab = document.getElementById('tab-upgrader');
    if (!upgTab) return;

    const wheelWrap = upgTab.querySelector('.wheel-wrap') || upgTab.querySelector('.upg-wheel-box') || upgTab.querySelector('[class*="wheel"]');
    if (wheelWrap) {
      wheelWrap.innerHTML = `
        <div style="position:relative;width:210px;height:210px;margin:0 auto;">
          <canvas id="upg-canvas-v11" width="210" height="210" style="display:block;"></canvas>
          <div style="position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;pointer-events:none;">
            <div id="upg-pct-v11" style="font-size:24px;font-weight:800;color:#f59e0b;text-shadow:0 2px 6px #000;">0%</div>
            <div id="upg-mult-v11" style="font-size:11px;color:#9ca3af;">0.00x</div>
          </div>
        </div>
      `;
    }

    let pointerAngle = 0; // в радианах, 0 = верх (12 часов)
    let targetChance = 0;
    let isSpinning = false;

    function drawWheel() {
      const canvas = document.getElementById('upg-canvas-v11');
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      const cx = 105, cy = 105, r = 88;
      ctx.clearRect(0, 0, 210, 210);

      // Фон кольца
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.strokeStyle = '#1f2937';
      ctx.lineWidth = 18;
      ctx.stroke();

      // Жёлто-оранжевый сектор победы (от -PI/2 по часовой)
      if (targetChance > 0) {
        const startA = -Math.PI / 2;
        const endA = startA + (targetChance / 100) * Math.PI * 2;
        ctx.beginPath();
        ctx.arc(cx, cy, r, startA, endA);
        ctx.strokeStyle = '#f59e0b';
        ctx.lineWidth = 18;
        ctx.stroke();
      }

      // Насечки (72 чёрточки по кругу)
      for (let i = 0; i < 72; i++) {
        const a = (i / 72) * Math.PI * 2 - Math.PI / 2;
        const inner = r - 11;
        const outer = r + 11;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner);
        ctx.lineTo(cx + Math.cos(a) * outer, cy + Math.sin(a) * outer);
        ctx.strokeStyle = 'rgba(15, 19, 26, 0.75)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }

      // Внутренний тёмный круг
      ctx.beginPath();
      ctx.arc(cx, cy, r - 13, 0, Math.PI * 2);
      ctx.fillStyle = '#131822';
      ctx.fill();
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Стрелка-указатель (вращается по внешнему радиусу)
      const pAngle = pointerAngle - Math.PI / 2;
      const tipR = r - 6;
      const baseR = r + 14;
      const spread = 0.11;

      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(pAngle) * tipR, cy + Math.sin(pAngle) * tipR);
      ctx.lineTo(cx + Math.cos(pAngle - spread) * baseR, cy + Math.sin(pAngle - spread) * baseR);
      ctx.lineTo(cx + Math.cos(pAngle + spread) * baseR, cy + Math.sin(pAngle + spread) * baseR);
      ctx.closePath();
      ctx.fillStyle = '#ffffff';
      ctx.shadowColor = 'rgba(0,0,0,0.8)';
      ctx.shadowBlur = 4;
      ctx.fill();
      ctx.shadowBlur = 0;
    }

    // Синхронизация процента из существующего интерфейса
    setInterval(() => {
      if (isSpinning) return;
      const chEl = document.getElementById('upg-chance') || upgTab.querySelector('[id*="chance"]');
      const mEl = document.getElementById('upg-mult-lbl') || upgTab.querySelector('[id*="mult"]');
      if (chEl) {
        const parsed = parseFloat(chEl.innerText) || 0;
        targetChance = parsed;
        const v11Pct = document.getElementById('upg-pct-v11');
        if (v11Pct) v11Pct.innerText = parsed + '%';
      }
      if (mEl) {
        const v11M = document.getElementById('upg-mult-v11');
        if (v11M) v11M.innerText = mEl.innerText;
      }
      drawWheel();
    }, 150);

    // Перехват кнопки запуска апгрейда для плавной анимации стрелки
    const spinBtn = document.getElementById('upg-spin-btn') || Array.from(upgTab.querySelectorAll('button')).find(b => b.innerText.includes('Крутить') || b.innerText.includes('Апгрейд'));
    if (spinBtn) {
      const origOnClick = spinBtn.onclick;
      spinBtn.onclick = function(e) {
        if (isSpinning) return;
        const ch = targetChance;
        if (ch <= 0) return;

        // Вызываем оригинальную логику списания и расчёта
        if (typeof origOnClick === 'function') {
          origOnClick.call(this, e);
        }

        isSpinning = true;
        const winZone = (ch / 100) * Math.PI * 2;
        // Определяем, куда должна прилететь стрелка (случайный угол, согласованный с результатом)
        const startRot = pointerAngle % (Math.PI * 2);
        const endAngle = Math.random() * Math.PI * 2;
        const totalRot = Math.PI * 2 * 6 + ((endAngle - startRot + Math.PI * 2) % (Math.PI * 2));
        const duration = 3100;
        const t0 = performance.now();

        function anim(now) {
          const p = Math.min(1, (now - t0) / duration);
          const ease = 1 - Math.pow(1 - p, 3.5);
          pointerAngle = startRot + totalRot * ease;
          drawWheel();
          if (p < 1) {
            requestAnimationFrame(anim);
          } else {
            isSpinning = false;
            drawWheel();
          }
        }
        requestAnimationFrame(anim);
      };
    }

    drawWheel();
  }

  // === 2. ПАТЧ РАКЕТКИ (Онлайн-ставки игроков + 10 сек таймер до нового раунда) ===
  function initCrashPatch() {
    const crashTab = document.getElementById('tab-crash');
    if (!crashTab) return;

    // Вставляем панель живых ставок и таймера в блок ракетки
    const firstCard = crashTab.querySelector('.card') || crashTab;
    const liveBox = document.createElement('div');
    liveBox.id = 'crash-live-players-v11';
    liveBox.style.cssText = 'margin-top:12px;background:#131822;border:1px solid #262f3f;border-radius:10px;padding:10px;';
    liveBox.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;font-size:12px;">
        <span style="font-weight:700;color:#e5e7eb;">🟢 Ставки в раунде (<span id="live-cnt-v11">0</span>)</span>
        <span id="live-timer-v11" style="color:#f59e0b;font-weight:700;">Раунд идёт</span>
      </div>
      <div id="live-list-v11" style="display:flex;flex-direction:column;gap:5px;max-height:190px;overflow-y:auto;font-size:12px;"></div>
    `;
    firstCard.appendChild(liveBox);

    const BOT_NAMES = ['s1mple_fan', 'ZywOo_CS', 'm0NESY_05', 'donk_peek', 'Niko_Deagle', 'b1t_hs', 'ropz_kool', 'broky_awp', 'Ax1Le', 'sh1ro_1', 'electronic', 'Boombl4', 'Perfecto', 'FL1T', 'Jame_Time'];
    let livePlayers = [];
    let countdownSec = 0;
    let countdownInterval = null;
    let lastObservedMult = 1.00;
    let roundPhase = 'flying'; // flying | waiting

    function generateBots() {
      const count = 6 + Math.floor(Math.random() * 6);
      const shuffled = [...BOT_NAMES].sort(() => 0.5 - Math.random()).slice(0, count);
      livePlayers = shuffled.map(name => {
        const bet = [25, 50, 100, 150, 250, 400, 750, 1200][Math.floor(Math.random() * 8)];
        const targetX = +(1.12 + Math.random() * 2.8).toFixed(2);
        return { name, bet, targetX, status: 'flying', cashX: null, isUser: false };
      });
    }

    function renderPlayers() {
      const listEl = document.getElementById('live-list-v11');
      const cntEl = document.getElementById('live-cnt-v11');
      if (!listEl || !cntEl) return;
      cntEl.innerText = livePlayers.length;

      listEl.innerHTML = livePlayers.map(p => {
        let rightHtml = `<span style="color:#9ca3af;">В игре...</span>`;
        let rowBg = '#1a2230';
        if (p.status === 'cashed') {
          const win = Math.floor(p.bet * p.cashX);
          rightHtml = `<span style="color:#10b981;font-weight:700;">${p.cashX.toFixed(2)}x (+${win} 🪙)</span>`;
          rowBg = 'rgba(16,185,129,0.12)';
        } else if (p.status === 'crashed') {
          rightHtml = `<span style="color:#ef4444;font-weight:700;">💥 Сгорел</span>`;
          rowBg = 'rgba(239,68,68,0.10)';
        }
        const badge = p.isUser ? '<b style="color:#f59e0b;">[ВЫ] </b>' : '';
        return `
          <div style="display:flex;justify-content:space-between;align-items:center;padding:6px 8px;border-radius:6px;background:${rowBg};">
            <div>${badge}<span>${p.name}</span> <span style="color:#f59e0b;font-weight:600;margin-left:4px;">${p.bet} 🪙</span></div>
            <div>${rightHtml}</div>
          </div>
        `;
      }).join('');
    }

    function start10SecCountdown() {
      if (countdownInterval) clearInterval(countdownInterval);
      roundPhase = 'waiting';
      countdownSec = 10;
      const timerEl = document.getElementById('live-timer-v11');
      const statusEl = document.getElementById('crash-status');

      generateBots();
      renderPlayers();

      countdownInterval = setInterval(() => {
        countdownSec--;
        if (timerEl) timerEl.innerText = `⏳ Старт через ${countdownSec}с`;
        if (statusEl && countdownSec > 0) {
          statusEl.innerText = `Следующий взлёт через ${countdownSec} сек. Делайте ставки!`;
        }
        // Во время ожидания подкидываем ещё 1-2 ставки от ботов
        if (countdownSec > 2 && Math.random() < 0.45 && livePlayers.length < 14) {
          const name = BOT_NAMES[Math.floor(Math.random() * BOT_NAMES.length)];
          if (!livePlayers.some(x => x.name === name)) {
            const bet = [50, 100, 200, 500, 1000][Math.floor(Math.random() * 5)];
            livePlayers.unshift({ name, bet, targetX: +(1.15 + Math.random() * 2.5).toFixed(2), status: 'flying', cashX: null, isUser: false });
            renderPlayers();
          }
        }
        if (countdownSec <= 0) {
          clearInterval(countdownInterval);
          roundPhase = 'flying';
          if (timerEl) timerEl.innerText = '🚀 Ракета в полёте!';
        }
      }, 1000);
    }

    // Отслеживаем клик по кнопке ставки пользователя, чтобы добавить его в список игроков
    const crashBtn = document.getElementById('crash-btn');
    if (crashBtn) {
      crashBtn.addEventListener('click', () => {
        setTimeout(() => {
          const inp = document.getElementById('crash-input');
          const betVal = inp ? Math.floor(parseFloat(inp.value) || 0) : 0;
          const btnTxt = crashBtn.innerText || '';
          if (btnTxt.includes('Забрать') && betVal > 0 && !livePlayers.some(p => p.isUser)) {
            livePlayers.unshift({ name: 'Вы', bet: betVal, targetX: 999, status: 'flying', cashX: null, isUser: true });
            renderPlayers();
          } else if (btnTxt.includes('Ожидание взрыва')) {
            const u = livePlayers.find(p => p.isUser);
            if (u && u.status === 'flying') {
              u.status = 'cashed';
              u.cashX = lastObservedMult;
              renderPlayers();
            }
          }
        }, 30);
      });
    }

    // Мониторим состояние множителя и взрыва ракетки
    generateBots();
    renderPlayers();

    setInterval(() => {
      const multEl = document.getElementById('crash-mult');
      const statusEl = document.getElementById('crash-status');
      const timerEl = document.getElementById('live-timer-v11');
      if (!multEl) return;

      const m = parseFloat(multEl.innerText) || 1.00;
      const stTxt = statusEl ? statusEl.innerText : '';

      if (stTxt.includes('ВЗРЫВ')) {
        if (roundPhase !== 'waiting') {
          livePlayers.forEach(p => {
            if (p.status === 'flying') p.status = 'crashed';
          });
          renderPlayers();
          start10SecCountdown();
        }
      } else if (m > 1.00) {
        lastObservedMult = m;
        if (roundPhase === 'waiting') {
          if (countdownInterval) clearInterval(countdownInterval);
          roundPhase = 'flying';
          if (timerEl) timerEl.innerText = '🚀 Ракета в полёте!';
        }
        let changed = false;
        livePlayers.forEach(p => {
          if (!p.isUser && p.status === 'flying' && m >= p.targetX) {
            p.status = 'cashed';
            p.cashX = p.targetX;
            changed = true;
          }
        });
        if (changed) renderPlayers();
      }
    }, 120);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => { initUpgraderPatch(); initCrashPatch(); });
  } else {
    initUpgraderPatch();
    initCrashPatch();
  }
})();
