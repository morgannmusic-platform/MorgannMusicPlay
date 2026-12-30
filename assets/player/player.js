document.addEventListener("DOMContentLoaded", () => {
    const container = document.getElementById("player-container");
    if (!container) return;

    fetch("/assets/player/player.html")
        .then(res => res.text())
        .then(html => {
            container.innerHTML = html;
            initPlayerLogic();
            import("/assets/player/liquid-glass.js")
                .then(({ initLiquidGlassForChromium }) => initLiquidGlassForChromium())
                .catch(err => console.error("Erreur de chargement de liquid-glass :", err));
        })
        .catch(err => console.error("Erreur de chargement du lecteur :", err));
});

function initPlayerLogic() {
    const audio = document.getElementById("audio-element");
    const toggleBtn = document.getElementById("player-toggle");
    const prevBtn = document.getElementById("player-prev");
    const nextBtn = document.getElementById("player-next");
    const titleEl = document.getElementById("player-title");
    const artistEl = document.getElementById("player-artist");
    const coverEl = document.getElementById("player-cover");

    if (!audio || !toggleBtn) return;

    let isPlaying = false;
    let currentTrack = null;

    function resolveArtworkUrl(url) {
        if (!url) return new URL("/assets/img/icon/logo.svg", window.location.origin).href;
        try {
            return new URL(url, window.location.origin).href;
        } catch {
            return url;
        }
    }

    function updateMediaSession(track) {
        if (!("mediaSession" in navigator)) return;

        const title = track.title || "Morceau sans titre";
        const artist = track.artist || "Morgann Music";
        const album = track.album || "Morgann Music Play";
        const artworkUrl = resolveArtworkUrl(track.cover);

        navigator.mediaSession.metadata = new MediaMetadata({
            title: title,
            artist: artist,
            album: album,
            artwork: [
                { src: artworkUrl, sizes: "96x96" },
                { src: artworkUrl, sizes: "128x128" },
                { src: artworkUrl, sizes: "192x192" },
                { src: artworkUrl, sizes: "256x256" },
                { src: artworkUrl, sizes: "384x384" },
                { src: artworkUrl, sizes: "512x512" }
            ]
        });

        navigator.mediaSession.playbackState = isPlaying ? "playing" : "paused";
    }

    function updatePositionState() {
        if (!("mediaSession" in navigator) || !("setPositionState" in navigator.mediaSession)) return;
        if (!audio.duration || isNaN(audio.duration) || !isFinite(audio.duration)) return;

        try {
            navigator.mediaSession.setPositionState({
                duration: audio.duration,
                playbackRate: audio.playbackRate || 1,
                position: Math.min(audio.currentTime || 0, audio.duration)
            });
        } catch (e) { }
    }

    if ("mediaSession" in navigator) {
        navigator.mediaSession.setActionHandler("play", () => {
            if (!audio.src) return;
            audio.play();
        });

        navigator.mediaSession.setActionHandler("pause", () => {
            audio.pause();
        });

        navigator.mediaSession.setActionHandler("previoustrack", () => {
            if (typeof window.mmPrevTrack === "function") {
                window.mmPrevTrack();
            } else if (prevBtn) {
                prevBtn.click();
            }
        });

        navigator.mediaSession.setActionHandler("nexttrack", () => {
            if (typeof window.mmNextTrack === "function") {
                window.mmNextTrack();
            } else if (nextBtn) {
                nextBtn.click();
            }
        });

        navigator.mediaSession.setActionHandler("seekto", (details) => {
            if (details.seekTime !== undefined && !isNaN(details.seekTime)) {
                audio.currentTime = details.seekTime;
                updatePositionState();
            }
        });

        navigator.mediaSession.setActionHandler("seekbackward", (details) => {
            const skip = details.seekOffset || 10;
            audio.currentTime = Math.max(audio.currentTime - skip, 0);
            updatePositionState();
        });

        navigator.mediaSession.setActionHandler("seekforward", (details) => {
            const skip = details.seekOffset || 10;
            audio.currentTime = Math.min(audio.currentTime + skip, audio.duration || audio.currentTime + skip);
            updatePositionState();
        });
    }

    audio.addEventListener("play", () => {
        isPlaying = true;
        toggleBtn.textContent = "⏸";
        if ("mediaSession" in navigator) {
            navigator.mediaSession.playbackState = "playing";
        }
        updatePositionState();
    });

    audio.addEventListener("pause", () => {
        isPlaying = false;
        toggleBtn.textContent = "▶";
        if ("mediaSession" in navigator) {
            navigator.mediaSession.playbackState = "paused";
        }
        updatePositionState();
    });

    audio.addEventListener("loadedmetadata", updatePositionState);
    audio.addEventListener("timeupdate", updatePositionState);

    window.addEventListener("beforeunload", () => {
        if (audio && !audio.paused && audio.src) {
            localStorage.setItem("mm_audio_state", JSON.stringify({
                url: audio.src,
                currentTime: audio.currentTime,
                isPlaying: true,
                title: titleEl.textContent,
                artist: artistEl.textContent,
                album: currentTrack ? currentTrack.album : "",
                cover: coverEl.src
            }));
        }
    });

    toggleBtn.addEventListener("click", () => {
        if (!audio.src) return;
        if (isPlaying) {
            audio.pause();
        } else {
            audio.play();
        }
    });

    window.mmPlayTrack = function (track) {
        if (!track || !track.url) return;
        currentTrack = track;
        audio.src = track.url;
        titleEl.textContent = track.title || "Morceau sans titre";
        artistEl.textContent = track.artist || "Morgann Music";
        if (track.cover) coverEl.src = track.cover;

        updateMediaSession(track);

        if (track.startTime) {
            audio.currentTime = track.startTime;
        }

        audio.play().then(() => {
            updateMediaSession(track);
            updatePositionState();
        }).catch(err => console.error("Erreur lecture audio:", err));
    };

    const savedState = localStorage.getItem("mm_audio_state");
    if (savedState) {
        localStorage.removeItem("mm_audio_state");
        try {
            const state = JSON.parse(savedState);
            if (state.isPlaying && state.url) {
                setTimeout(() => {
                    window.mmPlayTrack({
                        title: state.title,
                        artist: state.artist,
                        album: state.album,
                        url: state.url,
                        cover: state.cover,
                        startTime: state.currentTime
                    });
                }, 200);
            }
        } catch (e) {
            console.error("Erreur lors de la restauration de l'état audio :", e);
        }
    }
}