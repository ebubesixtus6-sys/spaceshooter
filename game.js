const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");

// ---------- STATE ----------
const player = {
  x: canvas.width / 2 - 20,
  y: canvas.height - 60,
  width: 40,
  height: 40,
  speed: 5,
};

const bullets = [];
const asteroids = [];
const powerUps = [];
const particles = [];

// Background stars
const stars = [];
for (let i = 0; i < 60; i++) {
  stars.push({
    x: Math.random() * canvas.width,
    y: Math.random() * canvas.height,
    size: Math.random() * 2 + 0.5,
    speed: Math.random() * 1.5 + 0.3,
  });
}

let shootCooldown = 0;
let spawnTimer = 0;
let score = 0;
let lives = 3;
let gameOver = false;
let invincible = 0;
let rapidFire = 0; // frames of rapid fire left
let level = 1;

// High score saved in the browser
let highScore = 0;
try {
  highScore = Number(localStorage.getItem("spaceShooterHigh")) || 0;
} catch (e) {}

// ---------- INPUT ----------
const keys = {};
document.addEventListener("keydown", (e) => {
  keys[e.code] = true;
  if (e.code === "Space" || e.code.startsWith("Arrow")) e.preventDefault();
  initAudio(); // browsers need a key press before sound can play
  if (e.code === "KeyR" && gameOver) resetGame();
});
document.addEventListener("keyup", (e) => (keys[e.code] = false));

// ---------- SOUND (made with code, no files needed) ----------
let audioCtx = null;
function initAudio() {
  if (!audioCtx) {
    try {
      audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    } catch (e) {}
  }
}

function beep(freq, duration, type = "square", volume = 0.08, slideTo = null) {
  if (!audioCtx) return;
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
  if (slideTo) {
    osc.frequency.exponentialRampToValueAtTime(
      slideTo,
      audioCtx.currentTime + duration,
    );
  }
  gain.gain.setValueAtTime(volume, audioCtx.currentTime);
  gain.gain.exponentialRampToValueAtTime(
    0.001,
    audioCtx.currentTime + duration,
  );
  osc.connect(gain);
  gain.connect(audioCtx.destination);
  osc.start();
  osc.stop(audioCtx.currentTime + duration);
}

const sounds = {
  shoot: () => beep(880, 0.08, "square", 0.04, 440),
  explode: () => beep(200, 0.25, "sawtooth", 0.08, 40),
  hit: () => beep(150, 0.4, "sawtooth", 0.12, 50),
  powerUp: () => {
    beep(500, 0.1, "sine", 0.1, 900);
    setTimeout(() => beep(900, 0.15, "sine", 0.1), 90);
  },
  levelUp: () => {
    beep(400, 0.12, "triangle", 0.1);
    setTimeout(() => beep(600, 0.12, "triangle", 0.1), 120);
    setTimeout(() => beep(800, 0.2, "triangle", 0.1), 240);
  },
  gameOver: () => beep(300, 0.8, "sawtooth", 0.12, 40),
};

// ---------- HELPERS ----------
function isColliding(a, b) {
  return (
    a.x < b.x + b.width &&
    a.x + a.width > b.x &&
    a.y < b.y + b.height &&
    a.y + a.height > b.y
  );
}

function resetGame() {
  bullets.length = 0;
  asteroids.length = 0;
  powerUps.length = 0;
  particles.length = 0;
  player.x = canvas.width / 2 - player.width / 2;
  score = 0;
  lives = 3;
  level = 1;
  gameOver = false;
  invincible = 0;
  rapidFire = 0;
  shootCooldown = 0;
  spawnTimer = 0;
}

function explode(x, y, color, count = 12) {
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = Math.random() * 3 + 1;
    particles.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      life: 30,
      color,
    });
  }
}

function shoot() {
  bullets.push({
    x: player.x + player.width / 2 - 2,
    y: player.y,
    width: 4,
    height: 12,
    speed: 8,
  });
  sounds.shoot();
}

