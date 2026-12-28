// index.html — poster/playing state toggle + "zoom through the door" transition (GSAP-driven) +
// the video module overlay (the real assets/videos/1.mp4 playback)
document.addEventListener('DOMContentLoaded', function () {
    var mainContainer = document.getElementById('mainContainer');
    var bgLayer = document.getElementById('bgLayer');
    var hoverZone = document.getElementById('posterHoverZone');
    var btnVideoLaunch = document.getElementById('btnVideoLaunch');
    var videoOverlay = document.getElementById('videoOverlay');
    var songVideo = document.getElementById('songVideo');
    var btnVideoToggle = document.getElementById('btnVideoToggle');
    var btnVideoRefresh = document.getElementById('btnVideoRefresh');
    var scenePoster = bgLayer.querySelector('.scene--poster');
    var scenePlaying = bgLayer.querySelector('.scene--playing');
    var clickAudio = new Audio('./assets/audio/click.mp3');
    var isBusy = false;

    // `.bg-layer` (the background images) lives outside `#mainContainer` now — a plain sibling,
    // not a descendant — so CSS can't reach it via `.main-container.is-X .scene--Y` any more.
    // Both elements carry the SAME state classes, kept in sync here, so index.css can target each
    // independently (`.main-container.is-X ...` / `.bg-layer.is-X ...`) while index.js only has to
    // reason about one piece of state.
    function setState(remove, add) {
        mainContainer.classList.remove.apply(mainContainer.classList, remove);
        bgLayer.classList.remove.apply(bgLayer.classList, remove);
        mainContainer.classList.add.apply(mainContainer.classList, add);
        bgLayer.classList.add.apply(bgLayer.classList, add);
    }

    function playClickSound() {
        clickAudio.currentTime = 0;
        clickAudio.play().catch(function () {});
    }

    // Two sequential phases — see the comment above `.scene--poster` in index.css for the full
    // rationale (why bg2 only ever appears once, why phase 2 keeps growing in the same direction
    // phase 1 was already moving in, etc). This ONLY reveals the bg2 scene — it doesn't touch the
    // video at all; that's entirely #btnVideoLaunch's job, below.
    function startZoom() {
        isBusy = true;
        playClickSound();
        setState([], ['is-zooming']);

        gsap.timeline()
            // Phase 1: zoom into bg-4-1 (the door illustration) until "the door".
            // NOTE: both endpoints must share the SAME unit ("0vw", not bare 0) — GSAP can't
            // interpolate between a unitless value and a vw one, and silently snaps instantly to
            // the end value instead of tweening if the units don't match.
            .fromTo(scenePoster, { z: '0vw' }, { z: '56vw', duration: 1.3, ease: 'power2.in' })
            .call(function () {
                setState(['is-poster', 'is-zooming'], ['is-playing']);
            })
            // Phase 2: from the door onward, bg2 fullscreens — starts SMALLER (0.85) and grows to
            // its natural size, continuing phase 1's forward motion rather than reversing it.
            .fromTo(scenePlaying, { scale: 0.85 }, {
                scale: 1,
                duration: 0.8,
                ease: 'power3.out',
                onComplete: function () {
                    gsap.set([scenePoster, scenePlaying], { clearProps: 'all' });
                    isBusy = false;
                }
            });
    }

    hoverZone.addEventListener('click', function () {
        if (isBusy || !mainContainer.classList.contains('is-poster')) { return; }
        startZoom();
    });

    // ===== video module overlay =====

    // Fullscreen the whole PAGE, not the video element: a fullscreened <video> would hide our own
    // buttons, the body-part picker, home and the language toggle. Esc leaves fullscreen.
    // Must be called synchronously inside a click handler.
    function enterFullscreen() {
        var page = document.documentElement;
        var request = page.requestFullscreen || page.webkitRequestFullscreen;
        if (!request) { return; }
        try {
            var result = request.call(page);
            if (result && result.catch) { result.catch(function () {}); }
        } catch (e) { /* fullscreen is a nice-to-have */ }
    }

    var btnFullscreen = document.getElementById('btnFullscreen');
    function isFullscreen() {
        return !!(document.fullscreenElement || document.webkitFullscreenElement);
    }
    btnFullscreen.addEventListener('click', function () {
        playClickSound();
        if (!isFullscreen()) { enterFullscreen(); return; }
        (document.exitFullscreen || document.webkitExitFullscreen).call(document);
    });
    ['fullscreenchange', 'webkitfullscreenchange'].forEach(function (name) {
        document.addEventListener(name, function () {
            btnFullscreen.classList.toggle('is-on', isFullscreen());
            btnFullscreen.setAttribute('aria-label', isFullscreen() ? 'Exit fullscreen' : 'Fullscreen');
        });
    });

    // ===== control bar =====
    var barPlay = document.getElementById('barPlay');
    var barTime = document.getElementById('barTime');
    var barSeek = document.getElementById('barSeek');
    var barMute = document.getElementById('barMute');
    var barVolume = document.getElementById('barVolume');
    var videoStage = document.getElementById('videoStage');
    var seeking = false; // the viewer is holding the timeline
    var idleTimer;

    function togglePlay() {
        if (songVideo.paused || songVideo.ended) {
            songVideo.play().catch(function () {});
        } else {
            songVideo.pause();
        }
    }

    function clock(seconds) {
        var s = Math.floor(seconds || 0);
        return Math.floor(s / 60) + ':' + ('0' + (s % 60)).slice(-2);
    }

    function fill(range, value) {
        range.style.setProperty('--done', (value * 100 || 0) + '%');
    }

    function showTime() {
        var length = songVideo.duration || 0;
        barSeek.max = length;
        if (!seeking) { barSeek.value = songVideo.currentTime; }
        fill(barSeek, length ? barSeek.value / length : 0);
        barTime.textContent = clock(songVideo.currentTime) + ' / ' + clock(length);
    }
    ['timeupdate', 'durationchange', 'seeked', 'emptied'].forEach(function (name) {
        songVideo.addEventListener(name, showTime);
    });
    barSeek.addEventListener('pointerdown', function () { seeking = true; });
    ['pointerup', 'pointercancel', 'change'].forEach(function (name) {
        barSeek.addEventListener(name, function () { seeking = false; });
    });
    barSeek.addEventListener('input', function () {
        // move the stop point first, or watch() can see the new time with the old stop and snap back
        var time = Number(barSeek.value);
        heldAt = null;
        stopAt = endOf(partAt(time));
        songVideo.currentTime = time;
        showTime();
    });

    barPlay.addEventListener('click', togglePlay);
    songVideo.addEventListener('click', togglePlay);

    barMute.addEventListener('click', function () {
        songVideo.muted = !songVideo.muted;
        if (!songVideo.muted && !songVideo.volume) { songVideo.volume = 1; }
    });
    barVolume.addEventListener('input', function () {
        songVideo.volume = Number(barVolume.value);
        songVideo.muted = !songVideo.volume;
    });
    songVideo.addEventListener('volumechange', function () {
        var level = songVideo.muted ? 0 : songVideo.volume;
        barVolume.value = level;
        fill(barVolume, level);
        barMute.classList.toggle('is-on', !level);
        barMute.setAttribute('aria-label', level ? 'Mute' : 'Unmute');
    });

    // the bar fades while playing and the pointer is still, like the built-in one
    function wake() {
        clearTimeout(idleTimer);
        videoStage.classList.remove('is-idle');
        idleTimer = setTimeout(function () {
            if (!songVideo.paused) { videoStage.classList.add('is-idle'); }
        }, 2500);
    }
    ['pointermove', 'pointerdown', 'keydown'].forEach(function (name) {
        videoStage.addEventListener(name, wake);
    });
    songVideo.addEventListener('play', wake);
    songVideo.addEventListener('pause', wake);

    function setToggleIcon(isPlaying) {
        barPlay.classList.toggle('is-on', isPlaying);
        barPlay.setAttribute('aria-label', isPlaying ? 'Pause' : 'Play');
        btnVideoToggle.querySelector('img').src = isPlaying
            ? './assets/images/pause.png'
            : './assets/images/play.png';
        btnVideoToggle.setAttribute('aria-label', isPlaying ? 'Pause' : 'Play');
    }

    // Keep the toggle icon correct regardless of WHY playback state changed (our own button, the
    // refresh button, the video reaching its end, etc.) rather than tracking it separately.
    songVideo.addEventListener('play', function () { setToggleIcon(true); });
    songVideo.addEventListener('pause', function () { setToggleIcon(false); });

    // ===== body parts =====
    // Times given as mm:ss:frames at 25 fps. PART_STARTS[0] is also where the opening section stops.
    var FPS = 25;
    function at(min, sec, frame) { return min * 60 + sec + frame / FPS; }
    var PART_STARTS = [
        at(0, 55, 21), // Toes
        at(1, 11, 24), // Knees
        at(1, 28, 17), // Forearms
        at(1, 45, 9),  // Shoulders
        at(2, 1, 22),  // Shikha
        at(2, 18, 10), // Forehead
        at(2, 35, 0),  // Throat
        at(2, 51, 12), // Heart
        at(3, 8, 0)    // Naval, runs to the end
    ];
    var HOLD_BACK = 1 / FPS; // stay on the last frame of the section being left

    var stage = document.getElementById('videoStage');
    var btnParts = document.getElementById('btnParts');
    var partsMenu = document.getElementById('partsMenu');
    var partPager = document.getElementById('partPager');
    var partName = document.getElementById('partName');
    var partPrev = document.getElementById('partPrev');
    var partNext = document.getElementById('partNext');
    var partButtons = partsMenu.querySelectorAll('.part-btn');

    var stopAt = PART_STARTS[0]; // where playback next pauses by itself
    var heldAt = null;           // set while paused at the end of a section
    var introDone = false;       // the picker appears after the opening section

    // -1 = opening section, 0..8 = body part
    function partAt(time) {
        var index = -1;
        PART_STARTS.forEach(function (start, i) {
            if (time >= start - 0.01) { index = i; }
        });
        return index;
    }

    function endOf(index) {
        return index + 1 < PART_STARTS.length ? PART_STARTS[index + 1] : Infinity;
    }

    function showPicker() {
        var index = partAt(songVideo.currentTime);
        var menuOpen = !partsMenu.hidden;

        if (index >= 0) { introDone = true; }
        stage.classList.toggle('menu-open', menuOpen);
        btnParts.hidden = !menuOpen && (!introDone || index >= 0);
        btnParts.classList.toggle('is-open', menuOpen);
        partPager.hidden = menuOpen || index < 0;

        if (index >= 0 && partName.dataset.part !== String(index)) {
            partName.dataset.part = index;
            partName.innerHTML = partButtons[index].innerHTML; // all three languages
            val(sessionStorage.getItem('lang') || 'English');
        }
        partPrev.disabled = index <= 0;
        partNext.disabled = index >= PART_STARTS.length - 1;
    }

    function setMenu(open) {
        partsMenu.hidden = !open;
        showPicker();
    }

    function playPart(index) {
        heldAt = null;
        introDone = true;
        stopAt = endOf(index);
        partsMenu.hidden = true;
        songVideo.currentTime = PART_STARTS[index];
        songVideo.play().catch(function () {});
        showPicker();
    }

    // English plays 1.mp4 (with subtitles); Hindi and Gujarati share 1hi.mp4. Same timestamps.
    function videoFor(lang) {
        return lang === 'English' ? './assets/videos/1.mp4' : './assets/videos/1hi.mp4';
    }

    // swaps the video to match the language
    function setVideoLanguage() {
        var src = videoFor(sessionStorage.getItem('lang') || 'English');
        if (songVideo.getAttribute('src') === src) { return; }

        songVideo.preload = videoOverlay.hidden ? 'none' : 'auto';
        songVideo.setAttribute('src', src);
        songVideo.load();
    }

    document.querySelectorAll('#langSelect input[type="radio"]').forEach(function (input) {
        // a new language starts the video over (`change` doesn't fire for the one already chosen)
        input.addEventListener('change', function () {
            if (videoOverlay.hidden) { setVideoLanguage(); } else { restart(); }
        });
    });
    setVideoLanguage();

    // lift the subtitles clear of the part stepper at the bottom
    var track = songVideo.querySelector('track');
    function liftSubtitles() {
        var cues = track.track.cues;
        for (var i = 0; cues && i < cues.length; i++) {
            cues[i].snapToLines = false;
            cues[i].line = 72; // % from the top
        }
    }
    track.addEventListener('load', liftSubtitles);
    liftSubtitles();

    function restart() {
        heldAt = null;
        introDone = false;
        stopAt = PART_STARTS[0];
        partsMenu.hidden = true;
        setVideoLanguage();
        songVideo.currentTime = 0;
        songVideo.play().catch(function () {});
        showPicker();
    }

    // checked every frame: `timeupdate` alone is too coarse to stop on the right frame
    function watch() {
        if (songVideo.paused) { return; }
        if (songVideo.currentTime >= stopAt) {
            heldAt = stopAt;
            introDone = true;
            songVideo.pause();
            songVideo.currentTime = stopAt - HOLD_BACK;
            showPicker();
            return;
        }
        requestAnimationFrame(watch);
    }

    songVideo.addEventListener('play', function () {
        if (heldAt !== null) { // carry on into the next section
            stopAt = endOf(partAt(heldAt));
            songVideo.currentTime = heldAt;
            heldAt = null;
        }
        requestAnimationFrame(watch);
    });
    songVideo.addEventListener('timeupdate', function () {
        // backup for when animation frames are paused (background tab)
        if (!songVideo.paused && songVideo.currentTime >= stopAt) { watch(); } else { showPicker(); }
    });
    // the viewer dragging the timeline: stop at the end of wherever they landed
    songVideo.addEventListener('seeking', function () {
        var time = songVideo.currentTime;
        if (heldAt !== null && Math.abs(time - (heldAt - HOLD_BACK)) < 0.1) { return; }
        heldAt = null;
        stopAt = endOf(partAt(time));
        showPicker();
    });

    btnVideoLaunch.addEventListener('click', function () {
        playClickSound();
        enterFullscreen();
        videoOverlay.hidden = false;
        restart();
    });

    btnVideoToggle.addEventListener('click', function () {
        playClickSound();
        togglePlay();
    });

    // replay: the current body part again, or the opening section from the top
    btnVideoRefresh.addEventListener('click', function () {
        playClickSound();
        var index = partAt(songVideo.currentTime);
        if (index < 0) { restart(); } else { playPart(index); }
    });

    btnParts.addEventListener('click', function () {
        playClickSound();
        setMenu(partsMenu.hidden);
    });
    partName.addEventListener('click', function () {
        playClickSound();
        setMenu(true);
    });
    partPrev.addEventListener('click', function () {
        playClickSound();
        playPart(partAt(songVideo.currentTime) - 1);
    });
    partNext.addEventListener('click', function () {
        playClickSound();
        playPart(partAt(songVideo.currentTime) + 1);
    });
    partButtons.forEach(function (button) {
        button.addEventListener('click', function () {
            playClickSound();
            playPart(Number(button.dataset.part));
        });
    });
});

