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

  function tile(ctx, x, y, size, color, shape) {
    const gap = shape === 'square' ? Math.min(.9, size * .065) : size * .09;
    const half = (size - gap) / 2;
    ctx.fillStyle = color;
    if (shape === 'square') {
      ctx.fillRect(x - half, y - half, half * 2, half * 2);
      return;
    }
    ctx.beginPath();
    if (shape === 'round') {
      ctx.roundRect(x - half, y - half, half * 2, half * 2, size * .19);
    } else if (shape === 'circle') {
      ctx.arc(x, y, half, 0, Math.PI * 2);
    } else {
      const points = { star: 10, jewel: 4, hex: 6 }[shape];
      for (let point = 0; point < points; point++) {
        const angle = point * Math.PI * 2 / points - Math.PI / 2;
        const radius = shape === 'star' && point % 2 ? half * .52 : half;
        const px = x + Math.cos(angle) * radius;
        const py = y + Math.sin(angle) * radius;
        if (point) ctx.lineTo(px, py);
        else ctx.moveTo(px, py);
      }
      ctx.closePath();
    }
    ctx.fill();
  }

  function drawBarrier(ctx, board, dx, dy, size, palette) {
    const { width, height, walls } = board;
    const contour = new Path2D();
    const centerX = x => dx + (x + .5) * size;
    const centerY = y => dy + (y + .5) * size;
    function connect(x, y, toX, toY) {
      contour.moveTo(centerX(x), centerY(y));
      contour.lineTo(centerX(toX), centerY(toY));
    }
    for (let y = 1; y < height - 1; y++) {
      for (let x = 1; x < width - 1; x++) {
        const i = y * width + x;
        if (!walls[i]) continue;
        connect(x, y, x + .001, y);
        if (walls[i + 1]) connect(x, y, x + 1, y);
        if (walls[i + width]) connect(x, y, x, y + 1);
        if (!walls[i + width] && walls[i + width + 1] && !walls[i + 1]) connect(x, y, x + 1, y + 1);
        if (!walls[i + width] && walls[i + width - 1] && !walls[i - 1]) connect(x, y, x - 1, y + 1);
      }
    }

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.translate(0, size * .1);
    ctx.strokeStyle = palette.getPropertyValue('--barrier-shadow').trim();
    ctx.lineWidth = size * 1.06;
    ctx.stroke(contour);
    ctx.translate(0, -size * .1);
    const gradient = ctx.createLinearGradient(0, dy, 0, dy + height * size);
    gradient.addColorStop(0, palette.getPropertyValue('--barrier-edge').trim());
    gradient.addColorStop(1, palette.getPropertyValue('--barrier-base').trim());
    ctx.strokeStyle = gradient;
    ctx.lineWidth = size * .89;
    ctx.stroke(contour);
    ctx.translate(0, -size * .12);
    ctx.strokeStyle = palette.getPropertyValue('--barrier-edge').trim();
    ctx.lineWidth = Math.max(1, size * .15);
    ctx.globalAlpha = .55;
    ctx.stroke(contour);
    ctx.restore();
  }

  class Renderer {
    constructor(stage) {
      this.stage = stage;
      this.canvas = stage.querySelector('#board');
      this.effects = stage.querySelector('#effects');
      this.particles = [];
      this.travelers = [];
    }

    board(level, board, shape) {
      const { ctx, width, height } = align(this.canvas);
      const size = Math.min((width - 24) / level.w, (height - 34) / level.h, 19);
      const dx = (width - size * level.w) / 2;
      const dy = (height - size * level.h - 5) / 2;
      if (this.terrainLevel !== level || this.terrainSize !== size ||
          this.terrainTheme !== document.documentElement.dataset.theme || this.terrainX !== dx || this.terrainY !== dy) {
        this.terrain ??= document.createElement('canvas');
        this.terrain.width = this.canvas.width;
        this.terrain.height = this.canvas.height;
        const terrainCtx = this.terrain.getContext('2d');
        terrainCtx.setTransform(ctx.getTransform());
        drawBarrier(terrainCtx, board, dx, dy, size, getComputedStyle(this.canvas));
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
      this.layout = { size, dx, dy };
      for (let index = 0; index < board.cells.length; index++) {
        const color = board.cells[index];
        if (color) tile(ctx, dx + (index % level.w + .5) * size, dy + (Math.floor(index / level.w) + .5) * size, size, level.colors[color - 1], shape);
      }
    }

    point(element, x = .5, y = .5) {
      const area = this.stage.getBoundingClientRect();
      const box = element.getBoundingClientRect();
      return [box.left - area.left + box.width * x, box.top - area.top + box.height * y];
    }

    bite(index, width, color, mouth, shape, duration, onImpact) {
      const { size, dx, dy } = this.layout;
      const [x, y] = this.point(this.canvas, 0, 0);
      this.particles.push({
        from: [x + dx + (index % width + .5) * size, y + dy + (Math.floor(index / width) + .5) * size],
        to: this.point(mouth), size, shape, color, start: performance.now(), duration, kind: 'bite', onImpact,
      });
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
            burst.push({ from: to, kind: 'ring', color, start: now, duration: 130, size: Math.max(8, size) });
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
        const travel = kind === 'burst' ? 1 - (1 - t) ** 3 : t * t * (.65 + .35 * t);
        const dx = to[0] - from[0];
        const dy = to[1] - from[1];
        const x = from[0] + dx * travel;
        const y = from[1] + dy * travel - Math.sin(Math.PI * travel) * (kind === 'burst' ? 13 : 19);
        ctx.globalAlpha = kind === 'burst' ? 1 - t : .98;
        if (kind === 'bite') {
          ctx.beginPath();
          ctx.strokeStyle = color;
          ctx.globalAlpha = (1 - t) * .5;
          ctx.lineWidth = Math.max(1, size * .17);
          ctx.moveTo(x - dx * .045, y - dy * .045);
          ctx.lineTo(x, y);
          ctx.stroke();
          ctx.globalAlpha = 1;
        }
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(t * (kind === 'burst' ? 4 : .42));
        tile(ctx, 0, 0, size * (1 - .64 * t), color, shape);
        ctx.restore();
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
          pose = 'back';
          const rise = t / .27;
          height = from[1] + (y - from[1]) * Math.sin(rise * Math.PI / 2);
          stretch = 1 + Math.sin(rise * Math.PI) * .16;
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
