// import './style.css'; // Removed for native browser/Live Server compatibility (already linked in index.html)
import { gsap } from 'gsap';

class VideoArchitect {
    constructor() {
        this.canvas = document.getElementById('video-canvas');
        this.ctx = this.canvas.getContext('2d');
        this.images = [];
        this.title = 'NEON HORIZON';
        this.isPlaying = false;
        this.currentTime = 0;
        this.totalDuration = 0;
        this.introDuration = 10; // 10 seconds fixed intro
        this.isRendering = false;

        // Audio Engine
        this.audioCtx = null;
        this.bgmOscs = [];
        this.bgmGain = null;
        this.mood = 'cinematic';
        this.customBgm = null; // HTMLAudioElement
        this.introBgAsset = null; // { type: 'image'|'video', element: HTMLImg|HTMLVid }
        this.outroBgAsset = null; // { type: 'image'|'video', element: HTMLImg|HTMLVid }
        this.outroDuration = 5; // Default 5s outro
        this.titleSize = 120;
        this.titleColor = '#00f2ff';
        this.titleFont = "'Outfit'";
        this.titleEffect = 'neon';
        this.titlePosX = 0.5;
        this.titlePosY = 0.5;

        this.setupCanvas();
        this.bindEvents();
        this.initUI();

        // Export Engine
        this.exports = [];
        this.mediaRecorder = null;
        this.recordedChunks = [];
        this.exportFormat = 'video/mp4';
        this.exportQuality = 10000000; // 10Mbps

        // Resize listener
        window.addEventListener('resize', () => this.setupCanvas());
    }

    setupCanvas() {
        this.canvas.width = 1920;
        this.canvas.height = 1080;
    }

    bindEvents() {
        const dropZone = document.getElementById('drop-zone');
        const fileInput = document.getElementById('file-input');
        const bgmDropZone = document.getElementById('bgm-drop-zone');
        const bgmInput = document.getElementById('bgm-input');
        const removeBgm = document.getElementById('remove-bgm');
        const introBgDropZone = document.getElementById('intro-drop-zone');
        const introBgInput = document.getElementById('intro-input');
        const removeIntroBg = document.getElementById('remove-intro-bg');
        const outroBgDropZone = document.getElementById('outro-bg-drop-zone');
        const outroBgInput = document.getElementById('outro-bg-input');
        const removeOutroBg = document.getElementById('remove-outro-bg');
        const renderBtn = document.getElementById('render-btn');
        const playBtn = document.getElementById('play-btn');
        const stopBtn = document.getElementById('stop-btn');
        const progressBar = document.querySelector('.progress-bar');
        const videoTitleInput = document.getElementById('video-title');
        const titleSizeInput = document.getElementById('title-size');
        const titleColorInput = document.getElementById('title-color');
        const posBtns = document.querySelectorAll('.pos-btn');
        const moodChips = document.querySelectorAll('.mood-chip');

        dropZone.onclick = () => fileInput.click();
        fileInput.onchange = (e) => this.handleFiles(e.target.files);

        bgmDropZone.onclick = () => bgmInput.click();
        bgmInput.onchange = (e) => this.handleBgm(e.target.files[0]);

        removeBgm.onclick = () => {
            this.customBgm = null;
            document.getElementById('bgm-info').classList.add('hidden');
            document.getElementById('bgm-drop-zone').classList.remove('hidden');
        };

        introBgDropZone.onclick = () => introBgInput.click();
        introBgInput.onchange = (e) => this.handleIntroBg(e.target.files[0]);

        removeIntroBg.onclick = () => {
            this.introBgAsset = null;
            document.getElementById('intro-info').classList.add('hidden');
            document.getElementById('intro-drop-zone').classList.remove('hidden');
        };

        outroBgDropZone.onclick = () => outroBgInput.click();
        outroBgInput.onchange = (e) => this.handleOutroBg(e.target.files[0]);

        removeOutroBg.onclick = () => {
            this.outroBgAsset = null;
            document.getElementById('outro-bg-info').classList.add('hidden');
            document.getElementById('outro-bg-drop-zone').classList.remove('hidden');
            this.calculateTotalDuration();
        };

        videoTitleInput.oninput = (e) => {
            this.title = e.target.value.toUpperCase();
            this.renderFrame();
        };

        titleSizeInput.oninput = (e) => {
            this.titleSize = parseInt(e.target.value) || 120;
            this.renderFrame();
        };

        titleColorInput.oninput = (e) => {
            this.titleColor = e.target.value;
            this.renderFrame();
        };

        posBtns.forEach(btn => {
            btn.onclick = () => {
                posBtns.forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                this.titlePosX = parseFloat(btn.dataset.x);
                this.titlePosY = parseFloat(btn.dataset.y);
                this.renderFrame();
            };
        });

        this.setupGlassSelect('font-select', (val) => {
            this.titleFont = val;
            this.renderFrame();
        });

        this.setupGlassSelect('effect-select', (val) => {
            this.titleEffect = val;
            this.renderFrame();
        });

        moodChips.forEach(chip => {
            chip.onclick = () => {
                moodChips.forEach(c => c.classList.remove('active'));
                chip.classList.add('active');
                this.mood = chip.dataset.mood;
                if (this.isPlaying && !this.customBgm) this.updateAudioMood();
            };
        });

        renderBtn.onclick = () => this.handleSaveSequence();
        playBtn.onclick = () => this.togglePlayback();
        stopBtn.onclick = () => this.stop();

        progressBar.onclick = (e) => {
            const rect = progressBar.getBoundingClientRect();
            const x = e.clientX - rect.left;
            const pct = x / rect.width;
            this.seek(pct * this.totalDuration);
        };

        // Export Hub Events
        const downloadBtn = document.getElementById('download-btn');
        downloadBtn.onclick = () => this.executeDownload();

        this.setupGlassSelect('format-select', (val) => {
            this.exportFormat = val;
        });

        this.setupGlassSelect('quality-select', (val) => {
            this.exportQuality = parseInt(val);
        });
    }

