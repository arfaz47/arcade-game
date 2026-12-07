const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const W = canvas.width, H = canvas.height;

// ---------- State ----------
let state = "start"; // start | playing | paused | gameover
let score = 0, lives = 3, level = 1, bannerTimer = 0;
let best = 0;
try { best = Number(localStorage.getItem("breakoutBest")) || 0; } catch (e) { }

const paddle = { x: W / 2 - 45, y: H - 40, w: 90, h: 14, speed: 7 };
const ball = { x: W / 2, y: H - 60, r: 8, dx: 0, dy: 0, speed: 5, stuck: true };
const keys = { left: false, right: false };
let bricks = [], particles = [], trail = [];

// Each digit = bricks hit points (0 = empty)
const levels = [
    ["11111111", "11111111", "11111111", "11111111", "11111111"],
    ["00111100", "01111110", "11122111", "01111110", "00111100"],
    ["22222222", "11111111", "21212121", "11111111", "22222222"],
];
const palette = ["#ff4d6d", "#ff9f1c", "#ffd60a", "#06d6a0", "#4cc9f0", "#9b5de5"];

// Background stars
const stars = Array.from({ length: 60 }, () => ({
    x: Math.random() * W, y: Math.random() * H,
    r: Math.random() * 1.5 + 0.3, t: Math.random() * Math.PI * 2,
}));

// ---------- Setup helpers ----------
function buildLevel(n) {
    const layout = levels[(n - 1) % levels.length];
    const cols = layout[0].length, margin = 20, gap = 6, top = 70, h = 22;
    const w = (W - margin * 2 - gap * (cols - 1)) / cols;
    bricks = [];
    layout.forEach((row, r) => {
        [...row].forEach((c, i) => {
            if (c === "0") return;
            bricks.push({
                x: margin + i * (w + gap), y: top + r * (h + gap), w, h,
                hp: Number(c), color: palette[r % palette.length],
            });
        });
    });
}

function resetBall() {
    ball.stuck = true;
    ball.dx = 0; ball.dy = 0;
    ball.speed = 5 + (level - 1) * 0.7;
    trail = [];
}

function launchBall() {
    const dir = Math.random() < 0.5 ? -1 : 1;
    ball.dx = dir * ball.speed * 0.4;
    ball.dy = -Math.sqrt(ball.speed ** 2 - ball.dx ** 2);
    ball.stuck = false;
}

function newGame() {
    score = 0; lives = 3; level = 1;
    buildLevel(level);
    resetBall();
    bannerTimer = 90;
    state = "playing";
}

function spawnParticles(x, y, color) {
    for (let i = 0; i < 12; i++) {
        const a = Math.random() * Math.PI * 2, s = Math.random() * 3 + 1;
        particles.push({ x, y, dx: Math.cos(a) * s, dy: Math.sin(a) * s, life: 30, color });
    }
}

// ---------- Input ----------
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

function action() {
    if (state === "start" || state === "gameover") newGame();
    else if (state === "playing" && ball.stuck) launchBall();
}

document.addEventListener("keydown", (e) => {
    if (e.key === "ArrowLeft") keys.left = true;
    if (e.key === "ArrowRight") keys.right = true;
    if (e.code === "Space") { e.preventDefault(); action(); }
    if (e.key === "p" || e.key === "P") {
        if (state === "playing") state = "paused";
        else if (state === "paused") state = "playing";
    }
});
document.addEventListener("keyup", (e) => {
    if (e.key === "ArrowLeft") keys.left = false;
    if (e.key === "ArrowRight") keys.right = false;
});
canvas.addEventListener("mousemove", (e) => {
    const rect = canvas.getBoundingClientRect();
    const mx = (e.clientX - rect.left) * (W / rect.width);
    paddle.x = clamp(mx - paddle.w / 2, 0, W - paddle.w);
});
canvas.addEventListener("click", action);

// ---------- Update ----------
function ballHitsBrick(b) {
    const cx = clamp(ball.x, b.x, b.x + b.w);
    const cy = clamp(ball.y, b.y, b.y + b.h);
    const dx = ball.x - cx, dy = ball.y - cy;
    return dx * dx + dy * dy <= ball.r * ball.r;
}

