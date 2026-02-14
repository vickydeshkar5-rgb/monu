const noButton = document.getElementById('noButton');
const yesButton = document.getElementById('yesButton');
const yayText = document.getElementById('yayText');
const teddyLeft = document.getElementById('teddyLeft');
const teddyRight = document.getElementById('teddyRight');
const canvas = document.getElementById('fireworksCanvas');
const ctx = canvas.getContext('2d');
const heartsCanvas = document.getElementById('heartsCanvas');
const hctx = heartsCanvas ? heartsCanvas.getContext('2d') : null;

// Early cleanup: remove any <video>, GIF <img>, or embedded iframe to avoid flashing before load
(function immediateCleanup() {
    try {
        const imgs = Array.from(document.getElementsByTagName('img'));
        for (const img of imgs) {
            const src = img.getAttribute('src') || '';
            if (src.toLowerCase().endsWith('.gif')) img.remove();
        }
    } catch (e) {}
    try {
        const vids = Array.from(document.getElementsByTagName('video'));
        for (const v of vids) { try { v.pause(); } catch (e) {} v.remove(); }
    } catch (e) {}
    try {
        const iframes = Array.from(document.getElementsByTagName('iframe'));
        for (const f of iframes) {
            const src = (f.getAttribute('src') || '').toLowerCase();
            if (src.includes('youtube') || src.includes('vimeo') || src.includes('player')) f.remove();
        }
    } catch (e) {}
})();

// WebAudio kiss/celebration sound (synthesized) -------------------------------------------------
let audioCtx = null;
let isMuted = false;

// Background audio element (online source). Replace URL if you prefer another track.
let bgAudio = null;
try {
    bgAudio = new Audio('https://www.soundhelix.com/examples/mp3/SoundHelix-Song-1.mp3');
    bgAudio.loop = true;
    bgAudio.volume = 0.45;
} catch (e) { bgAudio = null; }

// short kiss sound using WebAudio (oscillator + noise)
function playKissSound() {
    if (isMuted) return;
    try {
        if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        const now = audioCtx.currentTime;
        const o = audioCtx.createOscillator();
        const g = audioCtx.createGain();
        o.type = 'sine';
        o.frequency.setValueAtTime(520, now);
        g.gain.setValueAtTime(0, now);
        g.gain.linearRampToValueAtTime(0.7, now + 0.01);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
        o.connect(g);
        g.connect(audioCtx.destination);
        o.start(now);
        o.stop(now + 0.36);
        // noise sparkle
        const bufferSize = 1 * audioCtx.sampleRate;
        const noiseBuffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
        const output = noiseBuffer.getChannelData(0);
        for (let i = 0; i < bufferSize; i++) output[i] = (Math.random() * 2 - 1) * Math.exp(-3 * i / bufferSize);
        const noise = audioCtx.createBufferSource();
        noise.buffer = noiseBuffer;
        const ng = audioCtx.createGain();
        ng.gain.setValueAtTime(0.12, now);
        ng.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
        noise.connect(ng);
        ng.connect(audioCtx.destination);
        noise.start(now);
        noise.stop(now + 0.28);
    } catch (e) {}
}

// Background music synthesized with WebAudio (plays on first user interaction or on Yes click)
let musicPlaying = false;
let musicNodes = null;
function startMusicSynth() {
    if (isMuted) return;
    try {
        if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        if (musicPlaying) return;
        const now = audioCtx.currentTime;
        const master = audioCtx.createGain();
        master.gain.setValueAtTime(0.0, now);
        master.gain.linearRampToValueAtTime(0.15, now + 1.5);
        master.connect(audioCtx.destination);

        // two detuned oscillators for warm pad
        const o1 = audioCtx.createOscillator();
        const o2 = audioCtx.createOscillator();
        o1.type = 'sine'; o2.type = 'sine';
        o1.frequency.setValueAtTime(220, now);
        o2.frequency.setValueAtTime(220 * 1.005, now);
        o2.detune.value = 6;

        const f = audioCtx.createBiquadFilter();
        f.type = 'lowpass'; f.frequency.setValueAtTime(1200, now);

        o1.connect(f); o2.connect(f); f.connect(master);
        o1.start(now); o2.start(now);

        // slow LFO to modulate filter for movement
        const lfo = audioCtx.createOscillator();
        lfo.frequency.setValueAtTime(0.12, now);
        const lfoGain = audioCtx.createGain();
        lfoGain.gain.setValueAtTime(400, now);
        lfo.connect(lfoGain);
        lfoGain.connect(f.frequency);
        lfo.start(now);

        musicNodes = { master, o1, o2, f, lfo, lfoGain };
        musicPlaying = true;
    } catch (e) {
        console.error('music synth failed', e);
    }
}

