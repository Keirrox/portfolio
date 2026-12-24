/* KEIRROX — Portfolio Video Showcase & Interactions */
(() => {
  "use strict";

  const formatTime = (seconds) => {
    if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
    const minutes = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60).toString().padStart(2, "0");
    return `${minutes}:${secs}`;
  };

  /* ===== Consistent email actions (header CTA + contact icon) =====
     Desktop uses Gmail compose with the pre-filled message. Mobile uses mailto
     so the operating system can open the visitor's configured mail app/handler. */
  const mobilePointerQuery = window.matchMedia("(hover: none) and (pointer: coarse)");

  const isMobileDevice = () => {
    const ua = navigator.userAgent || "";
    return /Android|iPhone|iPad|iPod|IEMobile|Opera Mini|Mobile/i.test(ua) || mobilePointerQuery.matches;
  };

  const syncEmailActions = () => {
    const mobile = isMobileDevice();
    document.querySelectorAll('a[data-mailto="true"]').forEach((link) => {
      const destination = mobile
        ? link.getAttribute("data-mobile-href")
        : link.getAttribute("data-desktop-href");
      if (destination) link.setAttribute("href", destination);

      if (mobile) {
        link.removeAttribute("target");
        link.removeAttribute("rel");
      } else {
        link.setAttribute("target", "_blank");
        link.setAttribute("rel", "noopener noreferrer");
      }
    });
  };

  syncEmailActions();
  if (typeof mobilePointerQuery.addEventListener === "function") {
    mobilePointerQuery.addEventListener("change", syncEmailActions);
  } else if (typeof mobilePointerQuery.addListener === "function") {
    mobilePointerQuery.addListener(syncEmailActions);
  }

  /* ===== Copy email fallback ===== */
  document.querySelectorAll("[data-copy-email]").forEach((button) => {
    button.addEventListener("click", async () => {
      const email = button.getAttribute("data-copy-email") || "keirrox0@gmail.com";
      const originalLabel = button.textContent;
      let copied = false;
      try {
        if (navigator.clipboard && window.isSecureContext) {
          await navigator.clipboard.writeText(email);
          copied = true;
        }
      } catch { /* use legacy fallback below */ }
      if (!copied) {
        const field = document.createElement("textarea");
        field.value = email;
        field.setAttribute("readonly", "");
        field.style.position = "fixed";
        field.style.opacity = "0";
        document.body.appendChild(field);
        field.select();
        try { copied = document.execCommand("copy"); } catch { copied = false; }
        field.remove();
      }
      button.textContent = copied ? "Email copied!" : email;
      button.classList.toggle("is-copied", copied);
      window.setTimeout(() => {
        button.textContent = originalLabel;
        button.classList.remove("is-copied");
      }, 1800);
    });
  });

  /* ===== Expanded Video Preview Modal (Reuses Existing Video Element) ===== */
  const modal = document.getElementById("video-modal");
  const modalDialog = modal?.querySelector(".video-modal-dialog");
  const modalStage = modal?.querySelector(".video-modal-stage");
  const modalTitle = modal?.querySelector(".video-modal-title");
  const modalSubtitle = modal?.querySelector(".video-modal-subtitle");
  const modalPlayBtn = modal?.querySelector(".modal-play-btn");
  const modalCenterPlay = modal?.querySelector(".video-modal-center-play");
  const modalProgress = modal?.querySelector(".modal-progress");
  const modalTimeCurrent = modal?.querySelector(".modal-time-current");
  const modalTimeTotal = modal?.querySelector(".modal-time-total");
  const modalMuteBtn = modal?.querySelector(".modal-mute-btn");

  const cardControllers = [];
  const wrapToController = new Map();
  let activeCard = null;
  let activeVideo = null;
  let lastFocusedElement = null;
  let isModalOpen = false;
  let lastCurrentLabel = "";
  let lastTotalLabel = "";
  let lastProgressPct = -1;
  let progressRafId = 0;

  const resetModalProgressUI = (knownDuration = NaN) => {
    lastProgressPct = 0;
    if (modalProgress) {
      modalProgress.value = "0";
      modalProgress.style.setProperty("--progress", "0%");
    }
    lastCurrentLabel = "0:00";
    if (modalTimeCurrent) modalTimeCurrent.textContent = "0:00";
    const totalLabel = Number.isFinite(knownDuration) && knownDuration > 0 ? formatTime(knownDuration) : "0:00";
    lastTotalLabel = totalLabel;
    if (modalTimeTotal) modalTimeTotal.textContent = totalLabel;
  };

  const renderModalProgressUI = () => {
    progressRafId = 0;
    if (!isModalOpen || !activeVideo || !modalProgress) return;
    const duration = activeVideo.duration;
    const current = activeVideo.currentTime || 0;
    const pct = Number.isFinite(duration) && duration > 0 ? Math.min(100, (current / duration) * 100) : 0;

    if (Math.abs(pct - lastProgressPct) >= 0.15) {
      lastProgressPct = pct;
      modalProgress.value = pct.toFixed(1);
      modalProgress.style.setProperty("--progress", `${pct.toFixed(2)}%`);
    }

    const currentLabel = formatTime(current);
    if (modalTimeCurrent && currentLabel !== lastCurrentLabel) {
      lastCurrentLabel = currentLabel;
      modalTimeCurrent.textContent = currentLabel;
    }

    if (modalTimeTotal && Number.isFinite(duration) && duration > 0) {
      const totalLabel = formatTime(duration);
      if (totalLabel !== lastTotalLabel) {
        lastTotalLabel = totalLabel;
        modalTimeTotal.textContent = totalLabel;
      }
    }
  };

  const scheduleModalProgressUI = () => {
    if (progressRafId || !isModalOpen) return;
    progressRafId = requestAnimationFrame(renderModalProgressUI);
  };

  const updateModalPlayState = () => {
    if (!activeVideo) return;
    const paused = activeVideo.paused;
    modalStage?.classList.toggle("is-paused", paused);
    modalPlayBtn?.classList.toggle("is-paused", paused);
    modalPlayBtn?.setAttribute("aria-label", paused ? "Play video" : "Pause video");
  };

  const updateModalMuteState = () => {
    if (!activeVideo || !modalMuteBtn) return;
    const muted = activeVideo.muted || activeVideo.volume === 0;
    modalMuteBtn.classList.toggle("is-muted", muted);
    modalMuteBtn.setAttribute("aria-label", muted ? "Turn sound on" : "Mute video");
    modalMuteBtn.setAttribute("aria-pressed", String(!muted));
  };

  const setModalAspectRatio = (width, height, fallbackEl = null) => {
    if (!modalDialog) return;
    let w = width;
    let h = height;
    if (!(w > 0 && h > 0) && fallbackEl) {
      w = Number(fallbackEl.getAttribute("width")) || 0;
      h = Number(fallbackEl.getAttribute("height")) || 0;
    }
    const aspect = w > 0 && h > 0 ? w / h : 16 / 9;
    modalDialog.style.setProperty("--modal-aspect", aspect.toFixed(6));
    modalDialog.classList.toggle("is-portrait", aspect < 1);
  };

  const handleModalMetadata = () => {
    if (!isModalOpen || !activeVideo) return;
    setModalAspectRatio(activeVideo.videoWidth, activeVideo.videoHeight, activeVideo);
    if (Number.isFinite(activeVideo.duration) && activeVideo.duration > 0) {
      const totalLabel = formatTime(activeVideo.duration);
      if (modalTimeTotal && totalLabel !== lastTotalLabel) {
        lastTotalLabel = totalLabel;
        modalTimeTotal.textContent = totalLabel;
      }
    }
  };

  const attachModalVideoListeners = (video) => {
    video.addEventListener("play", updateModalPlayState);
    video.addEventListener("pause", updateModalPlayState);
    video.addEventListener("timeupdate", scheduleModalProgressUI);
    video.addEventListener("loadedmetadata", handleModalMetadata);
    video.addEventListener("volumechange", updateModalMuteState);
  };

  const detachModalVideoListeners = (video) => {
    video.removeEventListener("play", updateModalPlayState);
    video.removeEventListener("pause", updateModalPlayState);
    video.removeEventListener("timeupdate", scheduleModalProgressUI);
    video.removeEventListener("loadedmetadata", handleModalMetadata);
    video.removeEventListener("volumechange", updateModalMuteState);
  };

  const toggleModalPlayback = () => {
    if (!activeVideo || !isModalOpen) return;
    if (activeVideo.paused) {
      activeVideo.play().catch(() => {});
    } else {
      activeVideo.pause();
    }
  };

  const lockBodyScroll = () => {
    const scrollbarWidth = window.innerWidth - document.documentElement.clientWidth;
    if (scrollbarWidth > 0) {
      document.body.style.paddingRight = `${scrollbarWidth}px`;
    }
    document.body.classList.add("modal-open");
  };

  const unlockBodyScroll = () => {
    document.body.classList.remove("modal-open");
    document.body.style.paddingRight = "";
  };

  const openVideoModal = (controller) => {
    if (!modal || !modalStage || !controller) return;
    if (isModalOpen) closeVideoModal();

    const { wrap, video, poster, title, subtitle } = controller;
    if (!video) return;

    activeCard = controller;
    activeVideo = video;
    lastFocusedElement = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    isModalOpen = true;

    // 1. Pause ALL preview videos immediately so only one decoder plays
    for (const ctrl of cardControllers) {
      if (!ctrl.video.paused) ctrl.video.pause();
    }

    // 2. Keep the card visually populated with its poster while its <video> is in the modal
    if (poster) {
      wrap.style.backgroundImage = `url("${poster}")`;
    }
    wrap.classList.add("is-in-modal");

    // 3. Configure modal metadata & exact aspect ratio without recreating or reloading media
    if (modalTitle) modalTitle.textContent = title;
    if (modalSubtitle) modalSubtitle.textContent = subtitle;
    setModalAspectRatio(video.videoWidth, video.videoHeight, video);
    resetModalProgressUI(video.duration);

    // 4. Move the existing <video> element directly into the modal stage (zero second decoder)
    if (modalCenterPlay && modalCenterPlay.parentNode === modalStage) {
      modalStage.insertBefore(video, modalCenterPlay);
    } else {
      modalStage.prepend(video);
    }

    // 5. Ensure preloaded, restart strictly from 00:00, and unmute
    if (!controller.prewarmed) {
      controller.prewarmed = true;
      video.preload = "auto";
    }
    video.loop = true;
    video.playsInline = true;
    video.muted = false;
    video.volume = 1;

    try {
      if (video.readyState >= 1 && video.currentTime !== 0) {
        video.currentTime = 0;
      }
    } catch {
      // Ignore if media isn't seekable yet; playback will begin from 00:00 naturally
    }

    attachModalVideoListeners(video);

    lockBodyScroll();
    modal.classList.add("is-open");
    modal.setAttribute("aria-hidden", "false");

    // 6. Start playback synchronously inside user click gesture so sound is permitted
    const playPromise = video.play();
    if (playPromise && typeof playPromise.catch === "function") {
      playPromise.catch(() => {
        updateModalPlayState();
      });
    }

    updateModalMuteState();
    updateModalPlayState();

    if (modalDialog) {
      try {
        modalDialog.focus({ preventScroll: true });
      } catch {
        modalDialog.focus();
      }
    }
  };

  const closeVideoModal = () => {
    if (!modal || !isModalOpen) return;

    isModalOpen = false;
    const closingCard = activeCard;
    const video = activeVideo;

    if (progressRafId) {
      cancelAnimationFrame(progressRafId);
      progressRafId = 0;
    }

    if (video) {
      detachModalVideoListeners(video);
      video.pause();
      video.muted = true;
      video.loop = true;
    }

    modal.classList.remove("is-open");
    modal.setAttribute("aria-hidden", "true");
    unlockBodyScroll();

    // Return the reused <video> element cleanly back to its original card slot
    if (closingCard && video) {
      const { wrap, updateMuteButton, updateCardPlayState } = closingCard;
      wrap.insertBefore(video, wrap.firstChild);
      wrap.classList.remove("is-in-modal");
      wrap.style.backgroundImage = "";
      closingCard.manualPaused = false;
      activeCard = null;
      activeVideo = null;
      updateMuteButton();
      updateCardPlayState();
    } else {
      activeCard = null;
      activeVideo = null;
    }

    // Smoothly restore muted looping preview playback for currently visible video cards
    for (const ctrl of cardControllers) {
      if (ctrl.isVisible && !ctrl.manualPaused) {
        ctrl.video.muted = true;
        ctrl.video.loop = true;
        ctrl.updateMuteButton();
        ctrl.hasAttemptedPlay = true;
        ctrl.video.play().catch(() => ctrl.wrap.classList.add("is-paused"));
      }
    }

    if (lastFocusedElement && document.contains(lastFocusedElement)) {
      try {
        lastFocusedElement.focus({ preventScroll: true });
      } catch {
        lastFocusedElement.focus();
      }
    }
    lastFocusedElement = null;
  };

  // Wire up static modal UI listeners once
  if (modal) {
    modal.querySelectorAll("[data-modal-close]").forEach((el) => {
      el.addEventListener("click", (event) => {
        event.stopPropagation();
        closeVideoModal();
      });
    });

    modalStage?.addEventListener("click", (event) => {
      event.stopPropagation();
      toggleModalPlayback();
    });

    modalCenterPlay?.addEventListener("click", (event) => {
      event.stopPropagation();
      toggleModalPlayback();
    });

    modalPlayBtn?.addEventListener("click", (event) => {
      event.stopPropagation();
      toggleModalPlayback();
    });

    modalMuteBtn?.addEventListener("click", (event) => {
      event.stopPropagation();
      if (!activeVideo) return;
      activeVideo.muted = !activeVideo.muted;
      if (!activeVideo.muted && activeVideo.volume === 0) {
        activeVideo.volume = 1;
      }
      updateModalMuteState();
    });

    modalProgress?.addEventListener("input", (event) => {
      event.stopPropagation();
      if (!activeVideo) return;
      const duration = activeVideo.duration;
      if (Number.isFinite(duration) && duration > 0) {
        const pct = Number(event.target.value);
        lastProgressPct = pct;
        activeVideo.currentTime = (pct / 100) * duration;
        modalProgress.style.setProperty("--progress", `${pct}%`);
        const currentLabel = formatTime(activeVideo.currentTime);
        if (modalTimeCurrent && currentLabel !== lastCurrentLabel) {
          lastCurrentLabel = currentLabel;
          modalTimeCurrent.textContent = currentLabel;
        }
      }
    });
  }

  /* ===== Lazy Prewarm + Scroll-Friendly Viewport Muted Autoplay ===== */
  const prewarmObserver =
    "IntersectionObserver" in window
      ? new IntersectionObserver(
          (entries) => {
            for (const entry of entries) {
              if (!entry.isIntersecting) continue;
              const ctrl = wrapToController.get(entry.target);
              if (ctrl && !ctrl.prewarmed) {
                ctrl.prewarmed = true;
                ctrl.video.preload = "metadata";
              }
              prewarmObserver.unobserve(entry.target);
            }
          },
          { rootMargin: "260px 0px" }
        )
      : null;

  const autoplayObserver =
    "IntersectionObserver" in window
      ? new IntersectionObserver(
          (entries) => {
            for (const entry of entries) {
              const ctrl = wrapToController.get(entry.target);
              if (!ctrl) continue;

              ctrl.isVisible = entry.isIntersecting;
              if (entry.isIntersecting) {
                if (!ctrl.prewarmed) {
                  ctrl.prewarmed = true;
                  ctrl.video.preload = "auto";
                }
                if (!isModalOpen && !ctrl.manualPaused && ctrl.video.paused) {
                  ctrl.hasAttemptedPlay = true;
                  ctrl.video.play().catch(() => {
                    ctrl.wrap.classList.add("is-paused");
                  });
                }
              } else {
                ctrl.manualPaused = false;
                if (activeCard !== ctrl && !ctrl.video.paused) {
                  ctrl.video.pause();
                }
              }
            }
          },
          { threshold: 0.2 }
        )
      : null;

  document.querySelectorAll(".video-wrap").forEach((wrap) => {
    if (wrap.dataset.playerInitialized === "true") return;
    const video = wrap.querySelector(".project-video");
    if (!video) return;

    wrap.dataset.playerInitialized = "true";

    const muteBtn = wrap.querySelector(".mute-button");
    const poster = video.getAttribute("poster") || "";

    const projectCard = wrap.closest(".project");
    const title =
      wrap.dataset.title ||
      projectCard?.querySelector(".project-info h3")?.textContent?.trim() ||
      "Project Preview";
    const subtitle =
      wrap.dataset.subtitle ||
      projectCard?.querySelector(".project-info p")?.textContent?.trim() ||
      "";

    // Enforce muted looping inline defaults (playback triggered only when visible)
    video.muted = true;
    video.defaultMuted = true;
    video.loop = true;
    video.playsInline = true;
    video.setAttribute("muted", "");
    video.setAttribute("playsinline", "");
    video.setAttribute("loop", "");

    const updateCardPlayState = () => {
      if (activeCard === controller) return;
      const playing = !video.paused;
      wrap.classList.toggle("is-playing", playing);
      wrap.classList.toggle("is-paused", !playing && controller.hasAttemptedPlay);
    };

    const updateMuteButton = () => {
      if (activeCard === controller || !muteBtn) return;
      const muted = video.muted || video.volume === 0;
      muteBtn.classList.toggle("is-muted", muted);
      muteBtn.setAttribute("aria-label", muted ? "Turn sound on" : "Mute video");
      muteBtn.setAttribute("aria-pressed", String(!muted));
    };

    const controller = {
      wrap,
      video,
      poster,
      title,
      subtitle,
      isVisible: false,
      prewarmed: false,
      hasAttemptedPlay: false,
      manualPaused: false,
      updateMuteButton,
      updateCardPlayState,
    };
    cardControllers.push(controller);
    wrapToController.set(wrap, controller);

    // Mute button works independently and NEVER opens the modal
    muteBtn?.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      if (activeCard === controller) return;
      video.muted = !video.muted;
      if (!video.muted && video.volume === 0) {
        video.volume = 1;
      }
      if (!video.muted && video.paused) {
        controller.manualPaused = false;
        controller.hasAttemptedPlay = true;
        video.play().catch(() => {});
      }
      updateMuteButton();
    });

    // Clicking the video surface opens the expanded preview reusing this exact <video> from 00:00
    wrap.addEventListener("click", (event) => {
      if (event.target.closest(".mute-button")) return;
      event.preventDefault();
      event.stopPropagation();
      openVideoModal(controller);
    });

    video.addEventListener("play", updateCardPlayState);
    video.addEventListener("pause", updateCardPlayState);
    video.addEventListener("volumechange", updateMuteButton);

    updateMuteButton();
    updateCardPlayState();

    if (prewarmObserver) prewarmObserver.observe(wrap);
    if (autoplayObserver) {
      autoplayObserver.observe(wrap);
    } else if (cardControllers.length === 1) {
      controller.isVisible = true;
      controller.hasAttemptedPlay = true;
      video.play().catch(() => {});
    }
  });

  /* ===== Pause videos when browser tab is hidden ===== */
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      if (isModalOpen && activeVideo && !activeVideo.paused) {
        activeVideo.pause();
      }
      for (const ctrl of cardControllers) {
        if (!ctrl.video.paused) ctrl.video.pause();
      }
    } else if (!isModalOpen) {
      for (const ctrl of cardControllers) {
        if (ctrl.isVisible && !ctrl.manualPaused && ctrl.video.paused) {
          ctrl.video.play().catch(() => {});
        }
      }
    }
  });

  /* ===== Keyboard Controls (Escape, Spacebar, Mute) ===== */
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && isModalOpen) {
      event.preventDefault();
      closeVideoModal();
      return;
    }

    const activeEl = document.activeElement;
    const tag = activeEl?.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;

    if (isModalOpen) {
      if (event.code === "Space") {
        if (tag === "BUTTON") return;
        event.preventDefault();
        toggleModalPlayback();
      } else if (event.key === "m" || event.key === "M") {
        if (activeVideo) {
          activeVideo.muted = !activeVideo.muted;
          updateModalMuteState();
        }
      }
      return;
    }

    if (event.code === "Space" && tag !== "BUTTON" && tag !== "A") {
      for (const ctrl of cardControllers) {
        if (!ctrl.isVisible) continue;
        event.preventDefault();
        if (ctrl.video.paused) {
          ctrl.manualPaused = false;
          ctrl.video.play().catch(() => {});
        } else {
          ctrl.manualPaused = true;
          ctrl.video.pause();
        }
        break;
      }
    }
  });

  /* ===== Fast Non-Blocking Preloader ===== */
  const preloader = document.getElementById("preloader");
  const started = performance.now();
  let preloaderDismissed = false;

  const finishLoading = () => {
    if (preloaderDismissed) return;
    preloaderDismissed = true;
    const wait = Math.max(0, 300 - (performance.now() - started));
    setTimeout(() => {
      preloader?.classList.add("hide");
      document.body.classList.remove("is-loading");
      setTimeout(() => preloader?.remove(), 550);
    }, wait);
  };

  if (document.readyState === "interactive" || document.readyState === "complete") {
    finishLoading();
  } else {
    document.addEventListener("DOMContentLoaded", finishLoading, { once: true });
  }
  setTimeout(finishLoading, 1200);

  /* ===== Scroll Reveal ===== */
  const revealItems = document.querySelectorAll(".reveal");
  if ("IntersectionObserver" in window) {
    const revealObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.add("visible");
            revealObserver.unobserve(entry.target);
          }
        }
      },
      { threshold: 0.1 }
    );
    revealItems.forEach((item) => revealObserver.observe(item));
  } else {
    revealItems.forEach((item) => item.classList.add("visible"));
  }


  /* ===== Header Scroll Integration & Smooth Nav Indicator ===== */
  const headerEl = document.querySelector("header.nav");
  const navLinksContainer = document.querySelector(".nav-links");
  const navPill = navLinksContainer?.querySelector(".nav-pill") || null;
  const navSectionLinks = Array.from(document.querySelectorAll('.nav-links a[href^="#"]'));
  const navSectionIds = new Set(navSectionLinks.map((link) => link.getAttribute("href").slice(1)));
  const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  let navScrolled = false;
  let activeSectionId = null;
  let pillVisible = false;
  let scrollRafId = 0;
  let resizeRafId = 0;
  let navClickLocked = false;
  let navClickUnlockTimer = 0;

  if (navLinksContainer && navPill) {
    navLinksContainer.classList.add("has-pill");
  }

  const moveNavPillToLink = (targetLink, immediate = false) => {
    if (!navPill || !navLinksContainer) return;

    if (!targetLink) {
      if (pillVisible) {
        pillVisible = false;
        navPill.classList.remove("is-visible");
      }
      return;
    }

    const x = targetLink.offsetLeft;
    const y = targetLink.offsetTop;
    const w = targetLink.offsetWidth;
    const h = targetLink.offsetHeight;
    if (!(w > 0 && h > 0)) return;

    const applyCoords = () => {
      navPill.style.setProperty("--pill-x", `${x}px`);
      navPill.style.setProperty("--pill-y", `${y}px`);
      navPill.style.setProperty("--pill-w", `${w}px`);
      navPill.style.setProperty("--pill-h", `${h}px`);
    };

    if (immediate || !pillVisible || prefersReducedMotion.matches) {
      // Place pill silently at target before fading in so it never jumps from x=0
      navPill.classList.add("no-transition");
      applyCoords();
      void navPill.offsetWidth;
      navPill.classList.remove("no-transition");
      pillVisible = true;
      navPill.classList.add("is-visible");
    } else {
      applyCoords();
    }
  };

  const setActiveNavLink = (sectionId, immediate = false) => {
    const nextId = sectionId || null;
    if (nextId === activeSectionId && !immediate) return;
    activeSectionId = nextId;

    let activeLink = null;
    for (const link of navSectionLinks) {
      const isMatch = nextId !== null && link.getAttribute("href") === `#${nextId}`;
      link.classList.toggle("is-active", isMatch);
      if (isMatch) activeLink = link;
    }

    moveNavPillToLink(activeLink, immediate);
  };

  const releaseNavClickLock = () => {
    navClickLocked = false;
    if (navClickUnlockTimer) {
      clearTimeout(navClickUnlockTimer);
      navClickUnlockTimer = 0;
    }
  };

  const lockNavDuringProgrammaticScroll = () => {
    navClickLocked = true;
    if (navClickUnlockTimer) clearTimeout(navClickUnlockTimer);
    navClickUnlockTimer = setTimeout(releaseNavClickLock, prefersReducedMotion.matches ? 80 : 760);
  };

  const syncHeaderScrollState = () => {
    scrollRafId = 0;
    if (!headerEl) return;

    const y = window.scrollY;
    const scrolled = y > 16;
    if (scrolled !== navScrolled) {
      navScrolled = scrolled;
      headerEl.classList.toggle("is-scrolled", scrolled);
    }

    if (navClickLocked) return;

    if (y < 120) {
      setActiveNavLink(null);
      return;
    }

    // Ensure Contact highlights cleanly when scrolled to the bottom of the page
    const atPageBottom = window.innerHeight + y >= document.documentElement.scrollHeight - 24;
    if (atPageBottom && navSectionIds.has("contact")) {
      setActiveNavLink("contact");
    }
  };

  const onWindowScroll = () => {
    if (!scrollRafId) {
      scrollRafId = requestAnimationFrame(syncHeaderScrollState);
    }
  };

  syncHeaderScrollState();
  window.addEventListener("scroll", onWindowScroll, { passive: true });

  if ("onscrollend" in window) {
    window.addEventListener("scrollend", releaseNavClickLock, { passive: true });
  }
  window.addEventListener("wheel", releaseNavClickLock, { passive: true });
  window.addEventListener("touchstart", releaseNavClickLock, { passive: true });

  const syncPillLayout = () => {
    resizeRafId = 0;
    if (!activeSectionId) return;
    const activeLink = navSectionLinks.find((link) => link.getAttribute("href") === `#${activeSectionId}`);
    if (activeLink) moveNavPillToLink(activeLink, true);
  };

  window.addEventListener(
    "resize",
    () => {
      if (!resizeRafId) resizeRafId = requestAnimationFrame(syncPillLayout);
    },
    { passive: true }
  );

  if (document.fonts && typeof document.fonts.ready?.then === "function") {
    document.fonts.ready.then(syncPillLayout);
  }

  if ("IntersectionObserver" in window && navSectionLinks.length) {
    const trackedSections = navSectionLinks
      .map((link) => document.querySelector(link.getAttribute("href")))
      .filter(Boolean);

    const sectionObserver = new IntersectionObserver(
      (entries) => {
        if (navClickLocked) return;
        for (const entry of entries) {
          if (entry.isIntersecting && window.scrollY >= 120) {
            setActiveNavLink(entry.target.id);
          }
        }
      },
      { rootMargin: "-32% 0px -56% 0px", threshold: 0 }
    );

    trackedSections.forEach((section) => sectionObserver.observe(section));
  }

  /* ===== Smooth Anchor Navigation ===== */
  document.querySelectorAll('a[href^="#"]').forEach((link) => {
    link.addEventListener("click", (event) => {
      const href = link.getAttribute("href");
      if (!href || href === "#") return;
      const target = document.querySelector(href);
      if (!target) return;
      event.preventDefault();

      const targetId = href.slice(1);
      if (targetId === "top") {
        lockNavDuringProgrammaticScroll();
        setActiveNavLink(null);
      } else if (navSectionIds.has(targetId)) {
        lockNavDuringProgrammaticScroll();
        setActiveNavLink(targetId);
      }

      target.scrollIntoView({
        behavior: prefersReducedMotion.matches ? "auto" : "smooth",
        block: "start",
      });
    });
  });
})();