    setupGlassSelect(id, callback) {
        const container = document.getElementById(id);
        const trigger = container.querySelector('.select-trigger');
        const options = container.querySelector('.select-options');
        const optionItems = container.querySelectorAll('.option');

        trigger.onclick = (e) => {
            e.stopPropagation();
            // Close other selects first
            document.querySelectorAll('.select-options').forEach(opt => {
                if (opt !== options) opt.classList.add('hidden');
            });
            options.classList.toggle('hidden');
        };

        optionItems.forEach(item => {
            item.onclick = () => {
                const value = item.dataset.value;
                const text = item.innerText;

                trigger.innerText = text;
                optionItems.forEach(i => i.classList.remove('active'));
                item.classList.add('active');
                options.classList.add('hidden');

                callback(value);
            };
        });

        // Global click to close
        document.addEventListener('click', () => {
            options.classList.add('hidden');
        });
    }

    seek(time) {
        this.currentTime = Math.max(0, Math.min(time, this.totalDuration));
        this.renderFrame();
        this.updateUI();
        if (this.customBgm) {
            this.customBgm.currentTime = this.currentTime;
        }
    }

    stop() {
        this.pause();
        this.currentTime = 0;
        this.renderFrame();
        this.updateUI();
    }

    handleBgm(file) {
        if (!file) return;
        const reader = new FileReader();
        reader.onload = (e) => {
            this.customBgm = new Audio(e.target.result);
            document.getElementById('bgm-filename').innerText = file.name;
            document.getElementById('bgm-info').classList.remove('hidden');
            document.getElementById('bgm-drop-zone').classList.add('hidden');
        };
        reader.readAsDataURL(file);
    }

    handleIntroBg(file) {
        if (!file) return;
        const type = file.type.startsWith('video') ? 'video' : 'image';
        const reader = new FileReader();
        reader.onload = (e) => {
            if (type === 'video') {
                const vid = document.createElement('video');
                vid.src = e.target.result;
                vid.muted = true;
                vid.loop = true;
                vid.onloadedmetadata = () => {
                    this.introBgAsset = { type, element: vid, width: vid.videoWidth, height: vid.videoHeight };
                };
            } else {
                const img = new Image();
                img.src = e.target.result;
                img.onload = () => {
                    this.introBgAsset = { type, element: img, width: img.width, height: img.height };
                };
            }
            document.getElementById('intro-filename').innerText = file.name;
            document.getElementById('intro-info').classList.remove('hidden');
            document.getElementById('intro-drop-zone').classList.add('hidden');
        };
        reader.readAsDataURL(file);
    }



    handleOutroBg(file) {
        if (!file) return;
        const type = file.type.startsWith('video') ? 'video' : 'image';
        const reader = new FileReader();
        reader.onload = (e) => {
            if (type === 'video') {
                const vid = document.createElement('video');
                vid.src = e.target.result;
                vid.muted = true;
                vid.loop = true;
                vid.onloadedmetadata = () => {
                    this.outroBgAsset = { type, element: vid, width: vid.videoWidth, height: vid.videoHeight };
                    this.outroDuration = Math.max(this.outroDuration, vid.duration);
                    this.calculateTotalDuration();
                };
            } else {
                const img = new Image();
                img.src = e.target.result;
                img.onload = () => {
                    this.outroBgAsset = { type, element: img, width: img.width, height: img.height };
                    this.calculateTotalDuration();
                };
            }
            document.getElementById('outro-bg-filename').innerText = file.name;
            document.getElementById('outro-bg-info').classList.remove('hidden');
            document.getElementById('outro-bg-drop-zone').classList.add('hidden');
        };
        reader.readAsDataURL(file);
    }

    initAudio() {
        if (!this.audioCtx) {
            this.audioCtx = new (window.AudioContext || window.webkitAudioContext)();
            this.bgmGain = this.audioCtx.createGain();
            this.bgmGain.connect(this.audioCtx.destination);
            this.bgmGain.gain.setValueAtTime(0, this.audioCtx.currentTime);
        }
    }

    updateAudioMood() {
        if (!this.audioCtx) return;

        // Stop current sounds
        if (this.bgmOscs) {
            this.bgmOscs.forEach(o => o.stop());
            this.bgmOscs = [];
        } else {
            this.bgmOscs = [];
        }

        const now = this.audioCtx.currentTime;
        this.bgmGain.gain.setTargetAtTime(0.15, now, 0.5);

        if (this.mood === 'cinematic') {
            this.createRichDrone(110, 'sawtooth');
            this.createRhythm(220, 0.5); // Arpeggio-like feel
        } else if (this.mood === 'ambient') {
            this.createRichDrone(220, 'sine');
            this.createRhythm(440, 1.0);
        } else {
            this.createPulseBeat();
        }
    }