function stopMusicSynth() {
    try {
        if (!musicPlaying || !musicNodes) return;
        const now = audioCtx.currentTime;
        musicNodes.master.gain.cancelScheduledValues(now);
        musicNodes.master.gain.setValueAtTime(musicNodes.master.gain.value, now);
        musicNodes.master.gain.linearRampToValueAtTime(0.001, now + 0.8);
        // stop after fade
        setTimeout(() => {
            try {
                musicNodes.o1.stop(); musicNodes.o2.stop(); musicNodes.lfo.stop();
                musicNodes.o1.disconnect(); musicNodes.o2.disconnect(); musicNodes.lfo.disconnect();
                musicNodes.f.disconnect(); musicNodes.master.disconnect();
            } catch (e) {}
            musicNodes = null; musicPlaying = false;
        }, 900);
    } catch (e) {}
}

function playMusic() {
    if (isMuted) return;
    // prefer audio element (online MP3) because it's a real track
    if (bgAudio) {
        bgAudio.play().catch(() => {
            // fallback to synth if audio element fails
            startMusicSynth();
        });
    } else {
        startMusicSynth();
    }
}

function stopMusic() {
    try {
        if (bgAudio) { bgAudio.pause(); bgAudio.currentTime = 0; }
    } catch (e) {}
    stopMusicSynth();
}


// Resize canvas to full window size
function resizeCanvas() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    if (heartsCanvas) {
        heartsCanvas.width = window.innerWidth;
        heartsCanvas.height = window.innerHeight;
    }
}

// main loop start flag
let mainLoopStarted = false;
function startMainLoop() {
    if (mainLoopStarted) return;
    mainLoopStarted = true;
    // ensure canvas sizes
    resizeCanvas();
    requestAnimationFrame(loop);
}

// Safety caps to avoid excessive particles (safer defaults)
const MAX_PARTICLES = 500;
const MAX_CONFETTI = 120;
const MAX_HEARTS = 60;

// Confetti particles (rectangles with rotation)
let confetti = [];
function spawnConfetti(x, y, amount = 60) {
    const colors = ['#ff5e9e', '#ff4d4d', '#ffd166', '#ff9fbe', '#ff7ab6'];
    amount = Math.min(amount, 80);
    for (let i = 0; i < amount; i++) {
        confetti.push({
            x: x + (Math.random() - 0.5) * 80,
            y: y + (Math.random() - 0.5) * 40,
            vx: (Math.random() - 0.5) * 6,
            vy: (Math.random() - 1.5) * 6,
            size: 6 + Math.random() * 10,
            rot: Math.random() * Math.PI * 2,
            vrot: (Math.random() - 0.5) * 0.4,
            color: colors[Math.floor(Math.random() * colors.length)],
            life: 120 + Math.random() * 60
        });
    }
}

function updateConfetti() {
    for (let i = confetti.length - 1; i >= 0; i--) {
        const c = confetti[i];
        c.vy += 0.15; // gravity
        c.x += c.vx;
        c.y += c.vy;
        c.rot += c.vrot;
        c.life -= 1;
        if (c.y > canvas.height + 50 || c.life <= 0) confetti.splice(i, 1);
    }
    // cap confetti
    if (confetti.length > MAX_CONFETTI) confetti.splice(0, confetti.length - MAX_CONFETTI);
}

function drawConfetti() {
    for (const c of confetti) {
        ctx.save();
        ctx.translate(c.x, c.y);
        ctx.rotate(c.rot);
        ctx.fillStyle = c.color;
        ctx.fillRect(-c.size/2, -c.size/2, c.size, c.size * 0.6);
        ctx.restore();
    }
}
window.addEventListener('resize', resizeCanvas);
resizeCanvas();

