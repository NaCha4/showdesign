(() => {
  const { hall, stage, audience, lounge, rows, tables, railGuests, market, capacity, seatCount, maxAisleRise, clearance, sightlines, coverage, screens } = concertModel;
  const canvas = document.querySelector('#blueprint');
  const plot = document.querySelector('#plot');
  const modelHost = document.querySelector('#perspective');
  const drawing = document.querySelector('#drawing');
  const heading = document.querySelector('#sheet-title');
  const hint = document.querySelector('#view-hint');
  const viewError = document.querySelector('#view-error');
  const lineToggle = document.querySelector('#line-toggle');
  const viewButtons = [...document.querySelectorAll('[data-view]')];
  const layerButtons = [...document.querySelectorAll('[data-layer]')];
  const metrics = document.querySelector('#measurements');
  const metricsTitle = document.querySelector('#metrics-title');
  const viewNote = document.querySelector('#view-note');

  const meters = (value) => `${value.toFixed(2)} m`;
  const angle = (degrees) => `${degrees >= 0 ? '+' : '−'}${Math.abs(degrees).toFixed(1)}°`;
  const level = (height) => `+${meters(height)}`;
  const count = (value) => value.toLocaleString('ko-KR');
  const horizontal = (zone) => coverage[zone].span.map((degrees) => `${Math.round(degrees)}°`).join('–');
  const widths = tables.map(({ diameter }) => diameter);
  const clearanceMM = `${Math.round(clearance * 1000)} mm`;
  const modelSize = ['홀 폭 × 깊이', `${hall.width} × ${hall.back - hall.front} m`];
  const viewInfo = {
    section: {
      title: 'A–A 단면도', metric: '대표 위치의 화면 중심 각도',
      values: [...Object.values(sightlines).map((shot) => [shot.name, angle(shot.angle)]),
        ['뒤 스탠딩 수평 화면각', horizontal('rear')], ['전체 가상 배치', `${count(capacity.total)}명`]],
      note: '수직 각도는 눈높이를 기준으로 합니다. 점선 면은 곡면 중계 스크린 양끝을 단면에 투영한 범위입니다.',
    },
    audience: {
      title: '2층 평면도 · 공연석', metric: '객석 검토',
      values: [
        ['좌석 배치', `${count(seatCount)}석 · ${rows.length}열`], ['첫 열 바닥', level(audience.level)], ['열 간격', meters(audience.step)],
        ['첫 열 → 무대 주시점', meters(audience.first)], ['돔 수평 화면각', horizontal('seats')],
        ['대표 무대 시야 C값', clearanceMM], ['통로 최대 단높이', `${Math.round(maxAisleRise * 1000)} mm`],
        ['3층 아래 최소 여유 높이*', meters(lounge.level - lounge.slab - rows.at(-1).height)],
      ],
      note: '*겹치는 구간의 맨 뒤 좌석 바닥과 라운지 슬래브 하단 사이입니다. 첫 열 앞쪽의 낮은 통로로 난간이 무대 시선을 가리지 않게 했습니다.',
    },
    lounge: {
      title: '3층 평면도 · 파티 라운지', metric: '라운지 동선 검토',
      values: [
        ['원형 테이블', `${tables.length}개`], ['가상 테이블 관객', `${capacity.lounge}명`], ['난간 관람 연출', `${railGuests.length}명`],
        ['음식 매대·바', `${market.length}곳`],
        ['테이블 지름', `${Math.min(...widths).toFixed(1)}–${Math.max(...widths).toFixed(1)} m`],
        ['난간 관람 띠', meters(lounge.viewingDepth)], ['순환 통로 폭', meters(lounge.partyAisle)],
        ['테이블 사이 가로 통로', meters(lounge.crossAisle)],
        ['테이블 가장자리 여유', meters(lounge.tableClearance)],
        ['라운지 바닥', level(lounge.level)], ['난간에서 상부 화면각', horizontal('lounge')],
      ],
      note: '난간의 관람 공간과 테이블 구역을 구분했습니다. 테이블 사이 가운데 통로를 따라가면 뒤편 매대와 픽업 공간이 나옵니다.',
    },
    ground: {
      title: '1층 평면도 · 스탠딩', metric: '스탠딩 검토',
      values: [
        modelSize, ['가상 스탠딩 배치', `${count(capacity.standing)}명`], ['무대 단차', meters(stage.height)],
        ['후면 중계 길이 × 높이', `${screens.relay.length.toFixed(1)} × ${(screens.relay.top - screens.relay.bottom).toFixed(2)} m`],
        ['뒤 스탠딩 수평 화면각', horizontal('rear')], ['앞 스탠딩 수평 화면각', horizontal('front')],
      ],
      note: '점선은 무대 뒤 중앙과 양쪽에서 가장 가까운 중계 영역을 보는 시선입니다. 화면각은 곡면 양끝이 눈에서 이루는 각도입니다.',
    },
    perspective: {
      title: '3D 배치 모형', metric: '공간 치수',
      values: [modelSize, ['가상 배치 합계', `${count(capacity.total)}명`], ['천장 높이', meters(hall.height)],
        ['2층 첫 열', level(audience.level)], ['3층 라운지', level(lounge.level)]],
      note: '스탠딩, 계단식 객석, 라운지와 서로 다른 높이의 화면을 한 모형에서 확인할 수 있습니다.',
    },
  };

  const createView = () => ({ x: 0, y: 0, zoom: 1, yaw: 1.47, pitch: .60 });
  const views = Object.fromEntries(Object.keys(viewInfo).map((key) => [key, createView()]));
  let currentView = 'section';
  let showSightlines = true;
  let selected = null;
  let perspective;
  let drag;
  let pendingFrame = false;
  let perspectiveError = false;

  function redraw() {
    if (pendingFrame) return;
    pendingFrame = true;
    requestAnimationFrame(() => {
      pendingFrame = false;
      if (currentView === 'section') concertViews.renderSection(canvas, views.section, selected, showSightlines);
      else if (currentView === 'perspective') perspective?.render(views.perspective, selected);
      else concertViews.renderPlan(canvas, views[currentView], currentView, selected);
    });
  }

  function updatePanel() {
    const is3D = currentView === 'perspective';
    const { title, metric, values, note } = viewInfo[currentView];
    heading.textContent = title;
    canvas.setAttribute('aria-label', '콘서트홀 ' + title);
    hint.textContent = is3D ? '드래그로 회전 · 스크롤로 확대·축소' : '드래그로 도면 이동 · 스크롤로 확대·축소';
    lineToggle.hidden = currentView !== 'section';
    lineToggle.setAttribute('aria-pressed', String(showSightlines));
    modelHost.hidden = !is3D;
    canvas.hidden = is3D;
    viewError.hidden = !is3D || !perspectiveError;
    for (const button of layerButtons) button.setAttribute('aria-pressed', String(button.dataset.layer === selected));
    metricsTitle.textContent = metric;
    viewNote.textContent = note;
    metrics.replaceChildren(...values.map(([label, value]) => {
      const row = document.createElement('div');
      const title = document.createElement('dt');
      const measure = document.createElement('dd');
      title.textContent = label;
      measure.textContent = value;
      row.append(title, measure);
      return row;
    }));
  }

  function showMode(mode) {
    drag = undefined;
    currentView = mode;
    if (mode !== 'section' && mode !== 'perspective') {
      const compatible = { ground: ['stage', 'standing'], audience: ['audience'], lounge: ['lounge'] };
      if (selected !== 'screens' && !compatible[mode].includes(selected)) selected = null;
    }
    for (const button of viewButtons) {
      const active = button.dataset.view === mode;
      button.setAttribute('aria-selected', String(active));
      button.tabIndex = active ? 0 : -1;
      if (active) drawing.setAttribute('aria-labelledby', button.id);
    }
    if (mode === 'perspective' && !perspective && !perspectiveError) {
      try {
        perspective = createConcertPerspective(modelHost);
      } catch (error) {
        perspectiveError = true;
        viewError.textContent = '3D 보기를 열 수 없습니다. WebGL 2를 지원하는 브라우저에서 다시 열어주세요.';
        console.error(error);
      }
    }
    updatePanel();
    redraw();
  }

  for (const button of viewButtons) {
    button.addEventListener('click', () => showMode(button.dataset.view));
    button.addEventListener('keydown', (event) => {
      const previous = viewButtons.indexOf(button);
      const last = viewButtons.length - 1;
      const active = { ArrowLeft: (previous + last) % viewButtons.length, ArrowRight: (previous + 1) % viewButtons.length, Home: 0, End: last }[event.key];
      if (active === undefined) return;
      event.preventDefault();
      showMode(viewButtons[active].dataset.view);
      viewButtons[active].focus();
    });
  }
  lineToggle.addEventListener('click', () => {
    showSightlines = !showSightlines;
    lineToggle.setAttribute('aria-pressed', String(showSightlines));
    redraw();
  });
  for (const button of layerButtons) {
    button.addEventListener('click', () => {
      const layer = button.dataset.layer;
      selected = selected === layer ? null : layer;
      const relatedPlan = { stage: 'ground', standing: 'ground', audience: 'audience', lounge: 'lounge' }[selected];
      if (relatedPlan && currentView !== 'section' && currentView !== 'perspective') showMode(relatedPlan);
      else {
        updatePanel();
        redraw();
      }
    });
  }

  function zoom(factor) {
    const view = views[currentView];
    view.zoom = Math.max(.45, Math.min(4, view.zoom * factor));
    redraw();
  }
  plot.addEventListener('wheel', (event) => {
    if (event.target.tagName !== 'CANVAS' || !event.deltaY) return;
    event.preventDefault();
    zoom(event.deltaY < 0 ? 1.13 : 1 / 1.13);
  }, { passive: false });
  document.querySelector('#zoom-in').addEventListener('click', () => zoom(1.2));
  document.querySelector('#zoom-out').addEventListener('click', () => zoom(1 / 1.2));
  document.querySelector('#reset-view').addEventListener('click', () => {
    views[currentView] = createView();
    redraw();
  });

  function moveView(x, y) {
    const view = views[currentView];
    if (currentView === 'perspective') {
      view.yaw -= x * .008;
      view.pitch = Math.max(.09, Math.min(1.47, view.pitch + y * .008));
    } else {
      view.x += x;
      view.y += y;
    }
    redraw();
  }
  plot.addEventListener('pointerdown', (event) => {
    if (event.target.tagName !== 'CANVAS' || event.button !== 0 || drag) return;
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY };
    plot.setPointerCapture(event.pointerId);
  });
  plot.addEventListener('pointermove', (event) => {
    if (event.pointerId !== drag?.id) return;
    moveView(event.clientX - drag.x, event.clientY - drag.y);
    drag.x = event.clientX;
    drag.y = event.clientY;
  });
  plot.addEventListener('lostpointercapture', (event) => {
    if (event.pointerId === drag?.id) drag = undefined;
  });
  plot.addEventListener('keydown', (event) => {
    if (event.target !== plot) return;
    const direction = { ArrowLeft: [-24, 0], ArrowRight: [24, 0], ArrowUp: [0, -24], ArrowDown: [0, 24] }[event.key];
    if (!direction) return;
    event.preventDefault();
    moveView(...direction);
  });
  new ResizeObserver(redraw).observe(plot);
  showMode('section');
})();