    createRichDrone(freq, type) {
        // Multi-oscillator detuning for "thick" sound
        [0, 2, -2].forEach(detune => {
            const osc = this.audioCtx.createOscillator();
            osc.type = type;
            osc.frequency.setValueAtTime(freq, this.audioCtx.currentTime);
            osc.detune.setValueAtTime(detune * 5, this.audioCtx.currentTime);

            const filter = this.audioCtx.createBiquadFilter();
            filter.type = 'lowpass';
            filter.frequency.setValueAtTime(300 + Math.random() * 200, this.audioCtx.currentTime);
            filter.Q.setValueAtTime(5, this.audioCtx.currentTime);

            // Modulate filter for movement
            const lfo = this.audioCtx.createOscillator();
            lfo.frequency.setValueAtTime(0.2, this.audioCtx.currentTime);
            const lfoGain = this.audioCtx.createGain();
            lfoGain.gain.setValueAtTime(100, this.audioCtx.currentTime);
            lfo.connect(lfoGain);
            lfoGain.connect(filter.frequency);
            lfo.start();

            osc.connect(filter);
            filter.connect(this.bgmGain);
            osc.start();
            this.bgmOscs.push(osc, lfo);
        });
    }

    createRhythm(freq, speed) {
        const osc = this.audioCtx.createOscillator();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, this.audioCtx.currentTime);

        const rhythmGain = this.audioCtx.createGain();
        rhythmGain.gain.setValueAtTime(0, this.audioCtx.currentTime);

        // Rhythmic gate (seq)
        const interval = speed;
        for (let i = 0; i < 100; i++) {
            const time = this.audioCtx.currentTime + i * interval;
            rhythmGain.gain.setTargetAtTime(0.1, time, 0.05);
            rhythmGain.gain.setTargetAtTime(0, time + 0.1, 0.05);
        }