// Move No button when mouse enters it
noButton.addEventListener('mouseenter', () => {
    // Make the No button fixed so it can move anywhere on the viewport
    noButton.style.position = 'fixed';
    noButton.style.zIndex = '60';
    // smooth short move
    noButton.style.transition = 'left 0.28s ease, top 0.28s ease';

    const edgePadding = 18; // minimal distance from edge
    const btnWidth = noButton.offsetWidth;
    const btnHeight = noButton.offsetHeight;

    // compute available area for the button
    const maxX = Math.max(edgePadding, window.innerWidth - btnWidth - edgePadding);
    const maxY = Math.max(edgePadding, window.innerHeight - btnHeight - edgePadding);

    // pick a random position, avoid the question box
    let randomX = Math.random() * maxX;
    let randomY = Math.random() * maxY;

    const questionEl = document.querySelector('.question');
    if (questionEl) {
        const qr = questionEl.getBoundingClientRect();
        // if randomY would place button overlapping the question, nudge it down
        if (randomY > qr.top - btnHeight && randomY < qr.bottom + btnHeight && randomX > qr.left - btnWidth && randomX < qr.right + btnWidth) {
            // try placing above or below
            if (qr.bottom + btnHeight + edgePadding < window.innerHeight) {
                randomY = qr.bottom + edgePadding + Math.random() * (maxY - qr.bottom);
            } else {
                randomY = Math.max(edgePadding, qr.top - btnHeight - edgePadding);
            }
        }
    }

    // clamp values to ensure on-screen
    randomX = Math.min(Math.max(edgePadding, randomX), window.innerWidth - btnWidth - edgePadding);
    randomY = Math.min(Math.max(edgePadding, randomY), window.innerHeight - btnHeight - edgePadding);

    noButton.style.left = randomX + 'px';
    noButton.style.top = randomY + 'px';
});

// Simple fireworks particle system
let particles = [];
function createFirework(x, y) {
    const count = 80;
    for (let i = 0; i < count; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = Math.random() * 6 + 2;
        particles.push({
            x: x,
            y: y,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            life: Math.random() * 60 + 60,
            color: `hsl(${Math.floor(Math.random()*360)}, 90%, 60%)`
        });
    }
    // cap total particles to avoid runaway
    if (particles.length > MAX_PARTICLES) particles.splice(0, particles.length - MAX_PARTICLES);
}

function updateParticles() {
    for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.vy += 0.06; // gravity
        p.x += p.vx;
        p.y += p.vy;
        p.life -= 1;
        if (p.life <= 0) particles.splice(i, 1);
    }
}

function drawParticles() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    for (const p of particles) {
        ctx.beginPath();
        ctx.fillStyle = p.color;
        ctx.globalAlpha = Math.max(0, p.life / 120);
        ctx.arc(p.x, p.y, 3, 0, Math.PI * 2);
        ctx.fill();
    }
    ctx.globalAlpha = 1;
    // draw confetti on same canvas
    drawConfetti();
}

// draw hearts near the Yay text (temporary overlay hearts)
let yayHearts = [];
function spawnYayHearts(cx, cy, count = 12) {
    for (let i = 0; i < count; i++) {
        yayHearts.push({
            x: cx + (Math.random() - 0.5) * 160,
            y: cy + (Math.random() - 0.5) * 60,
            size: 8 + Math.random() * 18,
            vy: - (0.2 + Math.random() * 1.2),
            life: 0,
            ttl: 80 + Math.random() * 60,
            hue: 330 - Math.random() * 40
        });
    }
}

function updateYayHearts() {
    for (let i = yayHearts.length - 1; i >= 0; i--) {
        const h = yayHearts[i];
        h.x += (Math.random() - 0.5) * 1.2;
        h.y += h.vy;
        h.life++;
        if (h.life > h.ttl) yayHearts.splice(i, 1);
    }
}

function drawYayHearts() {
    if (!hctx) return;
    for (const h of yayHearts) {
        hctx.save();
        hctx.translate(h.x, h.y);
        hctx.fillStyle = `hsla(${h.hue}, 85%, 64%, ${Math.max(0, 1 - h.life / h.ttl)})`;
        drawHeartShape(hctx, h.size);
        hctx.restore();
    }
}

let fireworksInterval = null;
function startFireworks() {
    if (fireworksInterval) return;
    fireworksInterval = setInterval(() => {
        const x = Math.random() * canvas.width;
        const y = Math.random() * canvas.height * 0.6;
        createFirework(x, y);
    }, 900);
    requestAnimationFrame(loop);
}

function stopFireworks() {
    clearInterval(fireworksInterval);
    fireworksInterval = null;
}

function loop() {
    // if tab hidden, skip heavy updates but keep scheduling loop so it resumes cleanly
    if (document.hidden) {
        requestAnimationFrame(loop);
        return;
    }

    try {
        updateParticles();
        drawParticles();
        updateHearts();
        drawHearts();
        updateConfetti();
        updateYayHearts();
        drawYayHearts();
    } catch (err) {
        // if an unexpected error occurs, stop heavy visuals to avoid freeze
        console.error('Animation error, disabling visuals:', err);
        particles = [];
        confetti = [];
        hearts = [];
        yayHearts = [];
        // still keep loop running but minimal
    }

    // continue the loop continuously for smooth background hearts and confetti
    requestAnimationFrame(loop);
}

