(function () {
    const canvas = document.createElement("canvas");
    canvas.id = "nano-transition-canvas";
    Object.assign(canvas.style, {
        position: "fixed",
        inset: "0",
        width: "100vw",
        height: "100vh",
        pointerEvents: "none",
        zIndex: "9999",
    });

    document.addEventListener("DOMContentLoaded", () => {
        document.body.appendChild(canvas);
    });

    let animId = null;
    window.nanoEnabled = true;

    const HEX_X = [];
    const HEX_Y = [];
    for (let i = 0; i < 6; i++) {
        const a = (Math.PI / 3) * i + Math.PI / 6;
        HEX_X.push(Math.cos(a));
        HEX_Y.push(Math.sin(a));
    }

    function getThemePalette(toDark) {
        const rootStyle = getComputedStyle(document.documentElement);
        const bodyStyle = getComputedStyle(document.body);
        const isDark = document.body.classList.contains("dark");

        const primary = rootStyle.getPropertyValue("--primary").trim() || "#2C4A6E";
        const ochre = rootStyle.getPropertyValue("--ochre").trim() || "#C58B2A";
        const slate = rootStyle.getPropertyValue("--slate").trim() || "#3B5B78";
        const subtle = bodyStyle.getPropertyValue("--bg-subtle").trim() || "#EFECE4";
        const stageBg = rootStyle.getPropertyValue("--stage-bg").trim() || "#181B20";
        const stageSurface = rootStyle.getPropertyValue("--stage-surface").trim() || "#22262D";

        if (toDark) {
            return {
                droplet: stageBg,
                highlight: primary,
                colors: [stageBg, primary, ochre, stageSurface],
            };
        }
        if (isDark) {
            return {
                droplet: primary,
                highlight: ochre,
                colors: ["#121519", primary, ochre, "#22262D"],
            };
        }
        return {
            droplet: primary,
            highlight: ochre,
            colors: [primary, slate, ochre, subtle],
        };
    }

    window.triggerNano = function (event, onSwap, toDark = false, reverse = false) {
        if (!window.nanoEnabled || !canvas.getContext) {
            onSwap();
            return;
        }

        if (animId) cancelAnimationFrame(animId);

        const ctx = canvas.getContext("2d");
        const w = (canvas.width = window.innerWidth);
        const h = (canvas.height = window.innerHeight);

        const originX = event && event.clientX ? event.clientX : w / 2;
        const originY = event && event.clientY ? event.clientY : h / 2;
        const impactX = originX;
        const impactY = h - 8;

        const maxDist = Math.hypot(Math.max(impactX, w - impactX), h) || 1;
        const palette = getThemePalette(toDark);
        const colors = palette.colors;

        const size = 6;
        const stepY = size * 1.5;
        const stepX = size * 1.732;
        const particles = [];

        let row = 0;
        for (let y = -size; y < h + size; y += stepY) {
            const offset = row % 2 === 0 ? 0 : stepX * 0.5;
            row++;
            for (let x = -size; x < w + size; x += stepX) {
                const px = x + offset;
                const dist = Math.hypot(px - impactX, y - impactY);
                const normDist = dist / maxDist;

                particles.push({
                    x: px,
                    y,
                    normDist,
                    cIdx: Math.floor(Math.random() * colors.length),
                    jx: (Math.random() - 0.5) * 8,
                    jy: (Math.random() - 0.5) * 8,
                    dx: (impactX - px) * 0.05,
                    dy: (impactY - y) * 0.05,
                });
            }
        }

        const duration = 1150;
        const start = performance.now();
        let swapped = false;

        function drawDroplet(progress, retract = false) {
            const ease = retract ? 1 - progress * progress : progress * progress;
            const y = originY + (impactY - originY) * ease;
            const stretch = 1 + Math.sin(progress * Math.PI) * 0.9;

            ctx.globalAlpha = 1;
            ctx.fillStyle = palette.droplet;
            ctx.beginPath();
            ctx.ellipse(originX, y, 8 / Math.sqrt(stretch), 10 * stretch, 0, 0, Math.PI * 2);
            ctx.fill();

            ctx.fillStyle = palette.highlight;
            ctx.globalAlpha = 0.85;
            ctx.beginPath();
            ctx.arc(originX - 2, y - 3, 2, 0, Math.PI * 2);
            ctx.fill();
        }

        function drawNanoWave(waveProgress, isReverse) {
            for (let i = 0; i < particles.length; i++) {
                const p = particles[i];
                const delay = (isReverse ? 1 - p.normDist : p.normDist) * 0.52;
                const localT = (waveProgress - delay) / 0.48;
                if (localT <= 0 || localT >= 1) continue;

                const alpha = localT < 0.5 ? localT * 2 : (1 - localT) * 2;
                const scale = isReverse
                    ? (localT < 0.5 ? 1.15 - localT * 0.35 : 0.98 - (localT - 0.5) * 1.4)
                    : (localT < 0.5 ? 0.35 + localT * 1.5 : 1.1 - (localT - 0.5));

                const r = size * scale;
                if (r <= 0.8) continue;

                const drift = localT > 0.5 ? (localT - 0.5) * 2 : 0;
                const cx = isReverse ? p.x + p.dx * localT : p.x + p.jx * drift;
                const cy = isReverse ? p.y + p.dy * localT : p.y + p.jy * drift;

                ctx.globalAlpha = alpha > 1 ? 1 : alpha;
                ctx.fillStyle = colors[p.cIdx];
                ctx.beginPath();
                ctx.moveTo(cx + r * HEX_X[0], cy + r * HEX_Y[0]);
                ctx.lineTo(cx + r * HEX_X[1], cy + r * HEX_Y[1]);
                ctx.lineTo(cx + r * HEX_X[2], cy + r * HEX_Y[2]);
                ctx.lineTo(cx + r * HEX_X[3], cy + r * HEX_Y[3]);
                ctx.lineTo(cx + r * HEX_X[4], cy + r * HEX_Y[4]);
                ctx.lineTo(cx + r * HEX_X[5], cy + r * HEX_Y[5]);
                ctx.closePath();
                ctx.fill();
            }
            ctx.globalAlpha = 1;
        }

        function tick(now) {
            const t = Math.min((now - start) / duration, 1);
            ctx.clearRect(0, 0, w, h);

            if (!reverse) {
                if (t < 0.22) {
                    drawDroplet(t / 0.22, false);
                } else {
                    const waveT = (t - 0.22) / 0.78;
                    if (waveT >= 0.52 && !swapped) {
                        swapped = true;
                        onSwap();
                    }
                    drawNanoWave(waveT, false);
                }
            } else {
                if (t < 0.78) {
                    const waveT = t / 0.78;
                    if (waveT >= 0.48 && !swapped) {
                        swapped = true;
                        onSwap();
                    }
                    drawNanoWave(waveT, true);
                } else {
                    drawDroplet((t - 0.78) / 0.22, true);
                }
            }

            if (t < 1) {
                animId = requestAnimationFrame(tick);
            } else {
                if (!swapped) onSwap();
                ctx.clearRect(0, 0, w, h);
                animId = null;
            }
        }

        animId = requestAnimationFrame(tick);
    };
})();