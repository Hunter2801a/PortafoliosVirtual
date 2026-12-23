/*
 * Paisaje de fondo: lago, montañas lejanas y un sakura que entra desde la derecha.
 * Todo se dibuja por código (sin imágenes). Las capas fijas se pre-renderizan una vez
 * por tema/tamaño y en cada frame solo se componen, ondulan y animan los pétalos.
 */
(function () {
    const canvas = document.getElementById('sakura-scene');
    if (!canvas) {
        return;
    }

    const ctx = canvas.getContext('2d');
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const PALETTES = {
        light: {
            petals: ['#d9692c', '#e8894f', '#f2a873', '#f8c9a6'],
            trunk: '#5a443a',
            ground: '#7ea9a2',
            stone: '#a9c3bf',
            grass: '#3f7d73',
            mountainFar: 'rgba(15, 118, 110, 0.12)',
            mountainNear: 'rgba(15, 118, 110, 0.20)',
            shore: 'rgba(15, 94, 88, 0.34)',
            waterTop: 'rgba(13, 148, 136, 0.16)',
            waterBottom: 'rgba(13, 148, 136, 0.05)',
            glint: '255, 255, 255',
            ring: '15, 118, 110',
            reflection: 0.34
        },
        dark: {
            petals: ['#a9501f', '#d97742', '#e8935c', '#f4b98f'],
            trunk: '#6b5146',
            ground: '#15403c',
            stone: '#2c5a55',
            grass: '#2f7a6d',
            mountainFar: 'rgba(20, 184, 166, 0.09)',
            mountainNear: 'rgba(20, 184, 166, 0.14)',
            shore: 'rgba(20, 90, 84, 0.55)',
            waterTop: 'rgba(20, 184, 166, 0.13)',
            waterBottom: 'rgba(20, 184, 166, 0.02)',
            glint: '94, 234, 212',
            ring: '94, 234, 212',
            reflection: 0.3
        }
    };

    const BASE = 0.8; // línea de agua usada al pre-renderizar las capas
    let width = 0;
    let height = 0;
    let dpr = 1;
    let palette = PALETTES.light;
    let layers = null;
    let canopy = [];
    let petals = [];
    let rings = [];
    let scrollTarget = 0;
    let scrollNow = 0;
    let lastFrame = 0;

    // Generador con semilla: el árbol sale igual en cada carga y al cambiar de tema
    function seeded(seed) {
        return function () {
            seed = (seed * 16807) % 2147483647;
            return (seed - 1) / 2147483646;
        };
    }

    function createLayer() {
        const layer = document.createElement('canvas');
        layer.width = Math.round(width * dpr);
        layer.height = Math.round(height * dpr);
        const layerCtx = layer.getContext('2d');
        layerCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
        return { canvas: layer, ctx: layerCtx };
    }

    function drawRidge(target, color, amplitude, step, rand) {
        const baseY = height * BASE;
        target.fillStyle = color;
        target.beginPath();
        target.moveTo(0, baseY);
        let y = baseY - amplitude * 0.5;
        target.lineTo(0, y);
        for (let x = 0; x < width + step; x += step) {
            const nextY = baseY - amplitude * (0.25 + rand() * 0.75);
            target.quadraticCurveTo(x + step * 0.5, Math.min(y, nextY) - amplitude * 0.12, x + step, nextY);
            y = nextY;
        }
        target.lineTo(width + step, baseY);
        target.closePath();
        target.fill();
    }

    function buildLand() {
        const land = createLayer();
        const rand = seeded(11);
        const baseY = height * BASE;

        drawRidge(land.ctx, palette.mountainFar, height * 0.17, Math.max(140, width / 6), rand);
        drawRidge(land.ctx, palette.mountainNear, height * 0.085, Math.max(90, width / 10), rand);

        // Arboleda de la orilla lejana
        land.ctx.fillStyle = palette.shore;
        for (let x = 0; x < width; x += 7) {
            const radius = 2 + rand() * 6 + Math.max(0, Math.sin(x * 0.012)) * 4;
            land.ctx.beginPath();
            land.ctx.arc(x, baseY - radius * 0.4, radius, Math.PI, 0);
            land.ctx.fill();
        }
        return land.canvas;
    }

    // Rama o raíz que se afina: polígono relleno alrededor de una curva cuadrática
    function limb(target, from, control, to, startWidth, endWidth) {
        const points = [];
        const left = [];
        const right = [];
        const steps = 18;
        for (let i = 0; i <= steps; i++) {
            const t = i / steps;
            const u = 1 - t;
            const x = u * u * from.x + 2 * u * t * control.x + t * t * to.x;
            const y = u * u * from.y + 2 * u * t * control.y + t * t * to.y;
            const dx = u * (control.x - from.x) + t * (to.x - control.x);
            const dy = u * (control.y - from.y) + t * (to.y - control.y);
            const length = Math.hypot(dx, dy) || 1;
            const half = (endWidth + (startWidth - endWidth) * Math.pow(u, 1.25)) / 2;
            left.push({ x: x - (dy / length) * half, y: y + (dx / length) * half });
            right.push({ x: x + (dy / length) * half, y: y - (dx / length) * half });
            if (i > 0) {
                points.push({ x, y });
            }
        }
        target.beginPath();
        left.concat(right.reverse()).forEach((point, i) => {
            if (i === 0) {
                target.moveTo(point.x, point.y);
            } else {
                target.lineTo(point.x, point.y);
            }
        });
        target.closePath();
        target.fill();
        return points;
    }

    // Suelo de la orilla: tapa la punta de las raíces para que el árbol quede plantado
    function drawShore(target, at, size, rand) {
        const start = at(-0.44, 0.014);
        const crestControl = at(-0.14, -0.07);
        const crest = at(0.12, -0.055);
        const end = at(0, -0.085);
        target.fillStyle = palette.ground;
        target.beginPath();
        target.moveTo(start.x, start.y);
        target.quadraticCurveTo(crestControl.x, crestControl.y, crest.x, crest.y);
        target.lineTo(width, end.y);
        target.lineTo(width, start.y);
        target.quadraticCurveTo(at(-0.1, 0.035).x, at(-0.1, 0.035).y, start.x, start.y);
        target.fill();
    }

    // Piedras y matas de pasto en la base
    function drawUndergrowth(target, at, size, rand) {
        [[-0.2, -0.012, 0.026], [-0.155, -0.004, 0.016], [0.105, -0.022, 0.032], [0.16, -0.012, 0.018]].forEach(([x, y, r]) => {
            const center = at(x, y);
            target.fillStyle = palette.stone;
            target.beginPath();
            target.ellipse(center.x, center.y, r * size, r * size * 0.55, 0, 0, Math.PI * 2);
            target.fill();
        });
        target.strokeStyle = palette.grass;
        target.lineWidth = 1.4;
        target.lineCap = 'round';
        for (let tuft = 0; tuft < 26; tuft++) {
            const x = -0.34 + rand() * 0.58;
            const root = at(x, -0.004 - rand() * 0.022 * (x + 0.4));
            for (let blade = 0; blade < 5; blade++) {
                const lean = (blade - 2) * size * 0.006;
                const tall = size * (0.012 + rand() * 0.02);
                target.beginPath();
                target.moveTo(root.x, root.y);
                target.quadraticCurveTo(root.x + lean * 0.4, root.y - tall * 0.7, root.x + lean, root.y - tall);
                target.stroke();
            }
        }
    }

    // Tronco con base ensanchada, volumen y vetas de corteza
    function drawTrunk(target, at, size, rand) {
        const path = new Path2D();
        const move = (x, y) => path.moveTo(at(x, y).x, at(x, y).y);
        const quad = (cx, cy, x, y) => path.quadraticCurveTo(at(cx, cy).x, at(cx, cy).y, at(x, y).x, at(x, y).y);
        const curve = (ax, ay, bx, by, x, y) => path.bezierCurveTo(at(ax, ay).x, at(ax, ay).y, at(bx, by).x, at(bx, by).y, at(x, y).x, at(x, y).y);

        move(-0.12, -0.022);
        quad(-0.048, -0.045, -0.05, -0.13);
        curve(-0.05, -0.25, -0.09, -0.33, -0.157, -0.428);
        quad(-0.13, -0.455, -0.098, -0.428);
        curve(-0.035, -0.345, 0.055, -0.25, 0.048, -0.13);
        quad(0.045, -0.055, 0.125, -0.03);
        quad(0.02, -0.012, -0.12, -0.022);
        path.closePath();

        target.fillStyle = palette.trunk;
        target.fill(path);

        target.save();
        target.clip(path);
        const volume = target.createLinearGradient(at(-0.11, 0).x, 0, at(0.07, 0).x, 0);
        volume.addColorStop(0, 'rgba(255, 224, 200, 0.22)');
        volume.addColorStop(0.45, 'rgba(255, 224, 200, 0)');
        volume.addColorStop(1, 'rgba(0, 0, 0, 0.34)');
        target.fillStyle = volume;
        target.fillRect(at(-0.2, 0).x, at(0, -0.47).y, size * 0.36, size * 0.48);

        target.lineCap = 'round';
        for (let i = 0; i < 46; i++) {
            const y = -rand() * 0.4;
            const lean = y < -0.24 ? (y + 0.24) * 0.6 : 0;
            const x = -0.055 + rand() * 0.1 + lean;
            const length = 0.03 + rand() * 0.07;
            target.strokeStyle = i % 3 === 0 ? 'rgba(255, 224, 200, 0.2)' : 'rgba(0, 0, 0, 0.26)';
            target.lineWidth = size * (0.002 + rand() * 0.004);
            target.beginPath();
            target.moveTo(at(x, y).x, at(x, y).y);
            target.quadraticCurveTo(
                at(x + 0.012, y - length * 0.5).x, at(x + 0.012, y - length * 0.5).y,
                at(x - 0.008, y - length).x, at(x - 0.008, y - length).y
            );
            target.stroke();
        }
        target.restore();
    }

    function buildTree() {
        const trunk = createLayer();
        const blossoms = [createLayer(), createLayer(), createLayer()];
        const rand = seeded(29);
        const size = Math.min(height * 0.64, width * 0.52);
        const originX = width - Math.min(width * 0.08, 150);
        const originY = height * BASE;
        const at = (x, y) => ({ x: originX + x * size, y: originY + y * size });
        const clusters = [];
        const t = trunk.ctx;

        drawShore(t, at, size, rand);

        t.fillStyle = palette.trunk;
        // Raíces: nacen dentro del tronco y se afinan hasta perderse en la tierra
        [
            [-0.13, -0.035, -0.29, -0.004, 0.05],
            [-0.08, -0.02, -0.17, 0.006, 0.036],
            [-0.04, -0.015, -0.07, 0.008, 0.032],
            [0.04, -0.015, 0.07, 0.006, 0.03],
            [0.12, -0.055, 0.22, -0.022, 0.044]
        ].forEach(([cx, cy, x, y, thickness]) => {
            limb(t, at(x < 0 ? -0.02 : 0.015, -0.085), at(cx, cy), at(x, y), size * thickness, size * 0.002);
        });

        // El árbol usa su propio generador para no alterar la forma de la copa
        const bark = seeded(53);
        drawTrunk(t, at, size, bark);
        drawUndergrowth(t, at, size, bark);
        t.fillStyle = palette.trunk;

        const limbs = [
            [at(-0.13, -0.42), at(-0.34, -0.66), at(-0.72, -0.6), 0.046],
            [at(-0.12, -0.41), at(-0.2, -0.66), at(-0.34, -0.86), 0.042],
            [at(-0.1, -0.39), at(0.02, -0.62), at(-0.06, -0.94), 0.038],
            [at(-0.11, -0.4), at(0.1, -0.54), at(0.16, -0.78), 0.032],
            [at(-0.34, -0.6), at(-0.52, -0.82), at(-0.64, -0.82), 0.02],
            [at(-0.46, -0.62), at(-0.62, -0.5), at(-0.86, -0.46), 0.018]
        ];

        limbs.forEach(([from, control, to, thickness]) => {
            const points = limb(t, from, control, to, size * thickness, size * 0.005);
            for (let i = 5; i < points.length; i += 3) {
                const start = points[i];
                const end = {
                    x: start.x + (rand() - 0.65) * size * 0.19,
                    y: start.y + (rand() - 0.62) * size * 0.17
                };
                limb(t, start, { x: (start.x + end.x) / 2, y: start.y - rand() * size * 0.05 }, end, size * 0.008, size * 0.002);
                clusters.push(start, end);
            }
        });

        canopy = clusters;

        clusters.forEach((center, index) => {
            const layer = blossoms[index % blossoms.length].ctx;
            const radius = size * (0.055 + rand() * 0.05);
            for (let i = 0; i < 95; i++) {
                const angle = rand() * Math.PI * 2;
                const distance = Math.sqrt(rand()) * radius;
                layer.globalAlpha = 0.5 + rand() * 0.45;
                layer.fillStyle = palette.petals[Math.floor(rand() * palette.petals.length)];
                layer.beginPath();
                layer.arc(
                    center.x + Math.cos(angle) * distance * 1.25,
                    center.y + Math.sin(angle) * distance * 0.8,
                    size * (0.004 + rand() * 0.008),
                    0,
                    Math.PI * 2
                );
                layer.fill();
            }
        });

        const merged = createLayer();
        [trunk, ...blossoms].forEach((layer) => {
            merged.ctx.drawImage(layer.canvas, 0, 0, width, height);
        });

        return {
            trunk: trunk.canvas,
            blossoms: blossoms.map((layer) => layer.canvas),
            merged: merged.canvas
        };
    }

    function build() {
        palette = document.documentElement.getAttribute('data-theme') === 'dark' ? PALETTES.dark : PALETTES.light;
        layers = { land: buildLand(), tree: buildTree() };
    }

    function spawnPetal(anywhere) {
        const source = canopy[Math.floor(Math.random() * canopy.length)];
        return {
            x: source.x,
            // Altura relativa a la línea de agua del árbol (negativa = en el aire)
            y: (source.y - height * BASE) * (anywhere ? Math.random() : 1),
            size: Math.random() * 2.6 + 2,
            fall: Math.random() * 0.55 + 0.35,
            drift: -(Math.random() * 0.7 + 0.2),
            phase: Math.random() * Math.PI * 2,
            color: Math.floor(Math.random() * 3),
            landing: Math.random() * height * 0.09
        };
    }

    function resetPetals() {
        const count = width < 768 ? 22 : 46;
        petals = Array.from({ length: count }, () => spawnPetal(true));
        rings = [];
    }

    function drawReflection(source, waterline, top, time, alpha) {
        const depth = Math.min(height - top, height * 0.45);
        const strip = 3;
        const sourceLine = height * BASE;

        for (let y = 0; y < depth; y += strip) {
            const sourceY = sourceLine - y * 1.15 - strip;
            if (sourceY < 0 || top + y < waterline) {
                continue;
            }
            const amplitude = 0.8 + (y / depth) * 9;
            const offset = Math.sin(y * 0.11 - time * 1.9) * amplitude + Math.sin(y * 0.037 + time * 0.9) * amplitude * 0.6;
            ctx.globalAlpha = alpha * (1 - y / depth);
            ctx.drawImage(
                source,
                0, sourceY * dpr, source.width, strip * dpr,
                offset, top + y, width, strip
            );
        }
        ctx.globalAlpha = 1;
    }

    function drawGlints(horizon, time) {
        const rand = seeded(97);
        for (let i = 0; i < 70; i++) {
            const depth = rand();
            const y = horizon + 4 + depth * depth * (height - horizon);
            const length = 14 + depth * 90;
            const speed = 6 + depth * 18;
            const x = ((rand() * width + time * speed) % (width + length)) - length;
            const shine = (Math.sin(time * (0.7 + rand()) + i) + 1) / 2;
            ctx.strokeStyle = `rgba(${palette.glint}, ${0.08 + shine * 0.3})`;
            ctx.lineWidth = 0.6 + depth * 1.2;
            ctx.beginPath();
            ctx.moveTo(x, y);
            ctx.quadraticCurveTo(x + length / 2, y + Math.sin(time * 1.6 + i) * 2.5, x + length, y);
            ctx.stroke();
        }
    }

    function drawPetals(waterline, time, step) {
        for (let i = 0; i < petals.length; i++) {
            const petal = petals[i];
            petal.y += petal.fall * step;
            petal.x += (petal.drift + Math.sin(time * 1.4 + petal.phase) * 0.5) * step;

            if (petal.y >= petal.landing || petal.x < -20) {
                rings.push({ x: petal.x, y: petal.landing, age: 0 });
                petals[i] = spawnPetal(false);
                continue;
            }

            ctx.save();
            ctx.translate(petal.x, waterline + petal.y);
            ctx.rotate(Math.sin(time * 1.8 + petal.phase) * 1.2);
            ctx.scale(1, 0.55 + Math.abs(Math.sin(time * 2.2 + petal.phase)) * 0.45);
            ctx.fillStyle = palette.petals[petal.color];
            ctx.beginPath();
            ctx.ellipse(0, 0, petal.size * 1.4, petal.size * 0.85, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
        }

        rings = rings.filter((ring) => ring.age < 1);
        for (const ring of rings) {
            ring.age += 0.012 * step;
            ctx.strokeStyle = `rgba(${palette.ring}, ${Math.max(0, 0.4 * (1 - ring.age))})`;
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.ellipse(ring.x, waterline + ring.y, 3 + ring.age * 26, 1 + ring.age * 6, 0, 0, Math.PI * 2);
            ctx.stroke();
        }
    }

    function render(time, step) {
        // Parallax: el paisaje sube mucho menos que el contenido, y el árbol (cerca) más que las montañas
        const horizon = height * (0.76 - 0.18 * scrollNow);
        const waterline = height * (0.87 - 0.23 * scrollNow);
        const landY = horizon - height * BASE;
        const treeY = waterline - height * BASE;

        ctx.clearRect(0, 0, width, height);

        const water = ctx.createLinearGradient(0, horizon, 0, height);
        water.addColorStop(0, palette.waterTop);
        water.addColorStop(1, palette.waterBottom);
        ctx.fillStyle = water;
        ctx.fillRect(0, horizon, width, height - horizon);

        drawReflection(layers.land, horizon, horizon, time, palette.reflection * 1.6);
        ctx.drawImage(layers.land, 0, landY, width, height);
        drawReflection(layers.tree.merged, horizon, waterline, time, palette.reflection);
        drawGlints(horizon, time);

        ctx.drawImage(layers.tree.trunk, 0, treeY, width, height);
        layers.tree.blossoms.forEach((layer, index) => {
            const swayX = Math.sin(time * 0.8 + index * 2.1) * 2.4;
            const swayY = Math.cos(time * 0.65 + index * 1.7) * 1.3;
            ctx.drawImage(layer, swayX, treeY + swayY, width, height);
        });

        if (!reduceMotion) {
            drawPetals(waterline, time, step);
        }
    }

    function readScroll() {
        const max = document.documentElement.scrollHeight - window.innerHeight;
        scrollTarget = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
    }

    function loop(now) {
        // ~30 fps alcanza para agua y pétalos, y deja CPU libre
        if (now - lastFrame >= 32) {
            const step = Math.min(3, (now - lastFrame) / 16.7);
            lastFrame = now;
            scrollNow += (scrollTarget - scrollNow) * 0.14;
            render(now / 1000, step);
        }
        requestAnimationFrame(loop);
    }

    function renderStill() {
        scrollNow = scrollTarget;
        render(0, 0);
    }

    function resize() {
        width = window.innerWidth;
        height = window.innerHeight;
        dpr = Math.min(window.devicePixelRatio || 1, 1.5);
        canvas.width = Math.round(width * dpr);
        canvas.height = Math.round(height * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        build();
        resetPetals();
        readScroll();
        if (reduceMotion) {
            renderStill();
        }
    }

    let resizeTimer;
    window.addEventListener('resize', () => {
        window.clearTimeout(resizeTimer);
        resizeTimer = window.setTimeout(resize, 180);
    });

    window.addEventListener('scroll', () => {
        readScroll();
        if (reduceMotion) {
            renderStill();
        }
    }, { passive: true });

    window.addEventListener('themechange', () => {
        build();
        if (reduceMotion) {
            renderStill();
        }
    });

    resize();
    scrollNow = scrollTarget;

    if (!reduceMotion) {
        requestAnimationFrame(loop);
    }
})();
