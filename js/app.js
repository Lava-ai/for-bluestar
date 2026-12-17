/* ==========================================================================
   Birthday Journal · For Bluestar — 交互
   --------------------------------------------------------------------------
   - 大部分文案在 index.html
   - 题目在下面的 QUIZ 里
   - 背景音乐在下面的 CONFIG 里；当前是 CC0 纯音乐
     《Ukulele Song》— Rafael Krux（已做尾音渐弱，循环播放）
   ========================================================================== */

(() => {
  'use strict';

  // 换新的进度版本，避免旧版试玩时留下的“已完成”状态被带进这一版。
  const STORAGE_KEY = 'birthday-journal-v3';

  const CONFIG = {
    // “Ukulele Song” — Rafael Krux（CC0 1.0 公共领域）。
    // 官方曲目页：https://freepd.cn/music/track/ukulele-song
    // 当前文件已加尾部渐弱，方便 <audio loop> 接回前奏；换歌时直接替换本路径即可。
    music: 'assets/audio/ukulele-song.mp3'
  };

  // 三个回忆小问题。答案都在前面的章节里。
  const QUIZ = [
    {
      question: '高中时，\n我为什么总去新华书店？',
      options: ['看书', '看你', '写作业'],
      answer: 1,
      hint: '提示：那段时间，我其实不太爱看书。'
    },
    {
      question: '第一次去深圳，\n去哪里看了日出？',
      options: ['深圳湾', '人才公园', '坪山天文台'],
      answer: 0,
      hint: '提示：那天是在海边看的日出。'
    },
    {
      question: '第一次看音律联觉，\n主题是什么？',
      options: ['熠曲丰碑', '不觅浪尘', '昔时我见'],
      answer: 0,
      hint: '提示：那一年，大粥批时代刚开始。'
    }
  ];

  const params = new URLSearchParams(window.location.search);
  const preview = params.get('preview') === '1';
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const stampsTotal = QUIZ.length;
  const quickDelay = reducedMotion ? 0 : 850;
  const answerDelay = reducedMotion ? 0 : 1100;

  const dom = {
    book: document.querySelector('.book'),
    openBook: document.getElementById('openBook'),
    musicToggle: document.getElementById('musicToggle'),
    bgMusic: document.getElementById('bgMusic'),
    quizCard: document.getElementById('quizCard'),
    stamps: Array.from(document.querySelectorAll('#stamps .stamp')),
    quizBody: document.getElementById('quizBody'),
    quizCount: document.getElementById('quizCount'),
    quizQuestion: document.getElementById('quizQuestion'),
    quizOptions: document.getElementById('quizOptions'),
    quizFeedback: document.getElementById('quizFeedback'),
    quizHint: document.getElementById('quizHint'),
    hintButton: document.getElementById('hintButton'),
    quizDone: document.getElementById('quizDone'),
    giftSealed: document.getElementById('giftSealed'),
    giftReveal: document.getElementById('giftReveal'),
    sealedTitle: document.getElementById('sealedTitle'),
    sealedText: document.getElementById('sealedText'),
    tearTape: document.getElementById('tearTape'),
    sealedBack: document.getElementById('sealedBack'),
    confettiCanvas: document.getElementById('confettiCanvas'),
    toast: document.getElementById('toast')
  };

  let state = { quizDone: false, giftOpened: false };
  try {
    const saved = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || 'null');
    if (saved && typeof saved === 'object') {
      state.quizDone = Boolean(saved.quizDone);
      state.giftOpened = Boolean(saved.giftOpened);
    }
  } catch (error) {
    // 本地存储不可用时，仍然可以完整走完这一次。
  }

  if (preview) {
    document.documentElement.classList.add('is-preview');
  }

  let questionIndex = 0;
  let wrongAttempts = 0;
  let quizLocked = false;
  let earnedStamps = state.quizDone ? stampsTotal : 0;
  let hintOpen = false;
  let toastTimer = 0;

  /* ------------------------------------------------------------------------
     Helpers
     ------------------------------------------------------------------------ */
  function saveState() {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (error) {
      // 不打断体验。
    }
  }

  function showToast(message) {
    if (!dom.toast) return;
    dom.toast.textContent = message;
    dom.toast.classList.add('is-visible');
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
      dom.toast.classList.remove('is-visible');
    }, 2200);
  }

  function setOptionsDisabled(disabled) {
    Array.from(dom.quizOptions.querySelectorAll('.quiz-option')).forEach((button) => {
      button.disabled = disabled;
    });
  }

  /* ------------------------------------------------------------------------
     Reveal on scroll
     ------------------------------------------------------------------------ */
  const revealItems = Array.from(document.querySelectorAll('.reveal'));

  function initReveal() {
    if (preview || reducedMotion || !('IntersectionObserver' in window)) {
      revealItems.forEach((item) => item.classList.add('is-visible'));
      return;
    }

    const observer = new IntersectionObserver((entries, instance) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          instance.unobserve(entry.target);
        }
      });
    }, {
      threshold: 0.08,
      rootMargin: '0px 0px -6% 0px'
    });

    revealItems.forEach((item) => observer.observe(item));
  }

  /* ------------------------------------------------------------------------
     Gift state
     ------------------------------------------------------------------------ */
  function applyGiftState() {
    if (state.giftOpened) {
      dom.giftSealed.hidden = true;
      dom.giftSealed.classList.remove('is-tearing');
      dom.giftReveal.hidden = false;
      dom.giftReveal.classList.add('is-open');
      return;
    }

    dom.giftSealed.hidden = false;
    dom.giftReveal.hidden = true;
    dom.giftReveal.classList.remove('is-open');

    if (state.quizDone) {
      dom.sealedTitle.textContent = '胶带可以拆了。';
      dom.sealedText.textContent = '轻触按钮，拆开这一页。';
      dom.tearTape.hidden = false;
      dom.tearTape.disabled = false;
      dom.sealedBack.hidden = true;
    } else {
      const remaining = Math.max(0, stampsTotal - earnedStamps);
      dom.sealedTitle.textContent = '这一页，还封着。';
      dom.sealedText.textContent = remaining > 0
        ? `还差 ${remaining} 枚印章。先去前面把它们盖好，再来拆这一页吧。`
        : '先去前面把印章盖好，再来拆这一页吧。';
      dom.tearTape.hidden = true;
      dom.tearTape.disabled = false;
      dom.sealedBack.hidden = false;
    }
  }

  /* ------------------------------------------------------------------------
     Music
     ------------------------------------------------------------------------ */
  function updateMusicUi() {
    if (!dom.musicToggle || !dom.bgMusic) return;
    const playing = !dom.bgMusic.paused && !dom.bgMusic.ended;
    dom.musicToggle.classList.toggle('is-playing', playing);
    dom.musicToggle.setAttribute('aria-pressed', String(playing));
    dom.musicToggle.setAttribute('aria-label', playing ? '暂停背景音乐 Ukulele Song' : '播放背景音乐 Ukulele Song — Rafael Krux');
  }

  function initAudio() {
    if (CONFIG.music) {
      dom.bgMusic.src = CONFIG.music;
      dom.musicToggle.hidden = false;
      dom.bgMusic.addEventListener('play', updateMusicUi);
      dom.bgMusic.addEventListener('pause', updateMusicUi);
      dom.bgMusic.addEventListener('ended', updateMusicUi);

      dom.musicToggle.addEventListener('click', () => {
        if (dom.bgMusic.paused) {
          dom.bgMusic.play().catch(() => {});
        } else {
          dom.bgMusic.pause();
        }
      });

      dom.openBook.addEventListener('click', () => {
        if (dom.bgMusic.paused) {
          dom.bgMusic.play().catch(() => {});
        }
      });
    } else {
      dom.musicToggle.hidden = true;
    }
  }

  /* The floating music button stays out of the way while the cover is on screen. */
  function syncMusicCoverVisibility() {
    const cover = document.getElementById('cover');
    if (!cover) return;
    const rect = cover.getBoundingClientRect();
    const visible = Math.min(rect.bottom, window.innerHeight) - Math.max(rect.top, 0);
    const ratio = Math.max(0, Math.min(1, visible / window.innerHeight));
    document.documentElement.classList.toggle('is-cover-visible', ratio > 0.55);
  }

  function initMusicCoverVisibility() {
    const cover = document.getElementById('cover');
    if (!cover) return;
    syncMusicCoverVisibility();
    if (!('IntersectionObserver' in window)) {
      window.addEventListener('scroll', syncMusicCoverVisibility, { passive: true });
      return;
    }
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        document.documentElement.classList.toggle('is-cover-visible', entry.intersectionRatio > 0.55);
      });
    }, { threshold: [0, 0.25, 0.5, 0.55, 0.75, 1] });
    observer.observe(cover);
  }

  /* ------------------------------------------------------------------------
     Quiz
     ------------------------------------------------------------------------ */
  function markStamp(index) {
    const stamp = dom.stamps[index];
    if (stamp) {
      stamp.classList.add('is-earned');
    }
    earnedStamps = Math.max(earnedStamps, index + 1);
    applyGiftState();
  }

  function renderQuestion() {
    const question = QUIZ[questionIndex];
    if (!question) {
      completeQuiz();
      return;
    }

    dom.quizCount.textContent = `第 ${questionIndex + 1} / ${stampsTotal} 题`;
    dom.quizQuestion.textContent = question.question;
    dom.quizOptions.textContent = '';

    question.options.forEach((optionText, optionIndex) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'quiz-option';
      button.dataset.index = String(optionIndex);
      button.textContent = optionText;
      dom.quizOptions.appendChild(button);
    });

    dom.quizFeedback.textContent = '';
    dom.quizHint.textContent = question.hint || '';
    dom.quizHint.hidden = true;
    dom.hintButton.hidden = !question.hint;
    dom.hintButton.setAttribute('aria-expanded', 'false');
    dom.hintButton.textContent = '给我一点提示';
    hintOpen = false;
    wrongAttempts = 0;
    quizLocked = false;
  }

  function nextQuestion() {
    questionIndex += 1;
    if (questionIndex >= stampsTotal) {
      completeQuiz();
    } else {
      renderQuestion();
    }
  }

  function completeQuiz() {
    state.quizDone = true;
    earnedStamps = stampsTotal;
    dom.stamps.forEach((stamp) => stamp.classList.add('is-earned'));
    dom.quizBody.hidden = true;
    dom.quizDone.hidden = false;
    saveState();
    applyGiftState();
  }

  function initQuiz() {
    if (state.quizDone) {
      earnedStamps = stampsTotal;
      dom.stamps.forEach((stamp) => stamp.classList.add('is-earned'));
      dom.quizBody.hidden = true;
      dom.quizDone.hidden = false;
      applyGiftState();
      return;
    }

    dom.quizBody.hidden = false;
    dom.quizDone.hidden = true;
    renderQuestion();

    dom.quizOptions.addEventListener('click', (event) => {
      const target = event.target.closest('.quiz-option');
      if (!target || quizLocked || state.quizDone) return;

      const chosen = Number(target.dataset.index);
      const question = QUIZ[questionIndex];

      if (chosen === question.answer) {
        quizLocked = true;
        target.classList.add('is-correct');
        setOptionsDisabled(true);
        markStamp(questionIndex);
        dom.quizFeedback.textContent = '答对啦，盖一枚章。';
        window.setTimeout(nextQuestion, quickDelay);
        return;
      }

      wrongAttempts += 1;
      target.classList.add('is-wrong');
      dom.quizFeedback.textContent = wrongAttempts === 1
        ? '差一点点，再想想～'
        : '没关系，我替你翻过去。';
      window.setTimeout(() => {
        target.classList.remove('is-wrong');
      }, 460);

      if (wrongAttempts >= 2) {
        quizLocked = true;
        const correctButton = dom.quizOptions.querySelector(`[data-index="${question.answer}"]`);
        if (correctButton) {
          correctButton.classList.add('is-correct');
        }
        setOptionsDisabled(true);
        markStamp(questionIndex);
        dom.quizFeedback.textContent = `没关系，正确答案是「${question.options[question.answer]}」。我替你翻过去。`;
        window.setTimeout(nextQuestion, answerDelay);
      }
    });

    dom.hintButton.addEventListener('click', () => {
      hintOpen = !hintOpen;
      dom.quizHint.hidden = !hintOpen;
      dom.hintButton.setAttribute('aria-expanded', String(hintOpen));
      dom.hintButton.textContent = hintOpen ? '收起提示' : '给我一点提示';
    });
  }

  /* ------------------------------------------------------------------------
     Sealed page → voucher
     ------------------------------------------------------------------------ */
  function initTear() {
    dom.tearTape.addEventListener('click', () => {
      if (!state.quizDone || state.giftOpened) return;
      if (dom.giftSealed.classList.contains('is-tearing')) return;

      dom.tearTape.disabled = true;
      dom.giftSealed.classList.add('is-tearing');

      window.setTimeout(() => {
        state.giftOpened = true;
        saveState();
        dom.giftSealed.hidden = true;
        dom.giftSealed.classList.remove('is-tearing');
        dom.giftReveal.hidden = false;
        void dom.giftReveal.offsetWidth;
        dom.giftReveal.classList.add('is-open');
        dom.tearTape.disabled = false;
        launchConfetti();
      }, reducedMotion ? 30 : 640);
    });
  }

  /* ------------------------------------------------------------------------
     Confetti
     ------------------------------------------------------------------------ */
  function launchConfetti() {
    if (!dom.confettiCanvas || reducedMotion) return;

    const wrap = dom.confettiCanvas.parentElement;
    const canvas = dom.confettiCanvas;
    const width = wrap.clientWidth;
    const height = wrap.clientHeight;
    if (!width || !height) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const colors = ['#d18f80', '#e8c98a', '#95a185', '#be6a54', '#f6e8d2', '#b76b5d'];
    const pieces = Array.from({ length: 64 }, () => {
      const maxLife = 130 + Math.random() * 80;
      return {
        x: width / 2 + (Math.random() - 0.5) * width * 0.5,
        y: height * 0.18 + Math.random() * height * 0.08,
        vx: (Math.random() - 0.5) * 4.4,
        vy: -1.2 - Math.random() * 4.6,
        g: 0.08 + Math.random() * 0.035,
        w: 4 + Math.random() * 6,
        h: 6 + Math.random() * 8,
        rot: Math.random() * Math.PI,
        vr: (Math.random() - 0.5) * 0.2,
        color: colors[Math.floor(Math.random() * colors.length)],
        life: 0,
        maxLife,
        round: Math.random() < 0.36
      };
    });

    let start = 0;

    function frame(now) {
      if (!start) start = now;
      const elapsed = now - start;
      ctx.clearRect(0, 0, width, height);
      let alive = false;

      pieces.forEach((piece) => {
        piece.life += 1;
        if (piece.life > piece.maxLife) return;

        piece.vy += piece.g;
        piece.vx *= 0.997;
        piece.x += piece.vx;
        piece.y += piece.vy;
        piece.rot += piece.vr;

        if (piece.y > height + 24) return;
        alive = true;

        const fade = Math.max(0, Math.min(1, (piece.maxLife - piece.life) / 50));
        ctx.save();
        ctx.globalAlpha = fade;
        ctx.translate(piece.x, piece.y);
        ctx.rotate(piece.rot);
        ctx.fillStyle = piece.color;
        if (piece.round) {
          ctx.beginPath();
          ctx.arc(0, 0, piece.w / 2, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillRect(-piece.w / 2, -piece.h / 2, piece.w, piece.h);
        }
        ctx.restore();
      });

      if (alive && elapsed < 4200) {
        window.requestAnimationFrame(frame);
      } else {
        ctx.clearRect(0, 0, width, height);
      }
    }

    window.requestAnimationFrame(frame);
  }

  /* ------------------------------------------------------------------------
     Boot
     ------------------------------------------------------------------------ */
  function scrollToHash() {
    if (!window.location.hash) return;
    const target = document.getElementById(window.location.hash.slice(1));
    if (!target) return;
    if (preview) {
      window.requestAnimationFrame(() => {
        target.scrollIntoView({ block: 'start' });
      });
    }
  }

  function boot() {
    initReveal();
    initAudio();
    initMusicCoverVisibility();
    initQuiz();
    initTear();
    applyGiftState();
    scrollToHash();
  }

  boot();
})();
