(() => {
  "use strict";

  const QUESTIONS_URL = "./questions.json";
  const GAS_EXEC_URL =
    "https://script.google.com/macros/s/AKfycbxR-o3cEY7nRCgX29_fG07tUBUKG37jkvk_oq0VQBe3JO-veO5kaTW-Gz40XBwdQUwp/exec";
  const GEMINI_APP_URL = "https://gemini.google.com/app";
  const BUNDLE_SIZE = 5;
  const MATH_GRADES = ["1-1", "1-2", "2-1", "2-2"];

  const STORAGE_KEYS = {
    stamps: "stepQuizLeafStamps",
    lastSession: "stepQuizLastSession",
    completedBundles: "stepQuizCompletedBundles",
    pendingLogs: "pendingLogs",
    reviewIds: "stepQuizReviewIds"
  };

  const state = {
    questions: [],
    bundles: [],
    selectedGrade: "1-1",
    currentBundle: null,
    questionIndex: 0,
    isHintOpen: false,
    isAnswered: false,
    bundleFinalized: false,
    isFlushingLogs: false,
    pendingFlushRequested: false,
    currentSpeechText: "",
    reviewSpeechText: "",
    reviewItems: [],
    reviewIndex: 0,
    activeRecognition: null,
    cancelCurrentRecognition: null,
    geminiPreviewTimer: null
  };

  const dom = {};

  document.addEventListener("DOMContentLoaded", init);

  function init() {
    cacheDom();
    bindEvents();
    renderStampCount();
    registerServiceWorker();
    flushPendingLogs();
    loadQuestions();
  }

  function cacheDom() {
    dom.homeView = document.getElementById("home-view");
    dom.quizView = document.getElementById("quiz-view");
    dom.reviewView = document.getElementById("review-view");
    dom.completeView = document.getElementById("complete-view");

    dom.homeStampCount = document.getElementById("home-stamp-count");
    dom.loadNotice = document.getElementById("load-notice");
    dom.loadNoticeText = document.getElementById("load-notice-text");
    dom.retryLoadBtn = document.getElementById("retry-load-btn");

    dom.resumeBtn = document.getElementById("resume-btn");
    dom.resumeSubtitle = document.getElementById("resume-subtitle");

    dom.reviewHomeSection = document.getElementById("review-home-section");
    dom.reviewHomeBtn = document.getElementById("review-home-btn");
    dom.reviewHomeTitle = document.getElementById("review-home-title");

    dom.mathToggleBtn = document.getElementById("math-toggle-btn");
    dom.mathPanel = document.getElementById("math-panel");
    dom.gradeChips = document.getElementById("grade-chips");
    dom.mathUnitList = document.getElementById("math-unit-list");

    dom.enToggleBtn = document.getElementById("en-toggle-btn");
    dom.enPanel = document.getElementById("en-panel");
    dom.enUnitList = document.getElementById("en-unit-list");

    dom.quizUnitTag = document.getElementById("quiz-unit-tag");
    dom.quizStepDots = document.getElementById("quiz-step-dots");
    dom.quizStepText = document.getElementById("quiz-step-text");
    dom.quizQuestion = document.getElementById("quiz-question");
    dom.quizPronunciation = document.getElementById("quiz-pronunciation");
    dom.voiceArea = document.getElementById("voice-area");
    dom.ttsBtn = document.getElementById("tts-btn");
    dom.ttsBtnLabel = document.getElementById("tts-btn-label");
    dom.sttBtn = document.getElementById("stt-btn");
    dom.sttBtnLabel = document.getElementById("stt-btn-label");
    dom.voiceStatus = document.getElementById("voice-status");
    dom.voiceStatusMain = document.getElementById("voice-status-main");
    dom.voiceStatusSub = document.getElementById("voice-status-sub");
    dom.hintToggleBtn = document.getElementById("hint-toggle-btn");
    dom.hintToggleLabel = document.getElementById("hint-toggle-label");
    dom.hintBox = document.getElementById("hint-box");
    dom.hintText = document.getElementById("hint-text");
    dom.choicesList = document.getElementById("choices-list");
    dom.feedbackBox = document.getElementById("feedback-box");
    dom.feedbackExplain = document.getElementById("feedback-explain");
    dom.nextQuestionBtn = document.getElementById("next-question-btn");
    dom.geminiBtn = document.getElementById("gemini-btn");
    dom.reviewToggleBtn = document.getElementById("review-toggle-btn");
    dom.geminiStatus = document.getElementById("gemini-status");
    dom.geminiStatusText = document.getElementById("gemini-status-text");
    dom.geminiPromptPreview = document.getElementById("gemini-prompt-preview");
    dom.geminiFallbackLink = document.getElementById("gemini-fallback-link");
    dom.restBtn = document.getElementById("rest-btn");

    dom.reviewUnitTag = document.getElementById("review-unit-tag");
    dom.reviewStepDots = document.getElementById("review-step-dots");
    dom.reviewStepText = document.getElementById("review-step-text");
    dom.reviewCard = document.getElementById("review-card");
    dom.reviewQuestion = document.getElementById("review-question");
    dom.reviewPronunciation = document.getElementById("review-pronunciation");
    dom.reviewTtsWrap = document.getElementById("review-tts-wrap");
    dom.reviewTtsBtn = document.getElementById("review-tts-btn");
    dom.reviewChoicesList = document.getElementById("review-choices-list");
    dom.reviewExplain = document.getElementById("review-explain");
    dom.reviewUnderstoodBtn = document.getElementById("review-understood-btn");
    dom.reviewNextBtn = document.getElementById("review-next-btn");
    dom.reviewEmptyCard = document.getElementById("review-empty-card");
    dom.reviewEmptyHomeBtn = document.getElementById("review-empty-home-btn");
    dom.reviewRestBtn = document.getElementById("review-rest-btn");

    dom.completeUnitLabel = document.getElementById("complete-unit-label");
    dom.completeTotalStamps = document.getElementById("complete-total-stamps");
    dom.completeHomeBtn = document.getElementById("complete-home-btn");
  }

  function bindEvents() {
    dom.retryLoadBtn.addEventListener("click", loadQuestions);
    dom.resumeBtn.addEventListener("click", handleResumeClick);
    dom.reviewHomeBtn.addEventListener("click", startReviewMode);

    dom.mathToggleBtn.addEventListener("click", () => {
      toggleAccordion(dom.mathToggleBtn, dom.mathPanel);
    });

    dom.enToggleBtn.addEventListener("click", () => {
      toggleAccordion(dom.enToggleBtn, dom.enPanel);
    });

    dom.gradeChips.addEventListener("click", (event) => {
      const chip = event.target.closest(".grade-chip");
      if (!chip) return;
      const grade = chip.dataset.grade;
      if (!grade) return;
      state.selectedGrade = grade;
      updateGradeChipSelection();
      renderMathUnitList();
    });

    dom.hintToggleBtn.addEventListener("click", toggleHint);
    dom.ttsBtn.addEventListener("click", handleTtsClick);
    dom.sttBtn.addEventListener("click", handleSttClick);
    dom.nextQuestionBtn.addEventListener("click", handleNextQuestion);
    dom.geminiBtn.addEventListener("click", handleGeminiClick);
    dom.reviewToggleBtn.addEventListener("click", handleReviewToggleClick);
    dom.restBtn.addEventListener("click", returnToHome);
    dom.reviewTtsBtn.addEventListener("click", handleReviewTtsClick);
    dom.reviewUnderstoodBtn.addEventListener("click", handleReviewUnderstood);
    dom.reviewNextBtn.addEventListener("click", handleReviewNext);
    dom.reviewEmptyHomeBtn.addEventListener("click", returnToHome);
    dom.reviewRestBtn.addEventListener("click", returnToHome);
    dom.completeHomeBtn.addEventListener("click", returnToHome);

    window.addEventListener("pagehide", stopSpeechActivities);

    window.addEventListener("online", () => {
      flushPendingLogs();
    });

    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") {
        flushPendingLogs();
      }
    });
  }

  function registerServiceWorker() {
    if (!("serviceWorker" in navigator)) return;
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("./sw.js").catch(() => {
        // 오프라인 또는 미지원 환경에서도 앱은 정상 동작합니다.
      });
    });
  }

  async function loadQuestions() {
    setLoadNotice(true, "문제를 불러오는 중이에요.", false);
    dom.resumeBtn.disabled = true;

    try {
      const response = await fetch(QUESTIONS_URL, { cache: "no-cache" });
      if (!response.ok) {
        throw new Error("load-unavailable");
      }
      const data = await response.json();
      if (!Array.isArray(data) || data.length === 0) {
        throw new Error("empty-questions");
      }

      state.questions = data;
      state.bundles = buildBundles(data);
      setLoadNotice(false, "", false);
      dom.resumeBtn.disabled = false;
      renderHomeLists();
      renderReviewHomeCard();
      updateResumeButton();
    } catch (_) {
      setLoadNotice(
        true,
        "문제를 아직 불러오지 못했어요. 인터넷 연결을 확인한 뒤 다시 눌러 주세요.",
        true
      );
      dom.resumeBtn.disabled = true;
    }
  }

  function setLoadNotice(visible, text, showRetry) {
    dom.loadNotice.classList.toggle("is-hidden", !visible);
    dom.loadNoticeText.textContent = text;
    dom.retryLoadBtn.classList.toggle("is-hidden", !showRetry);
  }

  function isEnglishSubject(subject) {
    return subject === "english" || subject === "en";
  }

  function getAnswerIndex(question) {
    if (!question) return -1;
    if (
      typeof question.answerIndex === "number" &&
      Number.isInteger(question.answerIndex)
    ) {
      return question.answerIndex;
    }
    if (
      question.answerIndex !== undefined &&
      question.answerIndex !== null &&
      question.answerIndex !== ""
    ) {
      const numeric = Number(question.answerIndex);
      if (Number.isInteger(numeric)) {
        return numeric;
      }
    }
    if (
      typeof question.answer === "string" &&
      Array.isArray(question.choices)
    ) {
      return question.choices.indexOf(question.answer);
    }
    return -1;
  }

  function getQuestionExplanation(question) {
    if (!question) return "";
    if (
      typeof question.explanation === "string" &&
      question.explanation !== ""
    ) {
      return question.explanation;
    }
    if (typeof question.explain === "string") {
      return question.explain;
    }
    return "";
  }

  function buildBundles(questions) {
    const unitMap = new Map();

    questions.forEach((item) => {
      if (!item || !item.subject || !item.grade || !item.unitName) return;
      const unitOrder = Number(item.unitOrder) || 0;
      const unitKey = `${item.subject}::${item.grade}::${unitOrder}::${item.unitName}`;

      if (!unitMap.has(unitKey)) {
        unitMap.set(unitKey, {
          subject: item.subject,
          grade: item.grade,
          unitOrder,
          unitName: item.unitName,
          items: []
        });
      }
      unitMap.get(unitKey).items.push(item);
    });

    const sortedUnits = Array.from(unitMap.values()).sort((a, b) => {
      if (isEnglishSubject(a.subject) !== isEnglishSubject(b.subject)) {
        return isEnglishSubject(a.subject) ? 1 : -1;
      }
      const gradeIdxA = MATH_GRADES.indexOf(a.grade);
      const gradeIdxB = MATH_GRADES.indexOf(b.grade);
      if (gradeIdxA !== gradeIdxB) {
        if (gradeIdxA === -1) return 1;
        if (gradeIdxB === -1) return -1;
        return gradeIdxA - gradeIdxB;
      }
      if (a.unitOrder !== b.unitOrder) {
        return a.unitOrder - b.unitOrder;
      }
      return a.unitName.localeCompare(b.unitName, "ko");
    });

    const bundles = [];
    sortedUnits.forEach((unit) => {
      for (let i = 0; i < unit.items.length; i += BUNDLE_SIZE) {
        const chunk = unit.items.slice(i, i + BUNDLE_SIZE);
        const bundleIndex = Math.floor(i / BUNDLE_SIZE);
        const startNum = i + 1;
        const endNum = i + chunk.length;
        const id = `${unit.subject}::${unit.grade}::${unit.unitOrder}::${unit.unitName}::${bundleIndex}`;
        const firstLabel =
          chunk[0] && typeof chunk[0].bundleLabel === "string"
            ? chunk[0].bundleLabel.trim()
            : "";
        const bundleLabel =
          firstLabel || `${unit.unitName} (${startNum}~${endNum}번)`;

        bundles.push({
          id,
          subject: unit.subject,
          grade: unit.grade,
          unitOrder: unit.unitOrder,
          unitName: unit.unitName,
          bundleLabel,
          bundleIndex,
          startNum,
          endNum,
          questions: chunk
        });
      }
    });

    return bundles;
  }

  function renderHomeLists() {
    updateGradeChipSelection();
    renderMathUnitList();
    renderEnglishUnitList();
  }

  function toggleAccordion(btn, panel) {
    const isExpanded = btn.getAttribute("aria-expanded") === "true";
    btn.setAttribute("aria-expanded", String(!isExpanded));
    panel.classList.toggle("is-hidden", isExpanded);
  }

  function updateGradeChipSelection() {
    const chips = dom.gradeChips.querySelectorAll(".grade-chip");
    chips.forEach((chip) => {
      const active = chip.dataset.grade === state.selectedGrade;
      chip.classList.toggle("is-selected", active);
      chip.setAttribute("aria-selected", String(active));
    });
  }

  function renderMathUnitList() {
    const bundles = state.bundles.filter(
      (b) => b.subject === "math" && b.grade === state.selectedGrade
    );

    dom.mathUnitList.textContent = "";

    if (bundles.length === 0) {
      const empty = document.createElement("p");
      empty.className = "empty-grade-note";
      empty.textContent = "준비 중인 학년이에요. 곧 천천히 채워질 예정이에요.";
      dom.mathUnitList.appendChild(empty);
      return;
    }

    const completedSet = new Set(getCompletedBundles());
    bundles.forEach((bundle) => {
      dom.mathUnitList.appendChild(
        createUnitButton(bundle, completedSet.has(bundle.id), true)
      );
    });
  }

  function renderEnglishUnitList() {
    const bundles = state.bundles.filter((b) => isEnglishSubject(b.subject));
    dom.enUnitList.textContent = "";

    if (bundles.length === 0) {
      const empty = document.createElement("p");
      empty.className = "empty-grade-note";
      empty.textContent = "준비 중인 단원이에요.";
      dom.enUnitList.appendChild(empty);
      return;
    }

    const completedSet = new Set(getCompletedBundles());
    bundles.forEach((bundle) => {
      dom.enUnitList.appendChild(
        createUnitButton(bundle, completedSet.has(bundle.id), false)
      );
    });
  }

  function createUnitButton(bundle, isCompleted, showOrder) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "unit-btn";
    btn.addEventListener("click", () => startBundle(bundle, 0));

    const main = document.createElement("span");
    main.className = "unit-btn-main";

    const title = document.createElement("span");
    title.className = "unit-btn-title";
    const label = bundle.bundleLabel || `${bundle.unitName} (${bundle.startNum}~${bundle.endNum}번)`;
    title.textContent = showOrder
      ? `${bundle.unitOrder}. ${label}`
      : label;

    const meta = document.createElement("span");
    meta.className = "unit-btn-meta";
    meta.textContent = `${bundle.questions.length}문항 · 힌트와 함께 천천히`;

    main.appendChild(title);
    main.appendChild(meta);

    const right = document.createElement("span");
    right.className = "unit-btn-right";

    if (isCompleted) {
      const doneTag = document.createElement("span");
      doneTag.className = "unit-done-tag";
      doneTag.textContent = "확인함";
      right.appendChild(doneTag);
    }

    right.appendChild(createArrowSvg());

    btn.appendChild(main);
    btn.appendChild(right);
    return btn;
  }

  function updateResumeButton() {
    if (state.bundles.length === 0) {
      dom.resumeSubtitle.textContent = "문제를 준비하고 있어요";
      return;
    }

    const target = resolveResumeTarget();
    const { bundle, questionIndex, hasSaved } = target;
    const prefix = getTagPrefix(bundle);
    const label =
      bundle.bundleLabel ||
      `${bundle.unitName} (${bundle.startNum}~${bundle.endNum}번)`;

    if (hasSaved && questionIndex > 0) {
      dom.resumeSubtitle.textContent = `${prefix} · ${label} · ${questionIndex + 1}번부터`;
    } else if (hasSaved) {
      dom.resumeSubtitle.textContent = `${prefix} · ${label}`;
    } else {
      dom.resumeSubtitle.textContent = `${prefix} · ${label}부터 시작`;
    }
  }

  function resolveResumeTarget() {
    const saved = getLastSession();
    if (saved && saved.bundleId) {
      const found = state.bundles.find((b) => b.id === saved.bundleId);
      if (found) {
        const idx = Number(saved.questionIndex);
        const safeIdx =
          Number.isInteger(idx) && idx >= 0 && idx < found.questions.length
            ? idx
            : 0;
        return { bundle: found, questionIndex: safeIdx, hasSaved: true };
      }
    }

    return {
      bundle: state.bundles[0],
      questionIndex: 0,
      hasSaved: false
    };
  }

  function handleResumeClick() {
    if (state.bundles.length === 0) return;
    const { bundle, questionIndex } = resolveResumeTarget();
    startBundle(bundle, questionIndex);
  }

  function startBundle(bundle, startIndex) {
    state.currentBundle = bundle;
    state.questionIndex = startIndex;
    state.bundleFinalized = false;

    saveLastSession(bundle.id, startIndex);
    updateResumeButton();
    showView("quiz");
    renderCurrentQuestion();
  }

  function getTagPrefix(bundle) {
    if (bundle.subject === "math") {
      return `중${bundle.grade}`;
    }
    return "영어";
  }

  function getQuizUnitTag(bundle) {
    if (bundle.subject === "math") {
      return `중${bundle.grade} · ${bundle.unitName}`;
    }
    if (bundle.unitName) {
      return `영어 · ${bundle.unitName}`;
    }
    return "영어 · 왕초보";
  }

  function renderCurrentQuestion() {
    const bundle = state.currentBundle;
    if (!bundle) return;

    const total = bundle.questions.length;
    const question = bundle.questions[state.questionIndex];

    state.isHintOpen = false;
    state.isAnswered = false;
    stopSpeechActivities();

    dom.quizUnitTag.textContent = getQuizUnitTag(bundle);
    dom.quizStepText.textContent = `${state.questionIndex + 1} / ${total}`;
    renderStepDots(total, state.questionIndex);

    dom.quizQuestion.textContent = question.question;

    if (
      isEnglishSubject(question.subject) &&
      typeof question.pronunciation === "string" &&
      question.pronunciation.trim() !== ""
    ) {
      const cleanPron = question.pronunciation.trim().replace(/^\((.+)\)$/, "$1");
      dom.quizPronunciation.textContent = `(${cleanPron})`;
      dom.quizPronunciation.classList.remove("is-hidden");
    } else {
      dom.quizPronunciation.textContent = "";
      dom.quizPronunciation.classList.add("is-hidden");
    }

    setupEnglishVoiceArea(question);

    dom.hintText.textContent = question.hint || "";
    dom.hintBox.classList.add("is-hidden");
    dom.hintToggleBtn.setAttribute("aria-expanded", "false");
    dom.hintToggleLabel.textContent = "힌트 먼저 보기";

    dom.feedbackBox.classList.add("is-hidden");
    dom.feedbackExplain.textContent = "";
    resetGeminiStatus();

    renderChoices(question);
    window.scrollTo({ top: 0, behavior: "auto" });
  }

  function renderStepDots(total, currentIndex, targetEl) {
    const container = targetEl || dom.quizStepDots;
    container.textContent = "";
    for (let i = 0; i < total; i += 1) {
      const dot = document.createElement("span");
      dot.className = "step-dot";
      if (i < currentIndex) {
        dot.classList.add("is-done");
      } else if (i === currentIndex) {
        dot.classList.add("is-current");
      }
      container.appendChild(dot);
    }
  }

  function renderChoices(question) {
    dom.choicesList.textContent = "";
    const choices = Array.isArray(question.choices) ? question.choices : [];

    choices.forEach((choiceText, index) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "choice-btn";
      btn.dataset.index = String(index);

      const label = document.createElement("span");
      label.className = "choice-label";
      label.textContent = choiceText;

      const badge = document.createElement("span");
      badge.className = "choice-badge";
      badge.setAttribute("aria-hidden", "true");

      btn.appendChild(label);
      btn.appendChild(badge);
      btn.addEventListener("click", () => handleChoiceSelect(index));

      dom.choicesList.appendChild(btn);
    });
  }

  function toggleHint() {
    state.isHintOpen = !state.isHintOpen;
    dom.hintBox.classList.toggle("is-hidden", !state.isHintOpen);
    dom.hintToggleBtn.setAttribute("aria-expanded", String(state.isHintOpen));
    dom.hintToggleLabel.textContent = state.isHintOpen
      ? "힌트 접기"
      : "힌트 먼저 보기";
  }

  /* 영어 전용 음성 보조 (TTS / 선택형 STT) */
  function isTtsSupported() {
    return (
      typeof window !== "undefined" &&
      "speechSynthesis" in window &&
      typeof window.SpeechSynthesisUtterance !== "undefined"
    );
  }

  function getSpeechRecognitionApi() {
    if (typeof window === "undefined") return null;
    return window.SpeechRecognition || window.webkitSpeechRecognition || null;
  }

  function extractEnglishSpeechText(question) {
    if (!question || !isEnglishSubject(question.subject)) return "";
    if (
      typeof question.speechText === "string" &&
      question.speechText.trim() !== ""
    ) {
      return question.speechText.trim();
    }

    const raw = typeof question.question === "string" ? question.question : "";
    const quotePatterns = [/"([^"]+)"/g, /“([^”]+)”/g, /‘([^’]+)’/g, /'([^']+)'/g];
    for (let i = 0; i < quotePatterns.length; i += 1) {
      const regex = quotePatterns[i];
      let match = regex.exec(raw);
      while (match) {
        const candidate = match[1].trim();
        if (/[A-Za-z]/.test(candidate)) {
          return candidate;
        }
        match = regex.exec(raw);
      }
    }

    const fallbackMatch = raw.match(/[A-Za-z][A-Za-z0-9\s'.,!?-]*/);
    return fallbackMatch ? fallbackMatch[0].trim() : "";
  }

  function setupEnglishVoiceArea(question) {
    hideVoiceStatus();
    resetSttButton();
    dom.ttsBtn.classList.remove("is-speaking");

    if (!question || !isEnglishSubject(question.subject)) {
      state.currentSpeechText = "";
      dom.voiceArea.classList.add("is-hidden");
      dom.ttsBtn.classList.add("is-hidden");
      return;
    }

    const speechText = extractEnglishSpeechText(question);
    state.currentSpeechText = speechText;
    dom.voiceArea.classList.remove("is-hidden");

    const showTts = isTtsSupported() && speechText !== "";
    dom.ttsBtn.classList.toggle("is-hidden", !showTts);
  }

  function speakEnglishText(text, btnEl) {
    if (!isTtsSupported() || !text) return;

    if (state.cancelCurrentRecognition) {
      state.cancelCurrentRecognition();
      hideVoiceStatus();
    }

    try {
      window.speechSynthesis.cancel();
      const utterance = new window.SpeechSynthesisUtterance(text);
      utterance.lang = "en-US";
      utterance.rate = 0.85;

      utterance.onstart = () => {
        if (btnEl) btnEl.classList.add("is-speaking");
      };
      utterance.onend = () => {
        if (btnEl) btnEl.classList.remove("is-speaking");
      };
      utterance.onerror = () => {
        if (btnEl) btnEl.classList.remove("is-speaking");
      };

      window.speechSynthesis.speak(utterance);
    } catch (_) {
      if (btnEl) btnEl.classList.remove("is-speaking");
    }
  }

  function handleTtsClick() {
    speakEnglishText(state.currentSpeechText, dom.ttsBtn);
  }

  function handleReviewTtsClick() {
    speakEnglishText(state.reviewSpeechText, dom.reviewTtsBtn);
  }

  function handleSttClick() {
    if (state.cancelCurrentRecognition) {
      state.cancelCurrentRecognition();
      hideVoiceStatus();
      return;
    }

    const SpeechRecognitionApi = getSpeechRecognitionApi();
    if (!SpeechRecognitionApi) {
      showVoiceStatus("버튼으로만 풀어도 괜찮아요", "");
      return;
    }

    if (isTtsSupported()) {
      try {
        window.speechSynthesis.cancel();
      } catch (_) {
        // 음성 정지 예외는 무시합니다.
      }
      dom.ttsBtn.classList.remove("is-speaking");
    }

    try {
      const recognition = new SpeechRecognitionApi();
      recognition.lang = "en-US";
      recognition.interimResults = false;
      recognition.maxAlternatives = 1;
      recognition.continuous = false;

      let receivedResult = false;
      let handledError = false;
      let cancelledByApp = false;

      state.activeRecognition = recognition;
      state.cancelCurrentRecognition = () => {
        cancelledByApp = true;
        state.activeRecognition = null;
        state.cancelCurrentRecognition = null;
        resetSttButton();
        try {
          recognition.abort();
        } catch (_) {
          // 중단 예외는 조용히 넘깁니다.
        }
      };

      dom.sttBtn.classList.add("is-listening");
      dom.sttBtnLabel.textContent = "듣고 있어요...";
      showVoiceStatus("영어로 천천히 말해 보세요", "");

      recognition.onresult = (event) => {
        if (cancelledByApp || state.activeRecognition !== recognition) return;

        const firstResult = event && event.results && event.results[0];
        const firstAlternative = firstResult && firstResult[0];
        const transcript =
          firstAlternative && typeof firstAlternative.transcript === "string"
            ? firstAlternative.transcript.trim()
            : "";

        if (transcript) {
          receivedResult = true;
          showVoiceStatus("잘 시도해 봤어요", `들린 말: ${transcript}`);
        }
      };

      recognition.onnomatch = () => {
        if (
          cancelledByApp ||
          state.activeRecognition !== recognition ||
          receivedResult
        ) {
          return;
        }
        handledError = true;
        showVoiceStatus("버튼으로만 풀어도 괜찮아요", "");
      };

      recognition.onerror = () => {
        if (cancelledByApp || state.activeRecognition !== recognition) return;
        handledError = true;
        state.activeRecognition = null;
        state.cancelCurrentRecognition = null;
        resetSttButton();
        showVoiceStatus("버튼으로만 풀어도 괜찮아요", "");
      };

      recognition.onend = () => {
        if (state.activeRecognition === recognition) {
          state.activeRecognition = null;
          state.cancelCurrentRecognition = null;
          resetSttButton();
        }
        if (!cancelledByApp && !receivedResult && !handledError) {
          showVoiceStatus("버튼으로만 풀어도 괜찮아요", "");
        }
      };

      recognition.start();
    } catch (_) {
      state.activeRecognition = null;
      state.cancelCurrentRecognition = null;
      resetSttButton();
      showVoiceStatus("버튼으로만 풀어도 괜찮아요", "");
    }
  }

  function showVoiceStatus(mainText, subText) {
    dom.voiceStatusMain.textContent = mainText;
    if (subText) {
      dom.voiceStatusSub.textContent = subText;
      dom.voiceStatusSub.classList.remove("is-hidden");
    } else {
      dom.voiceStatusSub.textContent = "";
      dom.voiceStatusSub.classList.add("is-hidden");
    }
    dom.voiceStatus.classList.remove("is-hidden");
  }

  function hideVoiceStatus() {
    dom.voiceStatusMain.textContent = "";
    dom.voiceStatusSub.textContent = "";
    dom.voiceStatusSub.classList.add("is-hidden");
    dom.voiceStatus.classList.add("is-hidden");
  }

  function resetSttButton() {
    dom.sttBtn.classList.remove("is-listening");
    dom.sttBtnLabel.textContent = "따라 말해 보기 (선택)";
  }

  function stopSpeechActivities() {
    if (state.cancelCurrentRecognition) {
      state.cancelCurrentRecognition();
    }
    if (isTtsSupported()) {
      try {
        window.speechSynthesis.cancel();
      } catch (_) {
        // 음성 정지 예외는 무시합니다.
      }
    }
    dom.ttsBtn.classList.remove("is-speaking");
    if (dom.reviewTtsBtn) {
      dom.reviewTtsBtn.classList.remove("is-speaking");
    }
    resetSttButton();
  }

  function handleChoiceSelect(selectedIndex) {
    if (state.isAnswered || !state.currentBundle) return;
    state.isAnswered = true;

    const question = state.currentBundle.questions[state.questionIndex];
    const answerIdx = getAnswerIndex(question);
    const buttons = dom.choicesList.querySelectorAll(".choice-btn");

    buttons.forEach((btn, idx) => {
      btn.disabled = true;
      const badge = btn.querySelector(".choice-badge");

      if (idx === answerIdx) {
        btn.classList.add("is-key-choice");
        if (badge) {
          badge.appendChild(createSoftCheckSvg());
        }
      } else if (idx === selectedIndex) {
        btn.classList.add("is-tapped-other");
      }
    });

    dom.feedbackExplain.textContent = getQuestionExplanation(question);
    const isLast =
      state.questionIndex >= state.currentBundle.questions.length - 1;
    dom.nextQuestionBtn.textContent = isLast ? "다 확인했어요" : "다음 한 문제";
    updateReviewToggleButton(question.id);
    dom.feedbackBox.classList.remove("is-hidden");
    resetGeminiStatus();

    dom.feedbackBox.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  /* 직접 체크하는 '다시 보기' 기능 (localStorage 전용, GAS 전송 없음) */
  function getValidReviewQuestions() {
    const savedIds = getReviewIds();
    if (savedIds.length === 0 || state.questions.length === 0) return [];
    const byId = new Map();
    state.questions.forEach((q) => {
      if (q && q.id) {
        byId.set(String(q.id), q);
      }
    });
    const list = [];
    savedIds.forEach((id) => {
      const found = byId.get(id);
      if (found) {
        list.push(found);
      }
    });
    return list;
  }

  function renderReviewHomeCard() {
    if (!dom.reviewHomeSection || !dom.reviewHomeTitle) return;
    const items = getValidReviewQuestions();
    if (items.length === 0) {
      dom.reviewHomeSection.classList.add("is-hidden");
      return;
    }
    dom.reviewHomeTitle.textContent = `다시 보기 (${items.length}개)`;
    dom.reviewHomeSection.classList.remove("is-hidden");
  }

  function updateReviewToggleButton(questionId) {
    if (!dom.reviewToggleBtn) return;
    const isSaved = Boolean(questionId) && getReviewIds().includes(String(questionId));
    dom.reviewToggleBtn.classList.toggle("is-saved", isSaved);
    dom.reviewToggleBtn.setAttribute("aria-pressed", String(isSaved));
  }

  function handleReviewToggleClick() {
    if (!state.currentBundle) return;
    const question = state.currentBundle.questions[state.questionIndex];
    if (!question || !question.id) return;

    const qId = String(question.id);
    const ids = getReviewIds();
    const existingIdx = ids.indexOf(qId);
    if (existingIdx >= 0) {
      ids.splice(existingIdx, 1);
    } else {
      ids.push(qId);
    }
    saveReviewIds(ids);
    updateReviewToggleButton(qId);
    renderReviewHomeCard();
  }

  function startReviewMode() {
    state.reviewItems = getValidReviewQuestions();
    state.reviewIndex = 0;
    stopSpeechActivities();
    showView("review");
    renderCurrentReviewQuestion();
  }

  function renderCurrentReviewQuestion() {
    stopSpeechActivities();
    const total = state.reviewItems.length;

    if (total === 0) {
      dom.reviewUnitTag.textContent = "다시 보기";
      dom.reviewStepText.textContent = "완료";
      dom.reviewStepDots.textContent = "";
      dom.reviewCard.classList.add("is-hidden");
      dom.reviewEmptyCard.classList.remove("is-hidden");
      window.scrollTo({ top: 0, behavior: "auto" });
      return;
    }

    if (state.reviewIndex >= total || state.reviewIndex < 0) {
      state.reviewIndex = 0;
    }

    dom.reviewEmptyCard.classList.add("is-hidden");
    dom.reviewCard.classList.remove("is-hidden");

    const q = state.reviewItems[state.reviewIndex];
    dom.reviewUnitTag.textContent = getQuizUnitTag({
      subject: q.subject,
      grade: q.grade,
      unitName: q.unitName
    });
    dom.reviewStepText.textContent = `${state.reviewIndex + 1} / ${total}`;
    renderStepDots(total, state.reviewIndex, dom.reviewStepDots);

    dom.reviewQuestion.textContent = q.question || "";

    if (
      isEnglishSubject(q.subject) &&
      typeof q.pronunciation === "string" &&
      q.pronunciation.trim() !== ""
    ) {
      const cleanPron = q.pronunciation.trim().replace(/^\((.+)\)$/, "$1");
      dom.reviewPronunciation.textContent = `(${cleanPron})`;
      dom.reviewPronunciation.classList.remove("is-hidden");
    } else {
      dom.reviewPronunciation.textContent = "";
      dom.reviewPronunciation.classList.add("is-hidden");
    }

    const speechText = extractEnglishSpeechText(q);
    state.reviewSpeechText = speechText;
    const showTts =
      isEnglishSubject(q.subject) && isTtsSupported() && speechText !== "";
    dom.reviewTtsWrap.classList.toggle("is-hidden", !showTts);

    renderReviewChoices(q);
    dom.reviewExplain.textContent = getQuestionExplanation(q);
    dom.reviewNextBtn.classList.toggle("is-hidden", total <= 1);
    window.scrollTo({ top: 0, behavior: "auto" });
  }

  function renderReviewChoices(question) {
    dom.reviewChoicesList.textContent = "";
    const choices = Array.isArray(question.choices) ? question.choices : [];
    const answerIdx = getAnswerIndex(question);

    choices.forEach((choiceText, idx) => {
      const item = document.createElement("div");
      item.className = "choice-btn is-static";
      if (idx === answerIdx) {
        item.classList.add("is-key-choice");
      }

      const label = document.createElement("span");
      label.className = "choice-label";
      label.textContent = choiceText;

      const badge = document.createElement("span");
      badge.className = "choice-badge";
      badge.setAttribute("aria-hidden", "true");
      if (idx === answerIdx) {
        badge.appendChild(createSoftCheckSvg());
      }

      item.appendChild(label);
      item.appendChild(badge);
      dom.reviewChoicesList.appendChild(item);
    });
  }

  function handleReviewUnderstood() {
    if (state.reviewItems.length === 0) return;
    const current = state.reviewItems[state.reviewIndex];
    if (current && current.id) {
      const targetId = String(current.id);
      const updatedIds = getReviewIds().filter((id) => id !== targetId);
      saveReviewIds(updatedIds);
    }

    state.reviewItems.splice(state.reviewIndex, 1);
    if (state.reviewIndex >= state.reviewItems.length) {
      state.reviewIndex = 0;
    }

    renderReviewHomeCard();
    renderCurrentReviewQuestion();
  }

  function handleReviewNext() {
    if (state.reviewItems.length <= 1) return;
    state.reviewIndex = (state.reviewIndex + 1) % state.reviewItems.length;
    renderCurrentReviewQuestion();
  }

  /* Gemini 추가 설명 도우미 */
  function buildGeminiPrompt(question) {
    const qText =
      question && typeof question.question === "string"
        ? question.question.trim()
        : "";
    if (question && isEnglishSubject(question.subject)) {
      return `이 영어 단어(또는 숙어)의 뜻과 아주 쉬운 짧은 예문 1개만 알려 줘: ${qText}`;
    }
    return `중학교 기초 눈높이로 이 문제를 아주 쉽게 2~3줄로만 풀어 줘: ${qText}`;
  }

  async function copyTextSafely(text) {
    if (
      typeof navigator !== "undefined" &&
      navigator.clipboard &&
      typeof navigator.clipboard.writeText === "function"
    ) {
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch (_) {
        // 클립보드 API가 제한된 경우 대체 복사를 시도합니다.
      }
    }

    try {
      const textarea = document.createElement("textarea");
      textarea.value = text;
      textarea.setAttribute("readonly", "");
      textarea.style.position = "fixed";
      textarea.style.top = "-9999px";
      textarea.style.left = "-9999px";
      textarea.style.opacity = "0";
      document.body.appendChild(textarea);
      textarea.focus();
      textarea.select();
      textarea.setSelectionRange(0, textarea.value.length);
      const ok = document.execCommand("copy");
      document.body.removeChild(textarea);
      return Boolean(ok);
    } catch (_) {
      return false;
    }
  }

  async function handleGeminiClick() {
    if (!state.currentBundle) return;
    const question = state.currentBundle.questions[state.questionIndex];
    if (!question) return;

    const promptText = buildGeminiPrompt(question);
    clearGeminiPreviewTimer();

    const copied = await copyTextSafely(promptText);

    let openThrew = false;
    try {
      window.open(GEMINI_APP_URL, "_blank", "noopener,noreferrer");
    } catch (_) {
      openThrew = true;
    }

    dom.geminiStatus.classList.remove("is-hidden");
    dom.geminiFallbackLink.classList.toggle("is-hidden", !openThrew);

    if (copied) {
      dom.geminiStatusText.textContent =
        "질문이 복사됐어요. 열린 창에 붙여 넣어 보세요!";
      dom.geminiPromptPreview.textContent = "";
      dom.geminiPromptPreview.classList.add("is-hidden");
    } else {
      dom.geminiStatusText.textContent =
        "열린 창에 아래 질문을 입력하거나 길게 눌러 복사해 보세요.";
      dom.geminiPromptPreview.textContent = promptText;
      dom.geminiPromptPreview.classList.remove("is-hidden");

      state.geminiPreviewTimer = window.setTimeout(() => {
        dom.geminiPromptPreview.textContent = "";
        dom.geminiPromptPreview.classList.add("is-hidden");
      }, 15000);
    }

    dom.geminiStatus.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  function clearGeminiPreviewTimer() {
    if (state.geminiPreviewTimer !== null) {
      window.clearTimeout(state.geminiPreviewTimer);
      state.geminiPreviewTimer = null;
    }
  }

  function resetGeminiStatus() {
    clearGeminiPreviewTimer();
    dom.geminiStatusText.textContent = "";
    dom.geminiPromptPreview.textContent = "";
    dom.geminiPromptPreview.classList.add("is-hidden");
    dom.geminiFallbackLink.classList.add("is-hidden");
    dom.geminiStatus.classList.add("is-hidden");
  }

  function handleNextQuestion() {
    if (!state.currentBundle || !state.isAnswered) return;

    const nextIndex = state.questionIndex + 1;
    if (nextIndex < state.currentBundle.questions.length) {
      state.questionIndex = nextIndex;
      saveLastSession(state.currentBundle.id, nextIndex);
      updateResumeButton();
      renderCurrentQuestion();
      return;
    }

    finalizeBundle();
  }

  function finalizeBundle() {
    if (!state.currentBundle || state.bundleFinalized) return;
    state.bundleFinalized = true;
    stopSpeechActivities();
    resetGeminiStatus();

    const bundle = state.currentBundle;
    const updatedStamps = incrementLeafStamps();
    markBundleCompleted(bundle.id);
    saveLastSession(bundle.id, 0);

    renderStampCount();
    renderHomeLists();
    renderReviewHomeCard();
    updateResumeButton();

    dom.completeUnitLabel.textContent =
      bundle.bundleLabel ||
      `${bundle.unitName} (${bundle.startNum}~${bundle.endNum}번)`;
    dom.completeTotalStamps.textContent = `지금까지 모은 잎사귀 ${updatedStamps}개`;
    showView("complete");
    window.scrollTo({ top: 0, behavior: "auto" });

    const logEntry = createCompletionLog(bundle);
    enqueueAndSendLog(logEntry);
  }

  function returnToHome() {
    stopSpeechActivities();
    resetGeminiStatus();
    renderReviewHomeCard();
    updateResumeButton();
    renderStampCount();
    showView("home");
    window.scrollTo({ top: 0, behavior: "auto" });
  }

  function showView(viewName) {
    const map = {
      home: dom.homeView,
      quiz: dom.quizView,
      review: dom.reviewView,
      complete: dom.completeView
    };

    Object.entries(map).forEach(([key, el]) => {
      const isActive = key === viewName;
      el.hidden = !isActive;
      el.classList.toggle("is-active", isActive);
    });
  }

  function renderStampCount() {
    dom.homeStampCount.textContent = String(getLeafStamps());
  }

  /* 완료 기록 생성 및 전송 / 오프라인 재전송 */
  function createCompletionLog(bundle) {
    return {
      date: getLocalDateString(),
      subject: isEnglishSubject(bundle.subject) ? "영어" : "수학",
      unit:
        bundle.bundleLabel ||
        `${bundle.unitName} (${bundle.startNum}~${bundle.endNum}번)`,
      status: "완료"
    };
  }

  function getLocalDateString() {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, "0");
    const day = String(now.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  }

  function sanitizeLogPayload(entry) {
    return {
      date: String(entry.date || getLocalDateString()),
      subject: entry.subject === "영어" ? "영어" : "수학",
      unit: String(entry.unit || ""),
      status: "완료"
    };
  }

  async function postLogToAppsScript(entry) {
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      throw new Error("offline");
    }

    const payload = sanitizeLogPayload(entry);
    await fetch(GAS_EXEC_URL, {
      method: "POST",
      mode: "no-cors",
      headers: {
        "Content-Type": "text/plain;charset=utf-8"
      },
      body: JSON.stringify(payload)
    });
  }

  async function enqueueAndSendLog(entry) {
    const payload = sanitizeLogPayload(entry);
    enqueuePendingLog(payload);
    await flushPendingLogs();
  }

  async function flushPendingLogs() {
    if (state.isFlushingLogs) {
      state.pendingFlushRequested = true;
      return;
    }

    state.isFlushingLogs = true;

    try {
      do {
        state.pendingFlushRequested = false;

        if (typeof navigator !== "undefined" && navigator.onLine === false) {
          break;
        }

        while (true) {
          const queue = getPendingLogs();
          if (queue.length === 0) {
            break;
          }

          const head = sanitizeLogPayload(queue[0]);
          try {
            await postLogToAppsScript(head);
            const latestQueue = getPendingLogs();
            latestQueue.shift();
            savePendingLogs(latestQueue);
          } catch (_) {
            return;
          }
        }
      } while (state.pendingFlushRequested);
    } finally {
      state.isFlushingLogs = false;
    }
  }

  /* localStorage 유틸리티 */
  function readStorageJson(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return fallback;
      return JSON.parse(raw);
    } catch (_) {
      return fallback;
    }
  }

  function writeStorageJson(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (_) {
      // 저장 공간 제한 시에도 화면 흐름은 멈추지 않습니다.
    }
  }

  function getLeafStamps() {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.stamps);
      const count = Number.parseInt(raw || "0", 10);
      return Number.isFinite(count) && count >= 0 ? count : 0;
    } catch (_) {
      return 0;
    }
  }

  function incrementLeafStamps() {
    const next = getLeafStamps() + 1;
    try {
      localStorage.setItem(STORAGE_KEYS.stamps, String(next));
    } catch (_) {
      // 저장 공간 제한 시에도 화면에는 안전하게 반영합니다.
    }
    return next;
  }

  function getLastSession() {
    return readStorageJson(STORAGE_KEYS.lastSession, null);
  }

  function saveLastSession(bundleId, questionIndex) {
    writeStorageJson(STORAGE_KEYS.lastSession, { bundleId, questionIndex });
  }

  function getCompletedBundles() {
    const list = readStorageJson(STORAGE_KEYS.completedBundles, []);
    return Array.isArray(list) ? list : [];
  }

  function markBundleCompleted(bundleId) {
    const list = getCompletedBundles();
    if (!list.includes(bundleId)) {
      list.push(bundleId);
      writeStorageJson(STORAGE_KEYS.completedBundles, list);
    }
  }

  function getPendingLogs() {
    const list = readStorageJson(STORAGE_KEYS.pendingLogs, []);
    return Array.isArray(list) ? list : [];
  }

  function savePendingLogs(list) {
    writeStorageJson(STORAGE_KEYS.pendingLogs, list);
  }

  function enqueuePendingLog(entry) {
    const list = getPendingLogs();
    list.push(entry);
    savePendingLogs(list);
  }

  function getReviewIds() {
    const list = readStorageJson(STORAGE_KEYS.reviewIds, []);
    if (!Array.isArray(list)) return [];
    const seen = new Set();
    const clean = [];
    list.forEach((item) => {
      if (typeof item === "string" || typeof item === "number") {
        const val = String(item).trim();
        if (val && !seen.has(val)) {
          seen.add(val);
          clean.push(val);
        }
      }
    });
    return clean;
  }

  function saveReviewIds(list) {
    const seen = new Set();
    const clean = [];
    (Array.isArray(list) ? list : []).forEach((item) => {
      const val = String(item).trim();
      if (val && !seen.has(val)) {
        seen.add(val);
        clean.push(val);
      }
    });
    writeStorageJson(STORAGE_KEYS.reviewIds, clean);
  }

  /* 인라인 SVG 생성 */
  function createArrowSvg() {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("width", "20");
    svg.setAttribute("height", "20");
    svg.setAttribute("fill", "none");
    svg.setAttribute("stroke", "currentColor");
    svg.setAttribute("stroke-width", "2");
    svg.setAttribute("stroke-linecap", "round");
    svg.setAttribute("stroke-linejoin", "round");

    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", "M9 6l6 6-6 6");
    svg.appendChild(path);
    return svg;
  }

  function createSoftCheckSvg() {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("width", "22");
    svg.setAttribute("height", "22");
    svg.setAttribute("fill", "none");
    svg.setAttribute("stroke", "#5C4B43");
    svg.setAttribute("stroke-width", "2.4");
    svg.setAttribute("stroke-linecap", "round");
    svg.setAttribute("stroke-linejoin", "round");

    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", "M20 6L9 17l-5-5");
    svg.appendChild(path);
    return svg;
  }
})();