function spawnAsteroid() {
  const size = 25 + Math.random() * 30;
  const speedBoost = 1 + (level - 1) * 0.12; // asteroids get faster each level
  asteroids.push({
    x: Math.random() * (canvas.width - size),
    y: -size,
    width: size,
    height: size,
    speed: (1.5 + Math.random() * 2.5) * speedBoost,
    rotation: 0,
    spin: (Math.random() - 0.5) * 0.08,
  });
}

function spawnPowerUp(x, y) {
  powerUps.push({
    x,
    y,
    width: 24,
    height: 24,
    speed: 2,
    type: Math.random() < 0.7 ? "rapid" : "life",
  });
}

// ---------- UPDATE ----------
function update() {
  // Stars keep scrolling even on the game over screen
  for (const s of stars) {
    s.y += s.speed;
    if (s.y > canvas.height) {
      s.y = 0;
      s.x = Math.random() * canvas.width;
    }
  }

  if (gameOver) return;

  // Move the ship
  if (keys["ArrowLeft"]) player.x -= player.speed;
  if (keys["ArrowRight"]) player.x += player.speed;
  if (player.x < 0) player.x = 0;
  if (player.x + player.width > canvas.width)
    player.x = canvas.width - player.width;

  // Shooting (faster with rapid fire)
  if (shootCooldown > 0) shootCooldown--;
  if (keys["Space"] && shootCooldown === 0) {
    shoot();
    shootCooldown = rapidFire > 0 ? 5 : 12;
  }

  if (invincible > 0) invincible--;
  if (rapidFire > 0) rapidFire--;

  // Difficulty: level goes up every 100 points
  const newLevel = 1 + Math.floor(score / 100);
  if (newLevel > level) {
    level = newLevel;
    sounds.levelUp();
  }

  // Move things
  for (const b of bullets) b.y -= b.speed;
  for (const a of asteroids) {
    a.y += a.speed;
    a.rotation += a.spin;
  }
  for (const p of powerUps) p.y += p.speed;
  for (const p of particles) {
    p.x += p.vx;
    p.y += p.vy;
    p.life--;
  }

  // Spawn asteroids faster as level rises (never faster than every 12 frames)
  spawnTimer--;
  if (spawnTimer <= 0) {
    spawnAsteroid();
    spawnTimer = Math.max(12, 40 - level * 3);
  }

  // Bullet vs asteroid
  for (let i = asteroids.length - 1; i >= 0; i--) {
    for (let j = bullets.length - 1; j >= 0; j--) {
      if (isColliding(asteroids[i], bullets[j])) {
        const a = asteroids[i];
        explode(a.x + a.width / 2, a.y + a.height / 2, "orange");
        sounds.explode();
        if (Math.random() < 0.12) spawnPowerUp(a.x + a.width / 2 - 12, a.y);
        asteroids.splice(i, 1);
        bullets.splice(j, 1);
        score += 10;
        break;
      }
    }
  }

  // Asteroid vs ship
  for (let i = asteroids.length - 1; i >= 0; i--) {
    if (invincible === 0 && isColliding(asteroids[i], player)) {
      const a = asteroids[i];
      explode(a.x + a.width / 2, a.y + a.height / 2, "red", 20);
      asteroids.splice(i, 1);
      lives--;
      invincible = 90;
      sounds.hit();
      if (lives <= 0) endGame();
    }
  }

  // Power-up vs ship
  for (let i = powerUps.length - 1; i >= 0; i--) {
    if (isColliding(powerUps[i], player)) {
      if (powerUps[i].type === "rapid")
        rapidFire = 600; // about 10 seconds
      else lives = Math.min(lives + 1, 5);
      sounds.powerUp();
      powerUps.splice(i, 1);
    }
  }

  // Clean up anything off screen or finished
  for (let i = bullets.length - 1; i >= 0; i--) {
    if (bullets[i].y + bullets[i].height < 0) bullets.splice(i, 1);
  }
  for (let i = asteroids.length - 1; i >= 0; i--) {
    if (asteroids[i].y > canvas.height) asteroids.splice(i, 1);
  }
  for (let i = powerUps.length - 1; i >= 0; i--) {
    if (powerUps[i].y > canvas.height) powerUps.splice(i, 1);
  }
  for (let i = particles.length - 1; i >= 0; i--) {
    if (particles[i].life <= 0) particles.splice(i, 1);
  }
}