function updateParticles() {
    particles.forEach((p) => { p.x += p.dx; p.y += p.dy; p.dy += 0.08; p.life--; });
    particles = particles.filter((p) => p.life > 0);
}

function update() {
    updateParticles();
    if (state !== "playing") return;
    if (bannerTimer > 0) bannerTimer--;

    // Paddle
    if (keys.left) paddle.x -= paddle.speed;
    if (keys.right) paddle.x += paddle.speed;
    paddle.x = clamp(paddle.x, 0, W - paddle.w);

    // Ball sits on paddle until launched
    if (ball.stuck) {
        ball.x = paddle.x + paddle.w / 2;
        ball.y = paddle.y - ball.r - 1;
        return;
    }

    // Move + trail
    ball.x += ball.dx;
    ball.y += ball.dy;
    trail.push({ x: ball.x, y: ball.y });
    if (trail.length > 10) trail.shift();

    // Walls
    if (ball.x - ball.r < 0) { ball.x = ball.r; ball.dx = -ball.dx; }
    if (ball.x + ball.r > W) { ball.x = W - ball.r; ball.dx = -ball.dx; }
    if (ball.y - ball.r < 0) { ball.y = ball.r; ball.dy = -ball.dy; }

    // Paddle: bounce angle depends on where the ball lands
    if (ball.dy > 0 && ball.y + ball.r >= paddle.y && ball.y + ball.r <= paddle.y + paddle.h + 6 &&
        ball.x >= paddle.x - ball.r && ball.x <= paddle.x + paddle.w + ball.r) {
        const hit = clamp((ball.x - (paddle.x + paddle.w / 2)) / (paddle.w / 2), -1, 1);
        const angle = hit * (Math.PI / 3); // up to 60 degrees
        ball.dx = ball.speed * Math.sin(angle);
        ball.dy = -ball.speed * Math.cos(angle);
    }

    // Bricks (one per frame)
    for (const b of bricks) {
        if (!ballHitsBrick(b)) continue;
        if (ball.x >= b.x && ball.x <= b.x + b.w) ball.dy = -ball.dy;
        else ball.dx = -ball.dx;
        b.hp--;
        if (b.hp <= 0) {
            score += 10 * level;
            spawnParticles(b.x + b.w / 2, b.y + b.h / 2, b.color);
        } else {
            score += 5;
        }
        break;
    }
    bricks = bricks.filter((b) => b.hp > 0);

    // Level cleared
    if (bricks.length === 0) {
        level++;
        buildLevel(level);
        resetBall();
        bannerTimer = 90;
    }

    // Ball lost
    if (ball.y - ball.r > H) {
        lives--;
        if (lives <= 0) {
            state = "gameover";
            if (score > best) {
                best = score;
                try { localStorage.setItem("breakoutBest", best); } catch (e) { }
            }
        } else {
            resetBall();
        }
    }
}

// ---------- Draw ----------
function drawBackground(t) {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, "#0d0d24");
    g.addColorStop(1, "#050510");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    stars.forEach((s) => {
        ctx.globalAlpha = 0.4 + 0.4 * Math.sin(t / 600 + s.t);
        ctx.fillStyle = "white";
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fill();
    });
    ctx.globalAlpha = 1;
}

function drawBricks() {
    bricks.forEach((b) => {
        const g = ctx.createLinearGradient(0, b.y, 0, b.y + b.h);
        g.addColorStop(0, b.color);
        g.addColorStop(1, "rgba(0,0,0,0.45)");
        ctx.fillStyle = b.color;
        ctx.beginPath();
        ctx.roundRect(b.x, b.y, b.w, b.h, 5);
        ctx.fill();
        ctx.fillStyle = g;
        ctx.fill();
        ctx.fillStyle = "rgba(255,255,255,0.35)"; // shine
        ctx.fillRect(b.x + 4, b.y + 3, b.w - 8, 3);
        if (b.hp > 1) { // tough bricks get a border
            ctx.strokeStyle = "white";
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.roundRect(b.x + 1, b.y + 1, b.w - 2, b.h - 2, 5);
            ctx.stroke();
        }
    });
}

