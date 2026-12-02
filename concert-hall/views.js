const concertViews = (() => {
  const {
    planScale, hall, stage, focus, audience, lounge, colors, footprint, rectangle, stageOutline, stageEdges, standing,
    standingSection, rows, audienceFront, audienceGuard, audienceEntry, audienceApron, audienceAisles, loungeOutline,
    railPoints, viewingStrip, viewingEdge, partyRoute, partyCrossRoute, tables, railGuests, market, screens, sightlines,
  } = concertModel;
  const paper = '#071727';
  const outline = '#7098b9';
  const marks = '#a5c7df';

  function drawing(canvas, camera, center, extent) {
    const { clientWidth: width, clientHeight: height } = canvas;
    const density = Math.min(devicePixelRatio || 1, 2);
    if (canvas.width !== Math.round(width * density)) canvas.width = Math.round(width * density);
    if (canvas.height !== Math.round(height * density)) canvas.height = Math.round(height * density);
    const pen = canvas.getContext('2d');
    const scale = Math.min(width / extent[0], height / extent[1]) * camera.zoom;
    if (!scale) return null;
    pen.setTransform(density, 0, 0, density, 0, 0);
    pen.lineJoin = 'round';
    pen.fillStyle = paper;
    pen.fillRect(0, 0, width, height);
    const left = width / 2 + camera.x - center[0] * scale;
    const top = height / 2 + camera.y - center[1] * scale;
    const point = ([x, y]) => [left + x * scale, top + y * scale];

    function paint({ fill, color, weight = 1, dash = [] }) {
      if (fill) {
        pen.fillStyle = fill;
        pen.fill();
      }
      if (color) {
        pen.lineWidth = weight;
        pen.strokeStyle = color;
        pen.setLineDash(dash);
        pen.stroke();
        pen.setLineDash([]);
      }
    }
    function polygon(vertices, style = {}) {
      pen.beginPath();
      pen.moveTo(...point(vertices[0]));
      for (const vertex of vertices.slice(1)) pen.lineTo(...point(vertex));
      if (style.close !== false) pen.closePath();
      paint(style);
    }
    const line = (start, end, color, weight = 1, dash = []) =>
      polygon([start, end], { color, weight, dash, close: false });
    function circle(at, radius, style) {
      pen.beginPath();
      pen.arc(...point(at), radius * scale, 0, Math.PI * 2);
      paint(style);
    }
    function textAt(label, at, { color = marks, size = 12, align = 'center', offset = 0, angle = 0 } = {}) {
      pen.save();
      pen.translate(...point(at));
      pen.rotate(angle);
      pen.font = `650 ${size}px "Malgun Gothic", "Noto Sans KR", system-ui, sans-serif`;
      pen.textAlign = align;
      pen.textBaseline = 'middle';
      pen.lineJoin = 'round';
      pen.lineWidth = 3.5;
      pen.strokeStyle = paper;
      pen.strokeText(label, 0, offset);
      pen.fillStyle = color;
      pen.fillText(label, 0, offset);
      pen.restore();
    }
    function dimension(from, to, offset, label, vertical = false) {
      const tick = 3.6 / scale;
      const anchor = (along, across) => vertical ? [across, along] : [along, across];
      line(anchor(from, offset), anchor(to, offset), marks);
      for (const end of [from, to]) line(anchor(end - tick, offset + tick), anchor(end + tick, offset - tick), marks);
      textAt(label, anchor((from + to) / 2, offset), { offset: -10, size: 11, angle: vertical ? -Math.PI / 2 : 0 });
    }
    function grid() {
      for (const [size, color] of [[1, '#162b4185'], [5, '#28465f99']]) {
        if (scale * size < 6) continue;
        pen.beginPath();
        for (let x = left % (scale * size); x < width; x += scale * size) {
          pen.moveTo(x, 0);
          pen.lineTo(x, height);
        }
        for (let y = top % (scale * size); y < height; y += scale * size) {
          pen.moveTo(0, y);
          pen.lineTo(width, y);
        }
        paint({ color });
      }
    }
    function scaleBar() {
      const span = scale > 23 ? 2 : 5;
      const length = scale * span;
      const x = 17, y = height - 19;
      pen.fillStyle = paper;
      pen.fillRect(x - 7, y - 25, length + 14, 34);
      pen.beginPath();
      pen.moveTo(x, y);
      pen.lineTo(x + length, y);
      for (const end of [x, x + length]) {
        pen.moveTo(end, y - 5);
        pen.lineTo(end, y + 3);
      }
      paint({ color: marks });
      pen.fillStyle = marks;
      pen.font = '11px ui-monospace, monospace';
      pen.textAlign = 'center';
      pen.textBaseline = 'alphabetic';
      pen.fillText(`${span} m`, x + length / 2, y - 8);
    }
    return { pen, scale, point, grid, scaleBar, polygon, line, circle, textAt, dimension };
  }

  function tint(layer, selected, fill = '27') {
    const color = colors[layer];
    if (selected === layer) return { fill: color + '53', color, weight: 2 };
    if (selected) return { fill: color + '12', color: color + '70' };
    return { fill: color + fill, color: color + 'b2' };
  }

  function planGround(view, selected) {
    const { polygon, line, textAt, circle } = view;
    for (const area of Object.values(standing)) polygon(area, tint('standing', selected));
    for (const edge of Object.values(stageEdges)) polygon(edge, { color: colors.stage, weight: 2, close: false });
    const midpoint = ([from,to]) => (from+to)/2;
    textAt('뒤쪽 스탠딩', [0, midpoint(standingSection.rear)], { color: colors.standing, size: 12 });
    textAt('앞쪽 스탠딩', [0, midpoint(standingSection.front)], { color: colors.standing, size: 13 });
    const { viewer, target } = sightlines.rearSide;
    line([sightlines.rear.viewer.x, sightlines.rear.viewer.y], [sightlines.rear.target.x, sightlines.rear.target.y],
      colors.standing, 1.5, [4, 4]);
    for (const side of [-1, 1]) {
      const start = [Math.abs(viewer.x) * side, viewer.y];
      const end = [Math.abs(target.x) * side, target.y];
      line(start, end, colors.standing + 'cf', 1.25, [4, 4]);
      circle(start, .17, { fill: colors.standing });
    }
    polygon(audienceFront, { color: colors.audience + '54', dash: [3, 4], close: false });
    polygon(screens.relay.outline, { color: colors.screens, weight: selected === 'screens' ? 5 : 3.25, close: false });
    textAt(screens.relay.label, [0, screens.relay.y], { color: colors.screens, size: 11, offset: 13 });
  }

  function planSeating(view, selected) {
    const { pen, point, scale, polygon, textAt, line, circle } = view;
    polygon(audienceApron, { fill: '#2943607d', color: '#5b84a8' });
    for (const tread of audienceEntry) polygon(tread.outline, { fill: '#314d68aa', color: '#8ec9ff36' });
    for (const aisle of audienceAisles) polygon(aisle, { fill: '#0b1c2d', color: '#8ec9ff6b' });
    for (const row of rows) {
      for (const block of row.blocks) polygon(block, tint('audience', selected, '25'));
      for (const tread of row.treads) polygon(tread.outline, { color: '#8ec9ff42' });
      pen.fillStyle = selected && selected !== 'audience' ? '#8ec9ff89' : '#b7dfff';
      for (const seat of row.seats) {
        pen.save();
        pen.translate(...point([seat.x, seat.y]));
        pen.rotate(-seat.angle);
        pen.fillRect(-.225 * scale, -.185 * scale, .45 * scale, .37 * scale);
        pen.restore();
      }
    }
    polygon(audienceFront, { color: colors.audience, weight: 2.25, close: false });
    polygon(audienceGuard, { color: '#afdbff52', weight: 1, close: false });
    polygon(screens.relay.outline, {
      color: selected === 'screens' ? colors.screens : colors.screens + 'aa',
      weight: selected === 'screens' ? 3 : 1.5, dash: [5, 4], close: false,
    });
    textAt('무대 뒤용 곡면 중계', [0, screens.relay.y], { color: colors.screens, size: 11, offset: -12 });
    textAt('1층으로 열린 공간', [0, 2.7 * planScale], { color: '#b6d3e9', size: 12 });
    textAt('뒤쪽 가로 통로', [0, focus.y + rows.at(-1).outer + audience.apron * .68], { color: colors.audience, size: 11, offset: 12 });
    for (const angle of [-.57, .57]) {
      const row = rows[4];
      const start = [row.radius * Math.sin(angle), focus.y + row.radius * Math.cos(angle)];
      line(start, [0, focus.y], colors.audience + '93', 1, [4, 4]);
    }
    circle([0, focus.y], .19, { fill: colors.audience });
  }

  function planLounge(view, selected) {
    const { polygon, textAt, circle, scale } = view;
    polygon(loungeOutline, tint('lounge', selected, '26'));
    polygon(viewingStrip, { fill: '#f4c98e40' });
    polygon(railPoints, { color: colors.lounge, weight: 2.3, close: false });
    polygon(viewingEdge, { color: colors.lounge + 'a9', dash: [3, 4], close: false });
    for (const {x,z} of railGuests) circle([x,z], .25, { fill: '#f5eed8' });
    polygon(partyRoute, { color: '#c2976780', weight: lounge.partyAisle * scale });
    polygon(partyRoute, { color: '#ffe0afbc', weight: 1.15, dash: [4, 4] });
    polygon(partyCrossRoute, { color: '#c2976780', weight: lounge.crossAisle * scale, close: false });
    polygon(partyCrossRoute, { color: '#ffe0afbc', weight: 1.15, dash: [4, 4], close: false });
    for (const shop of market) {
      polygon(shop.queue, { fill: '#122437', color: '#e8bc8288', dash: [3, 3] });
      polygon(shop.outline, { fill: shop.color + '50', color: shop.color });
      textAt(shop.name, [shop.x, shop.y], { color: '#ffe2aa', size: 9 });
    }
    for (const table of tables) {
      circle([table.x, table.y], table.diameter / 2 + lounge.tableClearance, { color: '#f4c98e72', dash: [2, 3] });
      circle([table.x, table.y], table.diameter / 2, { fill: '#bd8150', color: '#ffe4bc', weight: 1.35 });
      circle([table.x, table.y], .09, { fill: '#ffe4bc' });
      for (const stool of table.stools) circle(stool, .24, { fill: '#ab6571' });
    }
    textAt('난간 관람 띠', [0, lounge.railY(0) + .85], { color: colors.lounge, size: 11 });
    textAt('1층으로 열린 공간', [0, lounge.railY(0) - 1.28], { color: '#b6d3e9', size: 12 });
  }

  function renderPlan(canvas, camera, floor, selected) {
    const view = drawing(canvas, camera, [0, (hall.front + hall.back) / 2], [hall.width + 11, hall.back - hall.front + 9]);
    if (!view) return;
    const { grid, scaleBar, polygon, line, textAt, dimension } = view;
    grid();
    polygon(footprint, { fill: '#16324d60', color: outline, weight: 1.7 });
    line([0, hall.front], [0, hall.back], '#b0c8df4d', 1, [8, 4, 2, 4]);
    textAt('A', [0, hall.front], { offset: 11, size: 10 });
    textAt('A', [0, hall.back], { offset: -10, size: 10 });

    const emphasizingScreen = selected === 'screens';
    polygon(screens.main.projection, { fill: floor === 'lounge' ? '#d9aaff16' : '#d9aaff36' });
    polygon(screens.main.baseOutline, {
      color: floor === 'lounge' ? '#d9aaff7d' : colors.screens, weight: emphasizingScreen ? 4 : 2.5,
      dash: floor === 'lounge' ? [4, 4] : [], close: false,
    });
    polygon(screens.main.seamOutline, {
      color: floor === 'lounge' ? colors.screens : '#d9aaff9a', weight: emphasizingScreen ? 4 : 2,
      dash: floor === 'lounge' ? [] : [5, 4], close: false,
    });
    const [, baseY] = screens.main.baseOutline[(screens.main.baseOutline.length - 1) / 2];
    const screenLabel = floor === 'lounge' ? '아래층 돔 스크린 투영' : '메인 돔 스크린 투영';
    textAt(screenLabel, [0, baseY + 2.1], { color: colors.screens, size: 11 });
    if (floor === 'lounge') {
      textAt(screens.high.label, [0, screens.high.y], { color: colors.screens, size: 11, offset: -9 });
    }
    polygon(stageOutline, floor === 'ground'
      ? tint('stage', selected, '41') : { fill: '#4dd6c81a', color: '#6de3d5a1', dash: [4, 3] });
    textAt(floor === 'ground' ? '밴드 무대' : '1층 무대', [0, (stage.back + stage.front) / 2], { color: colors.stage });

    if (floor === 'ground') planGround(view, selected);
    if (floor === 'audience') planSeating(view, selected);
    if (floor === 'lounge') planLounge(view, selected);
    dimension(-hall.width / 2, hall.width / 2, hall.front - 2.75, `${hall.width} m`);
    dimension(hall.front, hall.back, -hall.width / 2 - 1.65, `${hall.back - hall.front} m`, true);
    scaleBar();
  }

  function renderSection(canvas, camera, selected, showLines) {
    const view = drawing(canvas, camera, [(hall.front + hall.back) / 2, -hall.height / 2], [hall.back - hall.front + 9, hall.height + 7]);
    if (!view) return;
    const { grid, scaleBar, polygon, line, circle, textAt, dimension } = view;
    const seatRail = audienceGuard[(audienceGuard.length - 1) / 2][1];
    const railY = lounge.railY(0);
    grid();
    polygon(rectangle(hall.front, -hall.height, hall.back - hall.front, hall.height), { fill: '#172d466e', color: outline, weight: 1.7 });
    line([hall.front, 0], [hall.back, 0], '#b4d2eb', 1.6);
    polygon(rectangle(stage.back, -stage.height, stage.front - stage.back, stage.height), tint('stage', selected, '47'));
    for (const [from, to] of Object.values(standingSection)) {
      polygon(rectangle(from, -.14, to - from, .14), tint('standing', selected, '55'));
    }
    textAt('뒤 스탠딩', [-15.2 * planScale, 0], { offset: -9, color: colors.standing, size: 11 });
    textAt('앞 스탠딩', [1.6 * planScale, 0], { offset: -9, color: colors.standing, size: 11 });
    textAt('무대', [(stage.back + stage.front) / 2, -stage.height / 2], { color: colors.stage, size: 11 });
    const performer = -8.35 * planScale;
    line([performer, -stage.height], [performer, -stage.height - 1.45], colors.stage, 1.4);
    circle([performer, -stage.height - 1.58], .14, { fill: colors.stage });

    for (const row of rows) {
      polygon(rectangle(focus.y + row.inner, -row.height, audience.step, row.slab), tint('audience', selected, '54'));
      line([row.y - .22, -row.height - .47], [row.y + .24, -row.height - .47], colors.audience, 1);
      line([row.y + .24, -row.height - .47], [row.y + .25, -row.height - .94], colors.audience, 1);
      circle([row.y, -row.eye], .116, { fill: colors.audience });
    }
    const last = rows.at(-1);
    polygon(rectangle(focus.y + last.outer, -last.height, audience.apron, audience.slab), tint('audience', selected));
    polygon(rectangle(seatRail, -audience.entryLevel, audience.entryDepth, audience.slab), tint('audience', selected));
    line([seatRail, -audience.entryLevel], [seatRail, -(audience.entryLevel + audience.rail)], colors.audience, 1.6);
    textAt('2층 경사 객석', [(rows[0].y + last.y) / 2, -last.height + .25], { color: colors.audience, size: 12 });

    const loungeEnd = Math.max(...loungeOutline.map(([, y]) => y));
    polygon(rectangle(railY, -lounge.level, loungeEnd - railY, lounge.slab), tint('lounge', selected, '5c'));
    line([railY, -lounge.level], [railY, -(lounge.level + lounge.rail)], colors.lounge, 1.55);
    for (const table of tables.filter(({ x }) => x === 0)) {
      const tableTop = -lounge.level - lounge.tableHeight;
      line([table.y, -lounge.level], [table.y, tableTop], colors.lounge, 1.5);
      line([table.y - table.diameter / 2, tableTop], [table.y + table.diameter / 2, tableTop], colors.lounge, 2);
    }
    textAt('3층 라운지', [21 * planScale, -lounge.level - 2.15], { color: colors.lounge, size: 12 });

    const screenWeight = selected === 'screens' ? 5 : 3;
    const profile = screens.main.section.map(([y, height]) => [y, -height]);
    polygon(profile, { color: colors.screens, weight: screenWeight, close: false });
    const [labelY, labelHeight] = profile[14];
    textAt(screens.main.label, [labelY + 1.1, labelHeight], { color: colors.screens, align: 'left', size: 11, offset: -14 });
    const { high, relay } = screens;
    line([high.y, -high.bottom], [high.y, -high.top], colors.screens, screenWeight);
    circle([high.y, -high.bottom], .15, { fill: paper, color: colors.screens });
    textAt(high.label, [high.y + 1.15, -high.top], { color: colors.screens, align: 'left', size: 11, offset: -8 });
    const relayEdgeY = relay.outline[0][1];
    polygon(rectangle(relayEdgeY, -relay.top, relay.y - relayEdgeY, relay.top - relay.bottom), {
      fill: '#d9aaff1d', color: '#d9aaff78', dash: [4, 3],
    });
    line([relay.y, -relay.bottom], [relay.y, -relay.top], colors.screens, screenWeight);
    textAt(relay.label, [relay.y + .65, -relay.top], { color: colors.screens, align: 'left', size: 11, offset: 14 });

    if (showLines) {
      for (const [key, shot] of Object.entries(sightlines).filter(([zone]) => zone !== 'rearSide')) {
        const color = { front: colors.standing, rear: colors.standing, seats: colors.audience, lounge: colors.lounge }[key];
        line([shot.viewer.y, -shot.viewer.height], [shot.target.y, -shot.target.height], color + 'cf', 1.35, [6, 4]);
        circle([shot.viewer.y, -shot.viewer.height], .15, { fill: color });
      }
      const rearTarget = sightlines.rear.target;
      circle([rearTarget.y, -rearTarget.height], .13, { fill: colors.screens });
      for (const row of [rows[0], last]) {
        line([row.y, -row.eye], [focus.y, -focus.height], colors.audience + 'c7', 1.2, [2, 4]);
      }
      circle([focus.y, -focus.height], .18, { fill: colors.audience });
    }
    dimension(hall.front, hall.back, 2.95, `${hall.back - hall.front} m`);
    dimension(-hall.height, 0, hall.front - 1.35, `${hall.height} m`, true);
    scaleBar();
  }

  return { renderPlan, renderSection };
})();