function endGame() {
  gameOver = true;
  sounds.gameOver();
  if (score > highScore) {
    highScore = score;
    try {
      localStorage.setItem("spaceShooterHigh", String(highScore));
    } catch (e) {}
  }
}

// ---------- DRAW ----------
function draw() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  // Stars
  ctx.fillStyle = "#888";
  for (const s of stars) ctx.fillRect(s.x, s.y, s.size, s.size);

  // Ship (triangle), blinking while invincible
  const blinkOff = invincible > 0 && Math.floor(invincible / 6) % 2 === 0;
  if (!blinkOff && !(gameOver && lives <= 0)) {
    ctx.fillStyle = rapidFire > 0 ? "orange" : "cyan";
    ctx.beginPath();
    ctx.moveTo(player.x + player.width / 2, player.y);
    ctx.lineTo(player.x, player.y + player.height);
    ctx.lineTo(player.x + player.width / 2, player.y + player.height - 10);
    ctx.lineTo(player.x + player.width, player.y + player.height);
    ctx.closePath();
    ctx.fill();
  }

  // Bullets
  ctx.fillStyle = "yellow";
  for (const b of bullets) ctx.fillRect(b.x, b.y, b.width, b.height);

  // Asteroids (rotating circles with a crater)
  for (const a of asteroids) {
    const cx = a.x + a.width / 2;
    const cy = a.y + a.height / 2;
    const r = a.width / 2;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(a.rotation);
    ctx.fillStyle = "#777";
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#555";
    ctx.beginPath();
    ctx.arc(r * 0.3, -r * 0.2, r * 0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Power-ups
  for (const p of powerUps) {
    ctx.fillStyle = p.type === "rapid" ? "orange" : "lime";
    ctx.beginPath();
    ctx.arc(p.x + 12, p.y + 12, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "black";
    ctx.font = "bold 16px Arial";
    ctx.textAlign = "center";
    ctx.fillText(p.type === "rapid" ? "R" : "+", p.x + 12, p.y + 18);
  }

  // Explosion particles
  for (const p of particles) {
    ctx.globalAlpha = p.life / 30;
    ctx.fillStyle = p.color;
    ctx.fillRect(p.x, p.y, 3, 3);
  }
  ctx.globalAlpha = 1;

  // HUD
  ctx.fillStyle = "white";
  ctx.font = "20px Arial";
  ctx.textAlign = "left";
  ctx.fillText("Score: " + score, 10, 28);
  ctx.fillText("Best: " + highScore, 10, 52);
  ctx.textAlign = "right";
  ctx.fillText("Lives: " + lives, canvas.width - 10, 28);
  ctx.fillText("Level: " + level, canvas.width - 10, 52);

  if (rapidFire > 0) {
    ctx.fillStyle = "orange";
    ctx.textAlign = "center";
    ctx.font = "16px Arial";
    ctx.fillText(
      "RAPID FIRE " + Math.ceil(rapidFire / 60) + "s",
      canvas.width / 2,
      28,
    );
  }

  // Game over screen
  if (gameOver) {
    ctx.fillStyle = "rgba(0, 0, 0, 0.7)";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.fillStyle = "white";
    ctx.textAlign = "center";
    ctx.font = "48px Arial";
    ctx.fillText("GAME OVER", canvas.width / 2, canvas.height / 2 - 40);
    ctx.font = "24px Arial";
    ctx.fillText("Final score: " + score, canvas.width / 2, canvas.height / 2);
    ctx.fillText(
      "Best: " + highScore,
      canvas.width / 2,
      canvas.height / 2 + 35,
    );
    ctx.fillText(
      "Press R to restart",
      canvas.width / 2,
      canvas.height / 2 + 80,
    );
  }
}

// ---------- GAME LOOP ----------
function gameLoop() {
  update();
  draw();
  requestAnimationFrame(gameLoop);
}

gameLoop();