function drawPaddle() {
    ctx.shadowColor = "#7a5cff";
    ctx.shadowBlur = 18;
    const g = ctx.createLinearGradient(0, paddle.y, 0, paddle.y + paddle.h);
    g.addColorStop(0, "#c9b8ff");
    g.addColorStop(1, "#6a4cff");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.roundRect(paddle.x, paddle.y, paddle.w, paddle.h, 7);
    ctx.fill();
    ctx.shadowBlur = 0;
}

function drawBall() {
    trail.forEach((p, i) => {
        ctx.globalAlpha = (i / trail.length) * 0.35;
        ctx.fillStyle = "#4cc9f0";
        ctx.beginPath();
        ctx.arc(p.x, p.y, ball.r * (i / trail.length), 0, Math.PI * 2);
        ctx.fill();
    });
    ctx.globalAlpha = 1;
    ctx.shadowColor = "#4cc9f0";
    ctx.shadowBlur = 20;
    ctx.fillStyle = "white";
    ctx.beginPath();
    ctx.arc(ball.x, ball.y, ball.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
}

function drawParticles() {
    particles.forEach((p) => {
        ctx.globalAlpha = p.life / 30;
        ctx.fillStyle = p.color;
        ctx.fillRect(p.x, p.y, 4, 4);
    });
    ctx.globalAlpha = 1;
}

function drawHUD() {
    ctx.fillStyle = "white";
    ctx.font = "bold 18px 'Segoe UI', Arial, sans-serif";
    ctx.textAlign = "left";
    ctx.fillText("Score " + score, 20, 32);
    ctx.textAlign = "center";
    ctx.fillText("Level " + level, W / 2, 32);
    ctx.textAlign = "right";
    for (let i = 0; i < lives; i++) { // lives as glowing dots
        ctx.fillStyle = "#ff4d6d";
        ctx.beginPath();
        ctx.arc(W - 25 - i * 22, 26, 7, 0, Math.PI * 2);
        ctx.fill();
    }
}

function drawOverlay(title, sub, sub2) {
    ctx.fillStyle = "rgba(5,5,16,0.7)";
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = "center";
    ctx.fillStyle = "white";
    ctx.shadowColor = "#7a5cff";
    ctx.shadowBlur = 20;
    ctx.font = "bold 46px 'Segoe UI', Arial, sans-serif";
    ctx.fillText(title, W / 2, H / 2 - 20);
    ctx.shadowBlur = 0;
    ctx.font = "18px 'Segoe UI', Arial, sans-serif";
    ctx.fillStyle = "#c9b8ff";
    ctx.fillText(sub, W / 2, H / 2 + 20);
    if (sub2) ctx.fillText(sub2, W / 2, H / 2 + 50);
}

function draw(t) {
    drawBackground(t);
    drawBricks();
    drawParticles();
    drawPaddle();
    drawBall();
    drawHUD();

    if (state === "playing" && ball.stuck && bannerTimer === 0) {
        ctx.fillStyle = "#c9b8ff";
        ctx.font = "16px 'Segoe UI', Arial, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("Press SPACE or click to launch", W / 2, H / 2 + 120);
    }
    if (bannerTimer > 0) {
        ctx.globalAlpha = Math.min(1, bannerTimer / 30);
        ctx.fillStyle = "white";
        ctx.font = "bold 36px 'Segoe UI', Arial, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("Level " + level, W / 2, H / 2 + 60);
        ctx.globalAlpha = 1;
    }

    if (state === "start") drawOverlay("BREAKOUT", "Arrow keys or mouse to move", "Press SPACE to start");
    if (state === "paused") drawOverlay("PAUSED", "Press P to resume");
    if (state === "gameover") drawOverlay("GAME OVER", "Score " + score + "   Best " + best, "Press SPACE to play again");
}

// ---------- Loop ----------
function loop(t) {
    update();
    draw(t);
    requestAnimationFrame(loop);
}
buildLevel(level);
requestAnimationFrame(loop);