// Resume loop when page becomes visible again
document.addEventListener('visibilitychange', () => {
    if (!document.hidden) {
        // ensure canvases sized
        resizeCanvas();
        requestAnimationFrame(loop);
    }
});

// When user clicks Yes
yesButton.addEventListener('click', () => {
    // start fireworks
    startFireworks();

    // ensure audio context/resume on user gesture
    try { if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume(); } catch (e) {}

    // move teddies close to center (use left for both for consistent positioning)
    const centerX = window.innerWidth / 2;
    const leftTarget = centerX - 140; // offset so they meet
    const rightLeft = centerX + 40;

    teddyLeft.style.left = leftTarget + 'px';
    teddyRight.style.left = rightLeft + 'px';

    // add kissing class after movement
    setTimeout(() => {
        // move teddies slightly further to 'kiss' and add kissing class
        const centerX = window.innerWidth / 2;
        teddyLeft.style.left = (centerX - 60) + 'px';
        teddyRight.style.left = (centerX + 20) + 'px';
        teddyLeft.classList.add('kissing');
        teddyRight.classList.add('kissing');
        // play kiss sound and ensure music starts
        playKissSound();
        playMusic();
    }, 1400);

    // hide the Yes button so it disappears once clicked
    yesButton.style.display = 'none';
    // stop No button evasive behavior by removing the listener
    try { noButton.onmouseenter = null; } catch (e) {}

    // show Yay text inside the question box (replaces Yes)
    const questionEl = document.querySelector('.question');
    if (questionEl) {
        // prepare yayText for static placement inside the question box
        yayText.classList.remove('hidden', 'visible', 'inline', 'pulse');
        yayText.style.left = '';
        yayText.style.top = '';
        yayText.style.position = 'static';
        // move the yayText element into the question container
        try { questionEl.appendChild(yayText); } catch (e) {}
        yayText.innerHTML = 'Yay! <span class="heart">❤️</span>';
        yayText.classList.add('in-question');
        // trigger a small in-question pop animation (CSS class 'animate')
        yayText.classList.remove('animate');
        // force reflow then add animate to ensure the keyframe runs
        // eslint-disable-next-line no-unused-expressions
        yayText.offsetWidth;
        yayText.classList.add('animate', 'visible');

        // compute question center for effects
        const qr = questionEl.getBoundingClientRect();
        const cx = qr.left + qr.width / 2;
        const cy = qr.top + qr.height / 2;
        // small fireworks/confetti/hearts at question center
        createFirework(cx, cy - 20);
        spawnConfetti(cx, cy - 10, 60);
        spawnYayHearts(cx, cy - 8, 18);
    } else {
        // fallback to center of viewport
        const cx = window.innerWidth / 2;
        const cy = window.innerHeight / 2;
        yayText.classList.remove('hidden');
        yayText.innerHTML = 'Yay! <span class="heart">❤️</span>';
        yayText.classList.add('visible');
        createFirework(cx, cy - 40);
        spawnConfetti(cx, cy - 20, 80);
        spawnYayHearts(cx, cy - 10, 28);
    }
    // play kissing/celebration sound and start music
    playKissSound();
    playMusic();
    // pulse animation on yay text
    yayText.classList.add('pulse');
    setTimeout(() => yayText.classList.remove('pulse'), 1200);

    // stop moving No button
    noButton.style.display = 'none';
});

// Mute toggle button
const muteButton = document.getElementById('muteButton');
if (muteButton) {
    muteButton.addEventListener('click', () => {
        isMuted = !isMuted;
        muteButton.setAttribute('aria-pressed', String(isMuted));
        muteButton.textContent = isMuted ? '🔇' : '🔊';
        if (isMuted) {
            stopMusic();
        } else {
            // resume synth if it was playing before
            if (musicPlaying) playMusic();
        }
    });
}

// Ensure first user gesture starts audio context and music synth (autoplay policy)
function onFirstGesture() {
    try {
        if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        if (audioCtx.state === 'suspended') audioCtx.resume();
        // start background music synth on first gesture if not muted
        if (!isMuted) startMusicSynth();
    } catch (e) {}
    // remove listener after first interaction
    window.removeEventListener('click', onFirstGesture);
}
window.addEventListener('click', onFirstGesture);

// Small enhancement: allow clicking the Yay text to stop fireworks
yayText.addEventListener('click', () => {
    stopFireworks();
    yayText.classList.remove('visible');
    // reset inline positioning
    yayText.classList.remove('inline');
    yayText.style.left = '';
    yayText.style.top = '';
});

