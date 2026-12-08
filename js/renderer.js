(function () {
  function align(canvas) {
    const ratio = Math.min(devicePixelRatio || 1, 2);
    const { clientWidth: width, clientHeight: height } = canvas;
    const pixelWidth = Math.max(1, Math.round(width * ratio));
    const pixelHeight = Math.max(1, Math.round(height * ratio));
    if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
      canvas.width = pixelWidth;
      canvas.height = pixelHeight;
    }
    const ctx = canvas.getContext('2d');
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, width, height);
    return { ctx, width, height };
  }

  function tileOutline(x, y, size, shape) {
    const path = new Path2D();
    const gap = Math.min(1.15, size * .07);
    const half = (size - gap) / 2;
    if (shape === 'square' || shape === 'round') {
      path.roundRect(x - half, y - half, half * 2, half * 2, size * (shape === 'round' ? .19 : .095));
    } else if (shape === 'circle') {
      path.arc(x, y, half, 0, Math.PI * 2);
    } else {
      const points = { star: 10, jewel: 4, hex: 6 }[shape];
      for (let point = 0; point < points; point++) {
        const angle = point * Math.PI * 2 / points - Math.PI / 2;
        const radius = shape === 'star' && point % 2 ? half * .54 : half;
        const px = x + Math.cos(angle) * radius;
        const py = y + Math.sin(angle) * radius;
        if (point) path.lineTo(px, py);
        else path.moveTo(px, py);
      }
      path.closePath();
    }
    return path;
  }

  function tile(ctx, x, y, size, color, shape) {
    ctx.fillStyle = color;
    ctx.fill(tileOutline(x, y, size, shape));
  }

  function pixelColors(color) {
    if (color.toLowerCase() === '#000000') {
      return { fill: '#000000', light: '#292b34', shade: '#000000', halo: '#57658166' };
    }
    const rgb = [1, 3, 5].map(offset => parseInt(color.slice(offset, offset + 2), 16));
    const average = rgb.reduce((sum, channel) => sum + channel, 0) / 3;
    const base = rgb.map(channel => Math.max(0, Math.min(255, average + (channel - average) * 1.24 + 7)));
    const light = base.map(channel => channel + (255 - channel) * .39);
    const shade = base.map(channel => channel * .69);
    const glow = base.map(channel => channel + (255 - channel) * .19);
    return {
      fill: 'rgb(' + base.join(',') + ')',
      light: 'rgb(' + light.join(',') + ')',
      shade: 'rgb(' + shade.join(',') + ')',
      halo: 'rgba(' + glow.join(',') + ',.44)',
    };
  }

  function pixelSprite(size, shape, color, ratio) {
    const canvas = document.createElement('canvas');
    const margin = Math.max(2, Math.min(5, size * .22));
    canvas.width = canvas.height = Math.ceil((size + margin * 2) * ratio);
    const ctx = canvas.getContext('2d');
    ctx.scale(ratio, ratio);
    const center = canvas.width / ratio / 2;
    const path = tileOutline(center, center, size, shape);
    const gradient = ctx.createLinearGradient(center - size * .29, center - size * .5,
      center + size * .27, center + size * .5);
    gradient.addColorStop(0, color.light);
    gradient.addColorStop(.27, color.fill);
    gradient.addColorStop(.73, color.fill);
    gradient.addColorStop(1, color.shade);
    ctx.shadowColor = color.halo;
    ctx.shadowBlur = margin * ratio * .9;
    ctx.fillStyle = gradient;
    ctx.fill(path);
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(255,255,255,.27)';
    ctx.lineWidth = Math.min(.75, size * .105);
    ctx.stroke(path);
    return { canvas, extent: canvas.width / ratio };
  }

  function artworkBounds(level) {
    const cells = window.PixelEngine.decode(level);
    let left = level.w;
    let right = 0;
    let top = level.h;
    let bottom = 0;
    for (const [index, cell] of cells.entries()) {
      if (!cell) continue;
      const col = index % level.w;
      const row = Math.floor(index / level.w);
      left = Math.min(left, col);
      right = Math.max(right, col);
      top = Math.min(top, row);
      bottom = Math.max(bottom, row);
    }
    return { left: left - 1, right: right + 1, top: top - 1, bottom, cells };
  }

  function drawBarrier(ctx, board, view, bounds, custom) {
    const { dx, dy, size, frameLeft, frameRight, frameTop: upper, frameBottom: lower, stroke } = view;
    const { left, right, top, bottom, cells } = bounds;
    const frame = stroke;
    const dark = document.documentElement.dataset.theme === 'dark';
    ctx.fillStyle = dark ? '#11182c' : '#101b33';
    ctx.fillRect(frameLeft, upper, frameRight - frameLeft, lower - upper);
    ctx.save();
    ctx.beginPath();
    ctx.rect(frameLeft, upper, frameRight - frameLeft, lower - upper);
    ctx.clip();
    for (let row = top; row <= bottom; row++) {
      const start = row * board.width;
      const y = dy + row * size;
      if (y + size < upper || y > lower) continue;
      for (let col = left; col <= right; col++) {
        const index = start + col;
        const x = dx + col * size;
        if (cells[index] || x + size < frameLeft || x > frameRight) continue;
        if (!board.walls[index] && custom && col > left && col < right && row > top && row < bottom) {
          ctx.fillStyle = dark ? '#172139' : '#172641';
          ctx.fillRect(x, y, size + .15, size + .15);
        }
        if (size >= 8) {
          ctx.strokeStyle = '#7099de25';
          ctx.lineWidth = .55;
          ctx.strokeRect(x, y, size, size);
        }
      }
    }
    ctx.restore();
    // The bottom row of walls records the original openings even after pixels are eaten.
    ctx.beginPath();
    ctx.moveTo(frameLeft + frame, lower);
    ctx.lineTo(frameLeft, lower - frame);
    ctx.lineTo(frameLeft, upper + frame);
    ctx.lineTo(frameLeft + frame, upper);
    ctx.lineTo(frameRight - frame, upper);
    ctx.lineTo(frameRight, upper + frame);
    ctx.lineTo(frameRight, lower - frame);
    ctx.lineTo(frameRight - frame, lower);
    const bottomStart = bottom * board.width;
    let segmentStart = frameLeft + frame;
    for (let col = left + 1; col < right; col++) {
      if (!cells[bottomStart + col]) continue;
      const openingLeft = Math.min(frameRight - frame, Math.max(segmentStart, dx + col * size));
      if (openingLeft > segmentStart) {
        ctx.moveTo(segmentStart, lower);
        ctx.lineTo(openingLeft, lower);
      }
      segmentStart = Math.min(frameRight - frame, Math.max(segmentStart, dx + (col + 1) * size));
    }
    if (segmentStart < frameRight - frame) {
      ctx.moveTo(segmentStart, lower);
      ctx.lineTo(frameRight - frame, lower);
    }
    for (const [weight, color] of [[2.5, '#0b1332'], [1.5, '#8497af'], [.58, '#e8f4fc']]) {
      ctx.lineWidth = frame * weight;
      ctx.strokeStyle = color;
      ctx.stroke();
    }
  }

  const zoomLevels = [
    { scale: .82, frame: .82 },
    { scale: 1, frame: .95 },
    { scale: 1.75, frame: 1 },
  ];

  class Renderer {
    constructor(stage) {
      this.stage = stage;
      this.canvas = stage.querySelector('#board');
      this.effects = stage.querySelector('#effects');
      this.particles = [];
      this.travelers = [];
      this.zoomIndex = 1;
      this.panX = 0;
      this.panY = 0;
    }

    get canPan() { return this.zoomIndex > 1; }
    get canZoomIn() { return this.zoomIndex < zoomLevels.length - 1; }
    get canZoomOut() { return this.zoomIndex > 0; }

    changeZoom(step) {
      this.zoomIndex = Math.max(0, Math.min(zoomLevels.length - 1, this.zoomIndex + step));
      this.panX = this.panY = 0;
    }

    panBoard(dx, dy) {
      this.panX += dx;
      this.panY += dy;
    }

    board(level, board, shape) {
      const { ctx, width, height } = align(this.canvas);
      if (this.boundsLevel !== level) {
        this.boundsLevel = level;
        this.bounds = artworkBounds(level);
      }
      const { left, right, top, bottom } = this.bounds;
      const custom = level.category === 'customLevel';
      const inset = Math.min(5, width * .02);
      const zoom = zoomLevels[this.zoomIndex];
      const availableWidth = width - 2 * inset;
      const availableHeight = height - 2 * inset;
      const frameWidth = availableWidth * zoom.frame;
      const frameHeight = availableHeight * zoom.frame;
      const frameLeft = (width - frameWidth) / 2;
      const frameTop = (height - frameHeight) / 2;
      const frameRight = frameLeft + frameWidth;
      const frameBottom = frameTop + frameHeight;
      const columns = right - left + 1;
      const rows = bottom - top + 1;
      const fit = zoomLevels[1].frame;
      const base = Math.min((availableWidth * fit - 2) / columns, (availableHeight * fit - 2) / rows);
      const size = base * zoom.scale;
      const maxPanX = Math.max(0, (columns * size - frameWidth) / 2);
      const maxPanY = Math.max(0, (rows * size - frameHeight) / 2);
      this.panX = Math.max(-maxPanX, Math.min(maxPanX, this.panX));
      this.panY = Math.max(-maxPanY, Math.min(maxPanY, this.panY));
      const dx = (width - size * (left + right + 1)) / 2 + this.panX;
      const dy = this.canPan && maxPanY
        ? (height - size * (top + bottom + 1)) / 2 + this.panY
        : frameBottom - 1 - (bottom + 1) * size;
      const stroke = Math.min(4, inset * .73) * zoom.frame;
      const view = { width, height, dx, dy, size, inset, frameLeft, frameRight, frameTop, frameBottom, stroke };
      const ratio = Math.min(devicePixelRatio || 1, 2);
      const spriteKey = [size, shape, ratio].join(':');
      if (this.spriteLevel !== level || this.spriteKey !== spriteKey) {
        this.spriteLevel = level;
        this.spriteKey = spriteKey;
        this.swatches = new Map(level.colors.map(color => [color, pixelColors(color)]));
        this.sprites = level.colors.map(color => pixelSprite(size, shape, this.swatches.get(color), ratio));
      }
      if (this.terrainLevel !== level || this.terrainSize !== size ||
          this.terrainTheme !== document.documentElement.dataset.theme || this.terrainX !== dx || this.terrainY !== dy ||
          this.terrain.width !== this.canvas.width || this.terrain.height !== this.canvas.height) {
        this.terrain ??= document.createElement('canvas');
        this.terrain.width = this.canvas.width;
        this.terrain.height = this.canvas.height;
        const terrainCtx = this.terrain.getContext('2d');
        terrainCtx.setTransform(ctx.getTransform());
        drawBarrier(terrainCtx, board, view, this.bounds, custom);
        this.terrainLevel = level;
        this.terrainSize = size;
        this.terrainX = dx;
        this.terrainY = dy;
        this.terrainTheme = document.documentElement.dataset.theme;
      }
      ctx.save();
      ctx.resetTransform();
      ctx.drawImage(this.terrain, 0, 0);
      ctx.restore();
      this.layout = view;
      ctx.save();
      ctx.beginPath();
      ctx.rect(frameLeft, frameTop, frameWidth, frameHeight);
      ctx.clip();
      for (let index = 0; index < board.cells.length; index++) {
        const color = board.cells[index];
        if (!color) continue;
        const x = dx + (index % level.w + .5) * size;
        const y = dy + (Math.floor(index / level.w) + .5) * size;
        if (x + size / 2 < frameLeft || x - size / 2 > frameRight ||
            y + size / 2 < frameTop || y - size / 2 > frameBottom) continue;
        if (custom && (shape === 'square' || shape === 'round')) {
          const left = Math.round((x - size / 2) * ratio) / ratio;
          const top = Math.round((y - size / 2) * ratio) / ratio;
          const right = Math.round((x + size / 2) * ratio) / ratio;
          const bottom = Math.round((y + size / 2) * ratio) / ratio;
          ctx.fillStyle = level.colors[color - 1];
          if (shape === 'round' && size >= 4) {
            ctx.beginPath();
            ctx.roundRect(left, top, right - left, bottom - top, Math.min(1, size * .11));
            ctx.fill();
          } else ctx.fillRect(left, top, right - left, bottom - top);
        } else {
          const { canvas, extent } = this.sprites[color - 1];
          ctx.drawImage(canvas, x - extent / 2, y - extent / 2, extent, extent);
        }
      }
      ctx.restore();
    }

    point(element, x = .5, y = .5) {
      const area = this.stage.getBoundingClientRect();
      const box = element.getBoundingClientRect();
      return [box.left - area.left + box.width * x, box.top - area.top + box.height * y];
    }

    bite(index, width, color, mouth, shape, duration, onImpact) {
      const { size, dx, dy, frameLeft, frameRight, frameTop, frameBottom } = this.layout;
      const [x, y] = this.point(this.canvas, 0, 0);
      const tileX = dx + (index % width + .5) * size;
      const tileY = dy + (Math.floor(index / width) + .5) * size;
      const from = [x + Math.max(frameLeft, Math.min(frameRight, tileX)),
        y + Math.max(frameTop, Math.min(frameBottom, tileY))];
      const start = performance.now();
      const light = this.swatches.get(color);
      this.particles.push({ from, to: this.point(mouth), size, shape, color: light.fill, light,
        start, duration, kind: 'bite', onImpact });
      this.particles.push({ from, kind: 'ring', color: light.light, start, duration: duration * .65,
        size: Math.max(4, size * .48) });
    }

    burst(element, color, count = 16) {
      const from = this.point(element);
      const start = performance.now();
      this.particles.push({ from, kind: 'ring', color, start, duration: 300, size: 32 });
      for (let i = 0; i < count; i++) {
        const angle = Math.random() * Math.PI * 2;
        const radius = 14 + Math.random() * 34;
        this.particles.push({
          from, to: [from[0] + Math.cos(angle) * radius, from[1] + Math.sin(angle) * radius],
          size: 3 + Math.random() * 6, shape: 'square', color: i % 3 ? color : '#fff2cf',
          start, duration: 240 + Math.random() * 180, kind: 'burst',
        });
      }
    }

    launch(element, source, slot, duration) {
      const from = this.point(source);
      const to = this.point(slot.querySelector('.dock-anchor'));
      const via = this.point(this.stage.querySelector('.road'));
      element.classList.add('traveler');
      element.dataset.pose = 'back';
      window.PixelArtwork.character(element, 'back');
      this.stage.append(element);
      const bounds = element.getBoundingClientRect();
      const coat = element.style.getPropertyValue('--coat');
      element.style.transform = 'translate(' + (from[0] - bounds.width / 2) + 'px,' + (from[1] - bounds.height / 2) + 'px)';
      this.travelers.push({
        element, from, to, y: via[1], start: performance.now(), duration, coat,
        halfWidth: bounds.width / 2, halfHeight: bounds.height / 2,
      });
    }

    frame(now) {
      const { ctx } = align(this.effects);
      const burst = [];
      this.particles = this.particles.filter(particle => {
        const t = Math.max(0, (now - particle.start) / particle.duration);
        const { from, to, color, kind, size, shape } = particle;
        if (t >= 1) {
          if (kind === 'bite') {
            particle.onImpact?.();
            burst.push({ from: to, kind: 'ring', color: particle.light.light, start: now, duration: 150, size: Math.max(6, size * .73) });
            for (let i = 0; i < 3; i++) {
              const angle = (i / 3) * Math.PI * 2 + Math.random() * .5;
              const radius = Math.max(8, size * .66);
              burst.push({ from: to, to: [to[0] + Math.cos(angle) * radius, to[1] + Math.sin(angle) * radius],
                kind: 'burst', color: i ? color : particle.light.light, shape: 'square',
                start: now, duration: 130, size: Math.max(1.8, size * .15) });
            }
          }
          return false;
        }
        if (kind === 'ring') {
          ctx.globalAlpha = (1 - t) * .7;
          ctx.strokeStyle = color;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(from[0], from[1], 2 + size * t, 0, Math.PI * 2);
          ctx.stroke();
          return true;
        }
        const dx = to[0] - from[0];
        const dy = to[1] - from[1];
        if (kind === 'bite') {
          this.flight(ctx, particle, t, dx, dy);
        } else {
          const travel = 1 - (1 - t) ** 3;
          const x = from[0] + dx * travel;
          const y = from[1] + dy * travel - Math.sin(Math.PI * travel) * 13;
          ctx.save();
          ctx.globalAlpha = 1 - t;
          ctx.translate(x, y);
          ctx.rotate(t * 4);
          tile(ctx, 0, 0, size * (1 - .64 * t), color, shape);
          ctx.restore();
        }
        return true;
      });
      this.particles.push(...burst);
      this.travelers = this.travelers.filter(({ element, from, to, y, start, duration, coat, halfWidth, halfHeight }) => {
        const t = Math.max(0, (now - start) / duration);
        if (t >= 1) {
          element.remove();
          this.particles.push({ from: to, kind: 'ring', color: coat, start: now, duration: 220, size: 20 });
          return false;
        }
        let x = from[0];
        let height = y;
        let tilt = 0;
        let stretch = 1;
        let pose;
        if (t < .27) {
          const walk = t / .27;
          pose = 'back';
          height = from[1] + (y - from[1]) * walk;
          stretch = 1 + Math.sin(walk * Math.PI * 5) * .07;
        } else if (t < .66) {
          pose = to[0] < from[0] ? 'left' : 'right';
          const roll = (t - .27) / .39;
          const ease = roll * roll * (3 - 2 * roll);
          x += (to[0] - x) * ease;
          height -= Math.sin(roll * Math.PI * 3) ** 2 * 4;
          tilt = Math.sign(to[0] - from[0]) * Math.sin(roll * Math.PI) * 12;
          for (let i = 1; i <= 3; i++) {
            ctx.globalAlpha = .31 / i;
            tile(ctx, x - Math.sign(tilt) * (9 + 6 * i), y + 5, 6 - i, coat, 'square');
          }
        } else {
          x = to[0];
          const jump = (t - .66) / .34;
          pose = jump > .83 ? 'front' : 'jump';
          height += (to[1] - y) * jump - Math.sin(Math.PI * jump) * 27;
          stretch = 1 + Math.sin(jump * Math.PI * 2) * .12;
        }
        if (element.dataset.pose !== pose) element.dataset.pose = pose;
        const animation = pose === 'left' || pose === 'right' ? 'walk' : pose === 'front' ? 'idle' : pose;
        const progress = animation === 'walk' ? (((t - .27) / .39) * 2) % 1 :
          animation === 'jump' ? (t - .66) / .34 : 0;
        window.PixelArtwork.character(element, animation, progress, pose === 'left');
        element.style.transform = 'translate(' + (x - halfWidth) + 'px,' + (height - halfHeight) +
          'px) rotate(' + tilt + 'deg) scale(' + (2 - stretch) + ',' + stretch + ')';
        return true;
      });
      ctx.globalAlpha = 1;
    }

    flight(ctx, particle, t, dx, dy) {
      const { from, size, shape, light } = particle;
      const travel = t * t * (.54 + .46 * t);
      const arc = Math.min(33, Math.hypot(dx, dy) * .20);
      const point = u => [from[0] + dx * u, from[1] + dy * u - Math.sin(Math.PI * u) * arc];
      const [x, y] = point(travel);
      ctx.save();
      const tailStart = Math.max(0, travel - .23);
      const [tailX, tailY] = point(tailStart);
      if (travel > .02) {
        const glow = ctx.createLinearGradient(tailX, tailY, x, y);
        glow.addColorStop(0, 'transparent');
        glow.addColorStop(1, light.fill);
        ctx.beginPath();
        ctx.moveTo(tailX, tailY);
        for (let step = 1; step <= 7; step++) {
          ctx.lineTo(...point(tailStart + (travel - tailStart) * step / 7));
        }
        ctx.lineCap = 'round';
        ctx.strokeStyle = glow;
        ctx.shadowColor = light.fill;
        ctx.shadowBlur = Math.min(13, Math.max(5, size));
        ctx.lineWidth = Math.max(3, size * .5);
        ctx.globalAlpha = .52;
        ctx.stroke();
        ctx.shadowBlur = 0;
        ctx.lineWidth = Math.max(1, size * .16);
        ctx.globalAlpha = .92;
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      ctx.translate(x, y);
      ctx.rotate(Math.sin(t * Math.PI) * .32);
      ctx.shadowColor = light.halo;
      ctx.shadowBlur = Math.max(4, Math.min(15, size * .75));
      const body = tileOutline(0, 0, Math.max(2, size * (1.07 - t * .62)), shape);
      ctx.fillStyle = light.fill;
      ctx.fill(body);
      ctx.shadowBlur = 0;
      ctx.strokeStyle = light.light;
      ctx.lineWidth = Math.max(.55, Math.min(1.25, size * .105));
      ctx.stroke(body);
      ctx.restore();
    }

    delay(elapsed) {
      for (const particle of this.particles) particle.start += elapsed;
      for (const traveler of this.travelers) traveler.start += elapsed;
    }

    clear() {
      for (const animation of this.travelers) animation.element.remove();
      this.travelers = [];
      this.particles = [];
      align(this.effects);
    }
  }

  window.PixelRenderer = Renderer;
})();
