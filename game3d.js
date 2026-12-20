// 3D-осмотр скинов в руках + 3D Тир с ботами за монеты (подключается к v10)
(function(){
  const nav = document.querySelector('.nav');
  if(!nav) return;

  // Добавляем вкладку "3D / Тир" в верхнее меню
  const btn = document.createElement('button');
  btn.textContent = '3D / Тир';
  btn.onclick = function(){ goTab('range3d', this); init3D(); };
  nav.insertBefore(btn, nav.children[3]);

  // Контейнер вкладки
  const tab = document.createElement('div');
  tab.id = 'tab-range3d';
  tab.className = 'tab';
  tab.innerHTML = `
    <div class="card">
      <h2>🎯 3D Осмотр и Тир с ботами <span style="font-size:11px;color:var(--gn)">+5 🪙 за килл / +10 🪙 хедшот</span></h2>
      <div style="display:flex;gap:6px;margin-bottom:8px;flex-wrap:wrap">
        <select id="r3d-skin" style="flex:1;min-width:180px" onchange="set3DSkin()"></select>
        <button class="btn btn-s btn-b" onclick="triggerInspect()">Осмотреть (F)</button>
        <button class="btn btn-s btn-g" id="r3d-mode-btn" onclick="toggleRangeMode()">Запустить тир</button>
      </div>
      <div style="position:relative;border-radius:10px;overflow:hidden;border:1px solid var(--bd);background:#070a0f">
        <canvas id="c3d" width="860" height="420" style="width:100%;height:340px;display:block;touch-action:none;cursor:crosshair"></canvas>
        <div id="r3d-hud" style="position:absolute;top:10px;left:12px;right:12px;display:flex;justify-content:space-between;pointer-events:none;font-size:12px;font-weight:800;text-shadow:0 1px 3px #000">
          <span id="r3d-info">Режим осмотра: крутите пальцем/мышью или нажмите F</span>
          <span style="color:var(--ac)" id="r3d-score">Киллы: 0</span>
        </div>
      </div>
      <div style="font-size:11px;color:var(--mt);margin-top:6px">
        В режиме тира нажимайте/тапайте по появляющимся 3D-ботам для выстрела. Оружие в руках берётся из вашего инвентаря!
      </div>
    </div>
  `;
  document.body.appendChild(tab);

  let inited = false, mode = 'inspect', kills = 0;
  let inspectT = 0, recoilT = 0, rotY = 0.35, rotX = 0.08, drag = false, lx = 0, ly = 0;
  let curSkin = { w: 'AK-47', s: 'Стандарт', t: 'rifle', r: 'rare', p: 100 };
  let bots = [], tracers = [], sparks = [];
  let lastT = performance.now();

  window.init3D = function(){
    syncSkins();
    if(inited) return;
    inited = true;
    const cv = document.getElementById('c3d');
    const ctx = cv.getContext('2d');

    cv.addEventListener('pointerdown', e => {
      const rect = cv.getBoundingClientRect();
      const sx = (e.clientX - rect.left) * (cv.width / rect.width);
      const sy = (e.clientY - rect.top) * (cv.height / rect.height);
      if(mode === 'range'){
        shootAt(sx, sy, cv.width, cv.height);
      } else {
        drag = true; lx = e.clientX; ly = e.clientY;
      }
    });
    window.addEventListener('pointermove', e => {
      if(!drag || mode !== 'inspect') return;
      rotY += (e.clientX - lx) * 0.012;
      rotX = Math.max(-0.5, Math.min(0.6, rotX + (e.clientY - ly) * 0.01));
      lx = e.clientX; ly = e.clientY;
    });
    window.addEventListener('pointerup', () => drag = false);
    window.addEventListener('keydown', e => {
      if(e.code === 'KeyF' && document.getElementById('tab-range3d').classList.contains('active')) triggerInspect();
    });

    function loop(now){
      const dt = Math.min(0.05, (now - lastT) / 1000);
      lastT = now;
      if(document.getElementById('tab-range3d').classList.contains('active')){
        update(dt, cv.width, cv.height);
        render3D(ctx, cv.width, cv.height);
      }
      requestAnimationFrame(loop);
    }
    requestAnimationFrame(loop);
  };

  function syncSkins(){
    const sel = document.getElementById('r3d-skin');
    if(!sel || typeof st === 'undefined') return;
    const opts = st.inv.map(i => {
      const s = getS(i.id);
      return `<option value="${s.id}">${s.w} | ${s.s} (${s.p} 🪙)</option>`;
    });
    if(!opts.length) opts.push('<option value="default">AK-47 | Стандарт (Базовый)</option>');
    sel.innerHTML = opts.join('');
    set3DSkin();
  }

  window.set3DSkin = function(){
    const sel = document.getElementById('r3d-skin');
    if(!sel) return;
    if(sel.value === 'default' || typeof getS !== 'function'){
      curSkin = { w: 'AK-47', s: 'Стандарт', t: 'rifle', r: 'rare', p: 0 };
    } else {
      curSkin = getS(sel.value);
    }
  };

  window.triggerInspect = function(){ inspectT = 1.0; };

  window.toggleRangeMode = function(){
    const btn = document.getElementById('r3d-mode-btn');
    const info = document.getElementById('r3d-info');
    if(mode === 'inspect'){
      mode = 'range';
      btn.textContent = 'Режим осмотра';
      btn.className = 'btn btn-s btn-r';
      info.textContent = 'ТИР АКТИВЕН: стреляйте по ботам (хедшот = x2 монет)';
      bots = [];
      for(let i=0;i<3;i++) spawnBot();
    } else {
      mode = 'inspect';
      btn.textContent = 'Запустить тир';
      btn.className = 'btn btn-s btn-g';
      info.textContent = 'Режим осмотра: крутите пальцем/мышью или нажмите F';
      bots = [];
    }
  };

  function spawnBot(){
    const z = 4.5 + Math.random() * 5.5;
    const x = (Math.random() - 0.5) * (z * 1.15);
    const dir = Math.random() < 0.5 ? -1 : 1;
    bots.push({ x, y: 0.2, z, vx: dir * (0.9 + Math.random() * 1.2), hp: 100 });
  }

  function proj(x, y, z, W, H){
    const fov = 420;
    const sc = fov / Math.max(0.4, z);
    return { sx: W * 0.5 + x * sc, sy: H * 0.56 - y * sc, sc };
  }

  function shootAt(mx, my, W, H){
    recoilT = 1.0;
    tracers.push({ x1: W * 0.68, y1: H * 0.74, x2: mx, y2: my, t: 1.0 });
    // Сортируем от ближних к дальним
    bots.sort((a,b) => a.z - b.z);
    for(let i=0; i<bots.length; i++){
      const b = bots[i];
      const p = proj(b.x, b.y, b.z, W, H);
      const bw = 0.55 * p.sc, bh = 1.45 * p.sc;
      const headY = p.sy - bh * 0.85, headR = 0.18 * p.sc;
      const dHead = Math.hypot(mx - p.sx, my - headY);
      const inBody = Math.abs(mx - p.sx) <= bw * 0.55 && my >= p.sy - bh && my <= p.sy;

      if(dHead <= headR * 1.35 || inBody){
        const hs = dHead <= headR * 1.35;
        const reward = hs ? 10 : 5;
        kills++;
        if(typeof st !== 'undefined' && typeof save === 'function'){
          st.bal += reward;
          st.wager += reward;
          save();
        }
        document.getElementById('r3d-score').textContent = `Киллы: ${kills}`;
        for(let k=0;k<12;k++){
          sparks.push({ x: mx, y: my, vx: (Math.random()-0.5)*180, vy: (Math.random()-0.5)*180, c: hs ? '#f59e0b' : '#ef4444', t: 1 });
        }
        bots.splice(i, 1);
        spawnBot();
        return;
      }
    }
  }

  function update(dt, W, H){
    if(inspectT > 0) inspectT = Math.max(0, inspectT - dt * 0.65);
    if(recoilT > 0) recoilT = Math.max(0, recoilT - dt * 5.5);
    tracers.forEach(tr => tr.t -= dt * 6);
    tracers = tracers.filter(tr => tr.t > 0);
    sparks.forEach(sp => { sp.x += sp.vx * dt; sp.y += sp.vy * dt; sp.t -= dt * 2.5; });
    sparks = sparks.filter(sp => sp.t > 0);

    if(mode === 'range'){
      while(bots.length < 3) spawnBot();
      bots.forEach(b => {
        b.x += b.vx * dt;
        const lim = b.z * 0.62;
        if(b.x > lim){ b.x = lim; b.vx *= -1; }
        if(b.x < -lim){ b.x = -lim; b.vx *= -1; }
      });
    }
  }

  // Отрисовка 3D-полигонов оружия
  function draw3DBox(ctx, pts, col, stroke){
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for(let i=1;i<pts.length;i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.closePath();
    ctx.fillStyle = col;
    ctx.fill();
    if(stroke){ ctx.strokeStyle = stroke; ctx.lineWidth = 1.2; ctx.stroke(); }
  }

  function rotPt(x, y, z, ay, ax){
    let x1 = x * Math.cos(ay) - z * Math.sin(ay);
    let z1 = x * Math.sin(ay) + z * Math.cos(ay);
    let y2 = y * Math.cos(ax) - z1 * Math.sin(ax);
    let z2 = y * Math.sin(ax) + z1 * Math.cos(ax);
    return [x1, y2, z2];
  }

  function renderWeapon3D(ctx, W, H){
    const skinCol = (typeof RHEX !== 'undefined' && RHEX[curSkin.r]) ? RHEX[curSkin.r] : '#f59e0b';
    const inspAng = Math.sin(inspectT * Math.PI) * 1.15;
    const ay = mode === 'range' ? -0.18 : (rotY + inspAng);
    const ax = mode === 'range' ? (0.05 + recoilT * 0.14) : (rotX + Math.sin(inspectT * Math.PI * 2) * 0.12);
    const cx = mode === 'range' ? W * 0.68 : W * 0.5;
    const cy = mode === 'range' ? (H * 0.76 + recoilT * 14) : H * 0.56;
    const scale = mode === 'range' ? 145 : 175;

    function p3(x, y, z){
      const [rx, ry, rz] = rotPt(x, y, z, ay, ax);
      const d = 3.2 / (3.2 + rz);
      return [cx + rx * scale * d, cy - ry * scale * d];
    }

    function box(x0,y0,z0, x1,y1,z1, cMain, cTop, cSide){
      const v = [
        p3(x0,y0,z0), p3(x1,y0,z0), p3(x1,y1,z0), p3(x0,y1,z0),
        p3(x0,y0,z1), p3(x1,y0,z1), p3(x1,y1,z1), p3(x0,y1,z1)
      ];
      draw3DBox(ctx, [v[4],v[5],v[6],v[7]], cSide, '#0b0e14');
      draw3DBox(ctx, [v[3],v[2],v[6],v[7]], cTop, '#0b0e14');
      draw3DBox(ctx, [v[0],v[1],v[2],v[3]], cMain, '#0b0e14');
    }

    // Перчатки / руки игрока от первого лица
    box(-0.55,-0.42,-0.12, -0.22,-0.12,0.12, '#1f2937', '#374151', '#111827');
    box(0.05,-0.32,-0.11, 0.34,-0.08,0.11, '#1f2937', '#374151', '#111827');

    if(curSkin.t === 'knife'){
      // Рукоять + изогнутый клинок
      box(-0.35,-0.08,-0.04, 0.05,0.06,0.04, '#18181b', '#27272a', '#09090b');
      box(0.05,-0.06,-0.02, 0.65,0.07,0.02, skinCol, '#fef08a', '#b45309');
    } else if(curSkin.t === 'pistol'){
      box(-0.22,-0.25,-0.04, -0.05,0.02,0.04, '#1e293b', '#334155', '#0f172a');
      box(-0.25,0.02,-0.05, 0.35,0.16,0.05, skinCol, '#fff', '#1e293b');
    } else if(curSkin.t === 'sniper'){
      box(-0.85,-0.14,-0.05, -0.35,0.06,0.05, '#1e293b', '#334155', '#0f172a');
      box(-0.35,-0.06,-0.05, 0.55,0.09,0.05, skinCol, '#fde047', '#1e293b');
      box(0.55,0.01,-0.02, 1.05,0.06,0.02, '#111827', '#374151', '#000');
      box(-0.15,0.11,-0.04, 0.28,0.22,0.04, '#0f172a', '#475569', '#020617');
    } else {
      // Штурмовая винтовка (AK / M4)
      box(-0.78,-0.15,-0.05, -0.32,0.05,0.05, '#451a03', '#78350f', '#270e02');
      box(-0.32,-0.06,-0.05, 0.48,0.10,0.05, skinCol, '#fde68a', '#1e293b');
      box(0.02,-0.32,-0.04, 0.18,-0.06,0.04, '#1f2937', '#374151', '#111827');
      box(0.48,0.01,-0.02, 0.88,0.06,0.02, '#111827', '#374151', '#000');
    }
  }

  function render3D(ctx, W, H){
    // Небо и перспективный пол полигона
    const sky = ctx.createLinearGradient(0, 0, 0, H * 0.56);
    sky.addColorStop(0, '#090d16');
    sky.addColorStop(1, '#1e293b');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H * 0.56);

    const floor = ctx.createLinearGradient(0, H * 0.56, 0, H);
    floor.addColorStop(0, '#111827');
    floor.addColorStop(1, '#05070b');
    ctx.fillStyle = floor;
    ctx.fillRect(0, H * 0.56, W, H * 0.44);

    // Сетка перспективы 3D-арены
    ctx.strokeStyle = 'rgba(245, 158, 11, 0.14)';
    ctx.lineWidth = 1;
    for(let z=2; z<=12; z+=1.5){
      const y = proj(0, 0, z, W, H).sy;
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
    }
    for(let x=-6; x<=6; x+=1.5){
      const p1 = proj(x, 0, 2, W, H), p2 = proj(x, 0, 12, W, H);
      ctx.beginPath(); ctx.moveTo(p1.sx, p1.sy); ctx.lineTo(p2.sx, p2.sy); ctx.stroke();
    }

    // Отрисовка 3D-ботов от дальних к ближним
    const sorted = [...bots].sort((a,b) => b.z - a.z);
    sorted.forEach(b => {
      const p = proj(b.x, b.y, b.z, W, H);
      const bw = 0.55 * p.sc, bh = 1.45 * p.sc;
      // Тень
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.beginPath(); ctx.ellipse(p.sx, p.sy, bw * 0.6, bw * 0.18, 0, 0, Math.PI*2); ctx.fill();
      // Торс бота (бронежилет)
      ctx.fillStyle = '#334155';
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 1.5;
      ctx.fillRect(p.sx - bw*0.45, p.sy - bh*0.72, bw*0.9, bh*0.52);
      ctx.strokeRect(p.sx - bw*0.45, p.sy - bh*0.72, bw*0.9, bh*0.52);
      // Ноги
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(p.sx - bw*0.38, p.sy - bh*0.2, bw*0.3, bh*0.2);
      ctx.fillRect(p.sx + bw*0.08, p.sy - bh*0.2, bw*0.3, bh*0.2);
      // Голова (мишень хедшота)
      const headR = 0.18 * p.sc, headY = p.sy - bh * 0.85;
      ctx.fillStyle = '#ef4444';
      ctx.beginPath(); ctx.arc(p.sx, headY, headR, 0, Math.PI*2); ctx.fill();
      ctx.strokeStyle = '#fca5a5'; ctx.stroke();
    });

    // Трассеры и искры попаданий
    tracers.forEach(tr => {
      ctx.strokeStyle = `rgba(253, 224, 71, ${tr.t})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(tr.x1, tr.y1); ctx.lineTo(tr.x2, tr.y2); ctx.stroke();
    });
    sparks.forEach(sp => {
      ctx.fillStyle = sp.c;
      ctx.globalAlpha = Math.max(0, sp.t);
      ctx.fillRect(sp.x - 2, sp.y - 2, 4, 4);
      ctx.globalAlpha = 1;
    });

    // 3D-модель оружия в руках
    renderWeapon3D(ctx, W, H);

    // Подпись текущего скина в углу
    ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
    ctx.fillRect(10, H - 34, 290, 24);
    ctx.fillStyle = '#f3f4f6';
    ctx.font = 'bold 11px system-ui';
    ctx.fillText(`${curSkin.w} | ${curSkin.s}`, 18, H - 18);
  }
})();