        osc.connect(rhythmGain);
        rhythmGain.connect(this.bgmGain);
        osc.start();
        this.bgmOscs.push(osc);
    }

    createPulseBeat() {
        // Kick-like pulse
        const osc = this.audioCtx.createOscillator();
        osc.type = 'sine';

        const filter = this.audioCtx.createBiquadFilter();
        filter.type = 'lowpass';

        const gain = this.audioCtx.createGain();
        gain.gain.setValueAtTime(0, this.audioCtx.currentTime);

        const interval = 0.5; // 120 BPM
        for (let i = 0; i < 200; i++) {
            const time = this.audioCtx.currentTime + i * interval;
            osc.frequency.setValueAtTime(150, time);
            osc.frequency.exponentialRampToValueAtTime(40, time + 0.1);
            gain.gain.setTargetAtTime(0.3, time, 0.01);
            gain.gain.setTargetAtTime(0, time + 0.2, 0.1);
        }

        osc.connect(filter);
        filter.connect(gain);
        gain.connect(this.bgmGain);
        osc.start();
        this.bgmOscs.push(osc);
    }

    stopAudio() {
        if (this.bgmGain) {
            this.bgmGain.gain.setTargetAtTime(0, this.audioCtx.currentTime, 0.1);
        }
        if (this.bgmOscs) {
            this.bgmOscs.forEach(o => {
                try { o.stop(); } catch (e) { }
            });
            this.bgmOscs = [];
        }
    }

    initUI() {
        this.updateImageSlots();
    }

    handleFiles(files) {
        const fileList = Array.from(files).slice(0, 50 - this.images.length);

        fileList.forEach(file => {
            const isVideo = file.type.startsWith('video');
            const reader = new FileReader();
            reader.onload = (e) => {
                if (isVideo) {
                    const vid = document.createElement('video');
                    vid.src = e.target.result;
                    vid.muted = true;
                    vid.onloadedmetadata = () => {
                        this.images.push({
                            type: 'video',
                            element: vid,
                            name: file.name,
                            duration: 2.0,
                            width: vid.videoWidth,
                            height: vid.videoHeight
                        });
                        this.updateImageSlots();
                        this.calculateTotalDuration();
                    };
                } else {
                    const img = new Image();
                    img.src = e.target.result;
                    img.onload = () => {
                        this.images.push({
                            type: 'image',
                            element: img,
                            name: file.name,
                            duration: 2.0,
                            width: img.width,
                            height: img.height
                        });
                        this.updateImageSlots();
                        this.calculateTotalDuration();
                    };
                }
            };
            reader.readAsDataURL(file);
        });
    }

    updateImageSlots() {
        const slotsContainer = document.getElementById('image-slots');
        slotsContainer.innerHTML = '';

        this.images.forEach((asset, index) => {
            const slot = document.createElement('div');
            slot.className = 'image-slot';
            slot.draggable = true;
            slot.dataset.index = index;

            let thumbHtml = '';
            if (asset.type === 'video') {
                thumbHtml = `<div class="slot-thumb video-placeholder" style="display:flex; align-items:center; justify-content:center; background:#333; color:#fff; font-size:0.6rem;">VIDEO</div>`;
            } else {
                thumbHtml = `<img src="${asset.element.src}" class="slot-thumb">`;
            }

            slot.innerHTML = `
                ${thumbHtml}
                <div class="slot-info">
                    <p>${asset.name}</p>
                </div>
                <div style="display: flex; align-items: center; gap: 5px;">
                    <input type="number" step="0.1" value="${asset.duration}" class="slot-duration" data-index="${index}">
                    <span style="font-size: 0.6rem; color: var(--text-secondary);">s</span>
                    <button class="delete-btn" data-index="${index}" style="background: none; border: none; color: #ff4d4d; cursor: pointer; font-size: 0.9rem; padding: 0 5px;">✕</button>
                </div>
            `;

            // Drag events
            slot.ondragstart = (e) => {
                e.dataTransfer.setData('text/plain', index);
                slot.classList.add('dragging');
            };

            slot.ondragend = () => {
                slot.classList.remove('dragging');
                this.syncImageOrder();
            };

            slot.ondragover = (e) => {
                e.preventDefault();
                const draggingElement = document.querySelector('.dragging');
                const afterElement = this.getDragAfterElement(slotsContainer, e.clientY);
                if (afterElement == null) {
                    slotsContainer.appendChild(draggingElement);
                } else {
                    slotsContainer.insertBefore(draggingElement, afterElement);
                }
            };

            // Duration change listener
            const durInput = slot.querySelector('.slot-duration');
            durInput.onchange = (e) => {
                this.images[index].duration = parseFloat(e.target.value) || 2.0;
                this.calculateTotalDuration();
            };

            // Delete button listener
            const delBtn = slot.querySelector('.delete-btn');
            delBtn.onclick = () => this.deleteImage(index);

            slotsContainer.appendChild(slot);
        });
    }

    syncImageOrder() {
        const slots = Array.from(document.querySelectorAll('.image-slot'));
        const newImages = slots.map(slot => {
            const oldIndex = parseInt(slot.dataset.index);
            return this.images[oldIndex];
        });
        this.images = newImages;
        this.updateImageSlots();
        this.calculateTotalDuration();
        this.renderFrame();
    }

    getDragAfterElement(container, y) {
        const draggableElements = [...container.querySelectorAll('.image-slot:not(.dragging)')];
        return draggableElements.reduce((closest, child) => {
            const box = child.getBoundingClientRect();
            const offset = y - box.top - box.height / 2;
            if (offset < 0 && offset > closest.offset) {
                return { offset: offset, element: child };
            } else {
                return closest;
            }
        }, { offset: Number.NEGATIVE_INFINITY }).element;
    }

    deleteImage(index) {
        this.images.splice(index, 1);
        this.updateImageSlots();
        this.calculateTotalDuration();
        this.renderFrame();
    }

    calculateTotalDuration() {
        const transDuration = 3;
        let sequenceTime = 0;
        this.images.forEach(img => sequenceTime += img.duration + 3);

        this.introEndTime = this.introDuration; // 10s
        this.sequenceStartTime = this.introEndTime - transDuration;
        this.sequenceEndTime = this.introEndTime + sequenceTime;

        // Restore overlap for smooth transition to Outro
        const lastImgDuration = this.images.length > 0 ? this.images[this.images.length - 1].duration : 3;
        this.outroStartTime = this.sequenceEndTime - lastImgDuration;

        this.totalDuration = this.sequenceEndTime + (this.outroBgAsset ? this.outroDuration : 0);
        this.updateTimestamp();
    }

    updateTimestamp() {
        const ts = document.getElementById('timestamp');
        const current = this.formatTime(this.currentTime);
        const total = this.formatTime(this.totalDuration);
        ts.innerText = `${current} / ${total}`;
    }

    formatTime(seconds) {
        const m = Math.floor(seconds / 60);
        const s = Math.floor(seconds % 60);
        return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
    }

    togglePlayback() {
        if (this.isPlaying) {
            this.pause();
        } else {
            this.play();
        }
    }

    play() {
        this.initAudio();
        this.isPlaying = true;
        document.getElementById('play-btn').innerText = '⏸ PAUSE';
        if (this.customBgm) {
            this.customBgm.currentTime = this.currentTime; // Sync with video time
            this.customBgm.play();
        } else {
            this.updateAudioMood();
        }
        this.animate();
    }

    pause() {
        this.isPlaying = false;
        document.getElementById('play-btn').innerText = '▶ PLAY';
        if (this.customBgm) {
            this.customBgm.pause();
        } else {
            this.stopAudio();
        }
        this.pauseAllVideos();
    }

    pauseAllVideos() {
        if (this.introBgAsset && this.introBgAsset.type === 'video') this.introBgAsset.element.pause();
        if (this.outroBgAsset && this.outroBgAsset.type === 'video') this.outroBgAsset.element.pause();
        this.images.forEach(img => {
            if (img.type === 'video') img.element.pause();
        });
    }

    animate() {
        if (this.isPlaying) {
            this.currentTime += 1 / 60;
            if (this.currentTime >= this.totalDuration) {
                this.stop();
                return;
            }
        }

        this.renderFrame();
        if (this.isPlaying) {
            this.updateUI();
            requestAnimationFrame(() => this.animate());
        }
    }

    updateUI() {
        const progress = (this.currentTime / this.totalDuration) * 100;
        document.getElementById('progress-fill').style.width = `${progress}%`;
        this.updateTimestamp();

        // Audio Fade-out Logic: Start 5s before total end, finish 2s before total end
        const fadeStart = this.totalDuration - 5;
        const fadeEnd = this.totalDuration - 2;
        let vol = 1.0;

        if (this.currentTime > fadeStart) {
            if (this.currentTime >= fadeEnd) {
                vol = 0;
            } else {
                vol = 1 - (this.currentTime - fadeStart) / (fadeEnd - fadeStart);
            }
        }

        if (this.customBgm) {
            this.customBgm.volume = vol;
        } else if (this.bgmGain) {
            this.bgmGain.gain.setTargetAtTime(vol * 0.15, this.audioCtx.currentTime, 0.1);
        }
    }

    renderFrame() {
        this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);

        // Draw Cinematic Background Gradient (Default)
        const grad = this.ctx.createRadialGradient(
            this.canvas.width / 2, this.canvas.height / 2, 0,
            this.canvas.width / 2, this.canvas.height / 2, this.canvas.width / 1.2
        );
        grad.addColorStop(0, '#1a1a2e');
        grad.addColorStop(1, '#050505');
        this.ctx.fillStyle = grad;
        this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

        const introLabel = document.getElementById('intro-label');
        const t = this.currentTime;
        const introTransDuration = 3;
        const lastImgDuration = (this.images.length > 0) ? this.images[this.images.length - 1].duration : 3;

        // Transition logic for Intro -> Sequence
        if (t < this.introEndTime - introTransDuration) {
            introLabel.classList.remove('hidden');
            this.renderIntro(1);
        } else if (t < this.introEndTime) {
            // No-dip Cross-dissolve Intro -> Sequence
            const progress = (t - (this.introEndTime - introTransDuration)) / introTransDuration;
            const ease = this.getEase(progress);
            this.renderIntro(1); // Base Layer (Solid)
            this.renderSequence(ease); // Overlay (Fading in)
        } else if (t < this.outroStartTime) {
            introLabel.classList.add('hidden');
            this.renderSequence(1);
        } else if (t < this.sequenceEndTime) {
            // No-dip Cross-dissolve Sequence -> Outro
            const progress = (t - this.outroStartTime) / lastImgDuration;
            const ease = this.getEase(progress);
            this.renderSequence(1); // Base Layer (Last Image solid)
            this.renderOutro(ease); // Overlay (Outro fading in)
        } else {
            this.renderOutro(1);
        }
    }

    getEase(p) {
        return p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
    }

    renderOutro(alpha) {
        const relTime = this.currentTime - this.outroStartTime;
        const timeRemaining = this.totalDuration - this.currentTime;

        // 1. Calculate Synchronized Fade-out Alpha
        let fadeOutAlpha = 1.0;
        if (timeRemaining < 3) {
            fadeOutAlpha = timeRemaining / 3;
        }

        const globalAlpha = alpha * fadeOutAlpha;

        if (!this.outroBgAsset) {
            // If no background asset, fade the base color to black for a smooth transition
            this.ctx.fillStyle = '#000';
            this.ctx.globalAlpha = globalAlpha;
            this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
            this.ctx.globalAlpha = 1.0;
            return;
        }

        // 3. Draw Outro Background (If exists)
        this.drawImageCover(this.outroBgAsset, globalAlpha, relTime);



        this.ctx.globalAlpha = 1.0;
    }

    hexToRgb(hex) {
        const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
        return result ?
            `${parseInt(result[1], 16)}, ${parseInt(result[2], 16)}, ${parseInt(result[3], 16)}` :
            '0, 242, 255';
    }

    drawNeonEffect(alpha, t, fontSize, baseX, baseY) {
        const flicker = (Math.random() > 0.98 ? Math.random() * 0.5 : 1.0) * alpha;
        const neonColor = this.hexToRgb(this.titleColor);
        this.ctx.shadowBlur = 10 + Math.sin(t * 10) * 5;
        this.ctx.shadowColor = `rgba(${neonColor}, ${flicker})`;
        this.ctx.save();
        this.ctx.shadowBlur = 40 + Math.sin(t * 5) * 20;
        this.ctx.shadowColor = `rgba(${neonColor}, ${flicker * 0.5})`;
        this.ctx.strokeStyle = `rgba(${neonColor}, ${flicker})`;
        this.ctx.lineWidth = 2;
        this.ctx.strokeText(this.title, baseX, baseY);
        this.ctx.fillStyle = `rgba(255, 255, 255, ${flicker})`;
        this.ctx.fillText(this.title, baseX, baseY);
        this.ctx.fillStyle = `rgba(${neonColor}, ${flicker * 0.7})`;
        this.ctx.fillText(this.title, baseX, baseY);
        this.ctx.restore();
        this.ctx.shadowBlur = 0;
    }

    drawGlitchEffect(alpha, t, fontSize, baseX, baseY) {
        const glitch = Math.random() > 0.93;
        const offset = glitch ? Math.random() * 20 - 10 : 0;
        this.ctx.globalAlpha = alpha;
        if (glitch) {
            this.ctx.fillStyle = '#ff00ff';
            this.ctx.fillText(this.title, baseX + offset, baseY);
            this.ctx.fillStyle = '#00ffff';
            this.ctx.fillText(this.title, baseX - offset, baseY);
        }
        this.ctx.fillStyle = this.titleColor;
        this.ctx.fillText(this.title, baseX, baseY);
    }

    drawRevealEffect(alpha, t, fontSize, baseX, baseY) {
        const blur = (1 - alpha) * 50;
        this.ctx.filter = `blur(${blur}px)`;
        this.ctx.globalAlpha = alpha;
        this.ctx.fillStyle = this.titleColor;
        this.ctx.fillText(this.title, baseX, baseY);
        this.ctx.filter = 'none';
    }

    drawZoomEffect(alpha, t, fontSize, baseX, baseY) {
        const zoom = 2 - alpha;
        this.ctx.save();
        this.ctx.translate(baseX, baseY);
        this.ctx.scale(zoom, zoom);
        this.ctx.translate(-baseX, -baseY);
        this.ctx.globalAlpha = alpha;
        this.ctx.fillStyle = this.titleColor;
        this.ctx.fillText(this.title, baseX, baseY);
        this.ctx.restore();
    }

    drawChromaticEffect(alpha, t, fontSize, baseX, baseY) {
        const shift = Math.sin(t * 2) * 5 * alpha;
        this.ctx.globalAlpha = alpha;
        this.ctx.fillStyle = 'rgba(255, 0, 0, 0.7)';
        this.ctx.fillText(this.title, baseX + shift, baseY);
        this.ctx.fillStyle = 'rgba(0, 0, 255, 0.7)';
        this.ctx.fillText(this.title, baseX - shift, baseY);
        this.ctx.fillStyle = this.titleColor;
        this.ctx.fillText(this.title, baseX, baseY);
    }

    drawScanlineEffect(alpha, t, fontSize, baseX, baseY) {
        this.ctx.globalAlpha = alpha;
        this.ctx.fillStyle = this.titleColor;
        this.ctx.fillText(this.title, baseX, baseY);
        this.ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
        for (let i = 0; i < this.canvas.height; i += 4) {
            this.ctx.fillRect(0, i + (t * 50) % 4, this.canvas.width, 1);
        }
    }

    drawGhostEffect(alpha, t, fontSize, baseX, baseY) {
        for (let i = 0; i < 5; i++) {
            const ghostAlpha = (alpha * 0.2) / (i + 1);
            const ghostShift = i * Math.sin(t) * 10;
            this.ctx.globalAlpha = ghostAlpha;
            this.ctx.fillStyle = this.titleColor;
            this.ctx.fillText(this.title, baseX + ghostShift, baseY);
        }
        this.ctx.globalAlpha = alpha;
        this.ctx.fillStyle = this.titleColor;
        this.ctx.fillText(this.title, baseX, baseY);
    }

    drawMinimalEffect(alpha, t, fontSize, baseX, baseY) {
        this.ctx.globalAlpha = alpha;
        this.ctx.fillStyle = this.titleColor;
        this.ctx.fillText(this.title, baseX, baseY);
    }

    drawFlickerEffect(alpha, t, fontSize, baseX, baseY) {
        const flickerAlpha = Math.random() > 0.9 ? 0.2 : alpha;
        this.ctx.globalAlpha = flickerAlpha;
        this.ctx.fillStyle = this.titleColor;
        this.ctx.fillText(this.title, baseX, baseY);
    }

    drawOutlineEffect(alpha, t, fontSize, baseX, baseY) {
        this.ctx.globalAlpha = alpha;
        this.ctx.strokeStyle = this.titleColor;
        this.ctx.lineWidth = 3;
        if (alpha < 0.7) {
            this.ctx.strokeText(this.title, baseX, baseY);
        } else {
            const fillAlpha = (alpha - 0.7) / 0.3;
            this.ctx.strokeText(this.title, baseX, baseY);
            this.ctx.globalAlpha = fillAlpha;
            this.ctx.fillStyle = this.titleColor;
            this.ctx.fillText(this.title, baseX, baseY);
        }
    }

    renderIntro(alpha) {
        const t = this.currentTime;

        // Background color
        this.ctx.fillStyle = '#000';
        this.ctx.globalAlpha = alpha;
        this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

        // Stage 1: Intro Background Asset Fade (0-3s)
        let bgAlpha = (t < 3 ? t / 3 : 1) * alpha;

        if (this.introBgAsset) {
            this.drawImageCover(this.introBgAsset, bgAlpha, t);
        }

        // Stage 2: Title Text Fade (Show full alpha if not playing for preview)
        let textAlpha = 0;
        if (!this.isPlaying && t === 0) {
            textAlpha = 1.0; // Preview mode
        } else {
            if (t >= 3 && t < 6) {
                textAlpha = (t - 3) / 3;
            } else if (t >= 6) {
                textAlpha = 1;
            }
        }
        textAlpha *= alpha;

        if (textAlpha > 0) {
            // Dynamic Alignment to prevent clipping
            if (this.titlePosX < 0.3) {
                this.ctx.textAlign = 'left';
            } else if (this.titlePosX > 0.7) {
                this.ctx.textAlign = 'right';
            } else {
                this.ctx.textAlign = 'center';
            }

            if (this.titlePosY < 0.3) {
                this.ctx.textBaseline = 'top';
            } else if (this.titlePosY > 0.7) {
                this.ctx.textBaseline = 'bottom';
            } else {
                this.ctx.textBaseline = 'middle';
            }

            const progress = t / this.introDuration;
            const fontSize = this.titleSize + Math.pow(progress, 2) * 50;
            this.ctx.font = `800 ${fontSize}px ${this.titleFont}`;

            const baseX = this.canvas.width * this.titlePosX;
            const baseY = this.canvas.height * this.titlePosY;

            // Effect Switcher
            switch (this.titleEffect) {
                case 'neon': this.drawNeonEffect(textAlpha, t, fontSize, baseX, baseY); break;
                case 'glitch': this.drawGlitchEffect(textAlpha, t, fontSize, baseX, baseY); break;
                case 'reveal': this.drawRevealEffect(textAlpha, t, fontSize, baseX, baseY); break;
                case 'zoom': this.drawZoomEffect(textAlpha, t, fontSize, baseX, baseY); break;
                case 'chromatic': this.drawChromaticEffect(textAlpha, t, fontSize, baseX, baseY); break;
                case 'scanline': this.drawScanlineEffect(textAlpha, t, fontSize, baseX, baseY); break;
                case 'ghost': this.drawGhostEffect(textAlpha, t, fontSize, baseX, baseY); break;
                case 'minimal': this.drawMinimalEffect(textAlpha, t, fontSize, baseX, baseY); break;
                case 'flicker': this.drawFlickerEffect(textAlpha, t, fontSize, baseX, baseY); break;
                case 'outline': this.drawOutlineEffect(textAlpha, t, fontSize, baseX, baseY); break;
                default: this.drawMinimalEffect(textAlpha, t, fontSize, baseX, baseY);
            }
        }
        this.ctx.globalAlpha = 1.0;

        // Glitch lines (only show when text is mostly visible)
        if (t > 5 && Math.random() > 0.95) {
            this.ctx.strokeStyle = 'var(--accent-color)';
            this.ctx.lineWidth = 2;
            const y = Math.random() * this.canvas.height;
            this.ctx.beginPath();
            this.ctx.moveTo(0, y);
            this.ctx.lineTo(this.canvas.width, y);
            this.ctx.stroke();
        }
    }

    renderSequence(alpha) {
        let relativeTime = this.currentTime - (this.introEndTime - 3); // Offset for transition
        let currentImgIndex = -1;

        // Sequence Overall Alpha (for cross-dissolve with intro/outro)
        let globalAlpha = alpha;

        for (let i = 0; i < this.images.length; i++) {
            const holdTime = 3;
            const transTime = this.images[i].duration;
            const totalSlotTime = holdTime + transTime;

            // Added small epsilon to prevent floating point boundary gaps
            if (relativeTime < totalSlotTime - 0.001) {
                currentImgIndex = i;
                break;
            }
            relativeTime -= totalSlotTime;
        }

        // Fallback: If we are in the transition to Outro, keep the last image visible
        if (currentImgIndex === -1 && this.images.length > 0 && this.currentTime >= this.sequenceStartTime) {
            currentImgIndex = this.images.length - 1;
        }

        if (currentImgIndex === -1) return;

        const currentImg = this.images[currentImgIndex];
        const nextImg = this.images[currentImgIndex + 1];

        const holdDuration = 3;
        const transitionDuration = currentImg.duration;

        if (relativeTime < holdDuration) {
            this.drawImageCover(currentImg, globalAlpha, relativeTime);
        } else {
            // Smooth Ease-In-Out Transition
            const rawProgress = (relativeTime - holdDuration) / transitionDuration;
            const easeProgress = this.getEase(rawProgress);

            if (nextImg) {
                this.drawImageCover(currentImg, globalAlpha, relativeTime);
                this.drawImageCover(nextImg, easeProgress * globalAlpha, 0);
            } else {
                // If it's the last image, don't fade out.
                this.drawImageCover(currentImg, globalAlpha, relativeTime);
            }
        }
    }

    drawImageCover(asset, alpha, relTime = 0) {
        this.ctx.globalAlpha = alpha;
        const img = asset.element;

        if (asset.type === 'video') {
            const targetTime = relTime % asset.element.duration;
            // Only seek if the drift is significant (> 0.2s) to prevent stuttering
            if (Math.abs(asset.element.currentTime - targetTime) > 0.2) {
                asset.element.currentTime = targetTime;
            }

            // Ensure the video is playing if the architect is playing and it's visible
            if (this.isPlaying && asset.element.paused) {
                asset.element.play().catch(() => { });
            } else if (!this.isPlaying && !asset.element.paused) {
                asset.element.pause();
            }
        }

        const scale = Math.max(this.canvas.width / asset.width, this.canvas.height / asset.height);
        const x = (this.canvas.width - asset.width * scale) / 2;
        const y = (this.canvas.height - asset.height * scale) / 2;

        // Continuous smooth zoom without jumps
        const zoom = 1 + Math.sin(this.currentTime * 0.2) * 0.02 + 0.02;

        this.ctx.save();
        this.ctx.translate(this.canvas.width / 2, this.canvas.height / 2);
        this.ctx.scale(zoom, zoom);
        this.ctx.translate(-this.canvas.width / 2, -this.canvas.height / 2);
        this.ctx.drawImage(img, x, y, asset.width * scale, asset.height * scale);
        this.ctx.restore();

        this.ctx.globalAlpha = 1.0;
    }

    startRendering() {
        if (this.images.length === 0) {
            alert('이미지를 최소 1개 이상 업로드해주세요.');
            return;
        }

        if (this.isRendering) return;
        this.isRendering = true;

        const overlay = document.getElementById('render-overlay');
        const fill = document.getElementById('render-fill');
        const msg = document.getElementById('render-message');

        overlay.classList.remove('hidden');

        let progress = 0;
        const interval = setInterval(() => {
            progress += 2; // Speed up
            fill.style.width = `${Math.min(100, progress)}%`;

            if (progress < 30) msg.innerText = "비주얼 무드 분석 중...";
            else if (progress < 60) msg.innerText = "적응형 BGM 생성 중...";
            else if (progress < 90) msg.innerText = "픽셀 모핑 프로세싱...";
            else msg.innerText = "최종 출력물 완성 중...";

            if (progress >= 100) {
                clearInterval(interval);
                this.isRendering = false;
                setTimeout(() => {
                    overlay.classList.add('hidden');
                    alert('렌더링 완료! 시퀀스가 메모리에 저장되었습니다.');
                }, 500);
            }
        }, 30); // Faster interval
    }

    handleSaveSequence() {
        // Implementation requested by user: Get title and trigger download
        const projectTitle = document.getElementById('video-title').value.trim() || 'Untitled-Sequence';
        const sanitizedTitle = projectTitle.replace(/[^a-z0-9]/gi, '_').toLowerCase();

        console.log(`Starting save sequence for project: ${projectTitle}`);

        // Use the existing high-performance download logic
        this.executeDownload(sanitizedTitle);
    }

    async executeDownload(customFilename = null) {
        if (this.images.length === 0) {
            alert('먼저 이미지를 업로드해주세요.');
            return;
        }

        if (this.isRendering) return;
        this.isRendering = true;

        const overlay = document.getElementById('render-overlay');
        const fill = document.getElementById('render-fill');
        const msg = document.getElementById('render-message');

        overlay.classList.remove('hidden');
        msg.innerText = "H.264 코덱 최적화 및 녹화 준비 중...";
        fill.style.width = '0%';

        // 1. Prepare for accurate recording
        this.stop();
        this.recordedChunks = [];

        // Capture stream with high frame rate and alpha support
        const stream = this.canvas.captureStream(60);

        // Audio synchronization
        if (this.audioCtx) {
            const dest = this.audioCtx.createMediaStreamDestination();
            this.bgmGain.connect(dest);
            const audioStream = dest.stream;
            audioStream.getAudioTracks().forEach(track => stream.addTrack(track));
        }

        // 2. Codec Selection (Priority: H.264 MP4)
        const mimeTypes = [
            'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
            'video/mp4;codecs=avc1',
            'video/mp4',
            'video/webm;codecs=h264', // Fallback but still H.264
            'video/webm;codecs=vp9',
            'video/webm'
        ];

        let selectedMimeType = mimeTypes.find(type => MediaRecorder.isTypeSupported(type)) || 'video/webm';
        console.log(`Using MimeType: ${selectedMimeType}`);

        try {
            this.mediaRecorder = new MediaRecorder(stream, {
                mimeType: selectedMimeType,
                videoBitsPerSecond: this.exportQuality
            });
        } catch (e) {
            console.warn('MediaRecorder with settings failed, falling back to default.');
            this.mediaRecorder = new MediaRecorder(stream);
        }

        this.mediaRecorder.ondataavailable = (e) => {
            if (e.data.size > 0) this.recordedChunks.push(e.data);
        };

        this.mediaRecorder.onstop = () => {
            // Explicitly include recorded mimeType in Blob creation
            const blob = new Blob(this.recordedChunks, { type: this.mediaRecorder.mimeType });
            const url = URL.createObjectURL(blob);

            // Generate Filename: [Title]-[Timestamp].mp4
            const projectTitle = document.getElementById('video-title').value.trim() || 'Untitled-Architect';
            const sanitizedTitle = projectTitle.replace(/[^a-z0-9가-힣]/gi, '-').toLowerCase();
            const timestamp = new Date().getTime();
            const filename = `${sanitizedTitle}-${timestamp}.mp4`;

            console.log(`Finalizing export: ${filename} (${this.mediaRecorder.mimeType})`);

            // Robust Download Trigger
            const a = document.createElement('a');
            a.style.display = 'none';
            a.href = url;
            a.download = filename;

            // Ensure filename is applied by appending to DOM before clicking
            document.body.appendChild(a);
            a.click();

            // Cleanup with slight delay to ensure browser handles the download trigger
            setTimeout(() => {
                document.body.removeChild(a);
                // We keep the URL for history, but if it was just for one-time download we'd revoke it here
            }, 100);

            this.addExportToHistory(filename, url);

            // Visual Confirmation
            overlay.classList.add('hidden');
            this.isRendering = false;

            // Modern Notification Overlay
            this.showNotification('Export Complete', `"${filename}" has been saved successfully.`);
        };

        // 3. Start Recording Phase
        // Ensure consistent frame rendering by temporarily overriding animate
        const originalAnimate = this.animate;
        const fps = 60;
        const frameTime = 1 / fps;

        this.mediaRecorder.start();
        this.isPlaying = true;

        const recordingLoop = () => {
            if (!this.isRendering) return;

            this.currentTime += frameTime;
            if (this.currentTime >= this.totalDuration) {
                this.mediaRecorder.stop();
                this.stop();
                return;
            }

            this.renderFrame();
            this.updateUI();

            const progress = (this.currentTime / this.totalDuration) * 100;
            fill.style.width = `${progress}%`;
            msg.innerText = `고품질 시퀀스 인코딩 중... (${Math.round(progress)}%)`;

            requestAnimationFrame(recordingLoop);
        };

        recordingLoop();
    }

    addExportToHistory(filename, url) {
        // Memory Management: Max 5 history items to prevent leaks
        if (this.exports.length >= 5) {
            const last = this.exports.pop();
            URL.revokeObjectURL(last.url);
        }

        const history = {
            filename,
            url,
            time: new Date().toLocaleTimeString(),
            id: Date.now()
        };
        this.exports.unshift(history);
        this.updateHistoryList();
    }

    updateHistoryList() {
        const container = document.getElementById('history-list');
        if (this.exports.length === 0) {
            container.innerHTML = '<div class="history-empty">No recent exports</div>';
            return;
        }

        container.innerHTML = this.exports.map(item => `
            <div class="history-item">
                <div class="item-info">
                    <span title="${item.filename}">${item.filename.substring(0, 15)}...</span>
                    <span>${item.time}</span>
                </div>
                <div style="display: flex; gap: 10px; align-items: center;">
                    <button class="preview-btn" onclick="window.open('${item.url}')" style="background:none; border:none; cursor:pointer; font-size:1.1rem; color:var(--text-secondary);">👁️</button>
                    <a href="${item.url}" download="${item.filename}" class="download-icon" style="text-decoration: none;">📥</a>
                </div>
            </div>
        `).join('');
    }

    showNotification(title, message) {
        const toast = document.createElement('div');
        toast.className = 'glass-panel';
        toast.style.cssText = `
            position: fixed;
            bottom: 30px;
            right: 30px;
            width: 300px;
            padding: 20px;
            z-index: 5000;
            border: 1px solid var(--accent-color);
            box-shadow: 0 0 30px var(--accent-glow);
            animation: slideIn 0.5s cubic-bezier(0.175, 0.885, 0.32, 1.275);
        `;

        toast.innerHTML = `
            <div style="display: flex; align-items: center; gap: 15px; margin-bottom: 10px;">
                <span style="font-size: 1.5rem;">✅</span>
                <h4 style="margin: 0; color: var(--accent-color);">${title}</h4>
            </div>
            <p style="font-size: 0.85rem; color: var(--text-secondary); margin: 0;">${message}</p>
        `;

        document.body.appendChild(toast);

        setTimeout(() => {
            toast.style.opacity = '0';
            toast.style.transform = 'translateY(20px)';
            toast.style.transition = 'all 0.5s ease';
            setTimeout(() => toast.remove(), 500);
        }, 4000);
    }
}

document.addEventListener('DOMContentLoaded', () => {
    new VideoArchitect();
});