// Prevent no button from going off-screen on initial load
window.addEventListener('load', () => {
    if (!noButton.style.left) {
        // remove any fixed positioning so CSS flex in .answers can center them
        noButton.style.left = '';
        noButton.style.top = '';
        noButton.style.position = '';
    }
    // apply romantic background with fade
    setTimeout(() => document.body.classList.add('romantic'), 200);
    // ensure hearts canvas sized
    heartsCanvas.width = window.innerWidth;
    heartsCanvas.height = window.innerHeight;
    // start main loop
    startMainLoop();
    // try to autoplay background romantic music (may be blocked by browser until user interacts)
    try { playMusic(); } catch (e) {}
    // hero background is controlled by CSS (no runtime overwrite)

    // remove any <img> elements that reference .gif files (cleanup old assets)
    try {
        const imgs = Array.from(document.getElementsByTagName('img'));
        for (const img of imgs) {
            try {
                const src = img.getAttribute('src') || '';
                if (src.toLowerCase().endsWith('.gif')) {
                    img.remove();
                    console.log('Removed GIF image:', src);
                }
            } catch (e) {}
        }
    } catch (e) {}

    // remove any <video> or embedded iframe videos from the page
    try {
        const vids = Array.from(document.getElementsByTagName('video'));
        for (const v of vids) { v.pause(); v.remove(); console.log('Removed <video> element'); }
        const iframes = Array.from(document.getElementsByTagName('iframe'));
        for (const f of iframes) {
            const src = (f.getAttribute('src') || '').toLowerCase();
            if (src.includes('youtube') || src.includes('vimeo') || src.includes('player')) {
                f.remove();
                console.log('Removed embedded iframe video:', src);
            }
        }
        // stop any background audio
        try { stopMusic(); if (bgAudio) { bgAudio.pause(); bgAudio.currentTime = 0; } } catch (e) {}
    } catch (e) {}
});

// Ensure no button stays in viewport when window resizes
window.addEventListener('resize', () => {
    const btnWidth = noButton.offsetWidth;
    const btnHeight = noButton.offsetHeight;
    const edgePadding = 16;
    let left = parseFloat(noButton.style.left) || 140;
    let top = parseFloat(noButton.style.top) || 60;

    left = Math.min(Math.max(edgePadding, left), window.innerWidth - btnWidth - edgePadding);
    top = Math.min(Math.max(edgePadding, top), window.innerHeight - btnHeight - edgePadding);

    noButton.style.left = left + 'px';
    noButton.style.top = top + 'px';
    // resize hearts canvas as well
    heartsCanvas.width = window.innerWidth;
    heartsCanvas.height = window.innerHeight;
});

// Hearts background particle system
let hearts = [];
function createHeart() {
    const size = 8 + Math.random() * 18;
    const x = Math.random() * window.innerWidth;
    const y = window.innerHeight + size + Math.random() * 200;
    hearts.push({ x, y, size, vy: - (0.3 + Math.random() * 1.2), vx: (Math.random() - 0.5) * 0.5, life: 0, ttl: 400 + Math.random() * 200, hue: 330 - Math.random() * 30 });
}

function updateHearts() {
    // do not spawn hearts continuously to avoid load; keep existing hearts only
    for (let i = hearts.length - 1; i >= 0; i--) {
        const h = hearts[i];
        h.x += h.vx;
        h.y += h.vy;
        h.life++;
        if (h.life > h.ttl || h.y < -50) hearts.splice(i, 1);
    }
    if (hearts.length > MAX_HEARTS) hearts.splice(0, hearts.length - MAX_HEARTS);
}

function drawHearts() {
    if (!hctx || !heartsCanvas) return;
    hctx.clearRect(0, 0, heartsCanvas.width, heartsCanvas.height);
    for (const h of hearts) {
        hctx.save();
        hctx.translate(h.x, h.y);
        hctx.fillStyle = `hsla(${h.hue}, 80%, 64%, ${Math.max(0, 1 - h.life / h.ttl)})`;
        drawHeartShape(hctx, h.size);
        hctx.restore();
    }
}

function drawHeartShape(ctx2, size) {
    // draw a simple heart path centered at 0,0
    const s = size / 16;
    ctx2.beginPath();
    ctx2.moveTo(0, -6 * s);
    ctx2.bezierCurveTo(6 * s, -18 * s, 24 * s, -12 * s, 0, 16 * s);
    ctx2.bezierCurveTo(-24 * s, -12 * s, -6 * s, -18 * s, 0, -6 * s);
    ctx2.closePath();
    ctx2.fill();
}

// start some hearts on load
for (let i = 0; i < 6; i++) createHeart();

