(() => {
  "use strict";

  const QUESTIONS_URL = "./questions.json";
  const GAS_EXEC_URL =
    "https://script.google.com/macros/s/AKfycbxR-o3cEY7nRCgX29_fG07tUBUKG37jkvk_oq0VQBe3JO-veO5kaTW-Gz40XBwdQUwp/exec";
  const BUNDLE_SIZE = 5;
  const MATH_GRADES = ["1-1", "1-2", "2-1", "2-2"];

  const STORAGE_KEYS = {
    stamps: "stepQuizLeafStamps",
    lastSession: "stepQuizLastSession",
    completedBundles: "stepQuizCompletedBundles",
    pendingLogs: "pendingLogs"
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
    pendingFlushRequested: false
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
    dom.completeView = document.getElementById("complete-view");

    dom.homeStampCount = document.getElementById("home-stamp-count");
    dom.loadNotice = document.getElementById("load-notice");
    dom.loadNoticeText = document.getElementById("load-notice-text");
    dom.retryLoadBtn = document.getElementById("retry-load-btn");

    dom.resumeBtn = document.getElementById("resume-btn");
    dom.resumeSubtitle = document.getElementById("resume-subtitle");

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
    dom.hintToggleBtn = document.getElementById("hint-toggle-btn");
    dom.hintToggleLabel = document.getElementById("hint-toggle-label");
    dom.hintBox = document.getElementById("hint-box");
    dom.hintText = document.getElementById("hint-text");
    dom.choicesList = document.getElementById("choices-list");
    dom.feedbackBox = document.getElementById("feedback-box");
    dom.feedbackExplain = document.getElementById("feedback-explain");
    dom.nextQuestionBtn = document.getElementById("next-question-btn");
    dom.restBtn = document.getElementById("rest-btn");

    dom.completeUnitLabel = document.getElementById("complete-unit-label");
    dom.completeTotalStamps = document.getElementById("complete-total-stamps");
    dom.completeHomeBtn = document.getElementById("complete-home-btn");
  }

  function bindEvents() {
    dom.retryLoadBtn.addEventListener("click", loadQuestions);
    dom.resumeBtn.addEventListener("click", handleResumeClick);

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
    dom.nextQuestionBtn.addEventListener("click", handleNextQuestion);
    dom.restBtn.addEventListener("click", returnToHome);
    dom.completeHomeBtn.addEventListener("click", returnToHome);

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
      if (a.subject !== b.subject) {
        return a.subject === "math" ? -1 : 1;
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

        bundles.push({
          id,
          subject: unit.subject,
          grade: unit.grade,
          unitOrder: unit.unitOrder,
          unitName: unit.unitName,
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
    const bundles = state.bundles.filter((b) => b.subject === "en");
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
    title.textContent = showOrder
      ? `${bundle.unitOrder}. ${bundle.unitName} (${bundle.startNum}~${bundle.endNum}번)`
      : `${bundle.unitName} (${bundle.startNum}~${bundle.endNum}번)`;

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

    if (hasSaved && questionIndex > 0) {
      dom.resumeSubtitle.textContent = `${prefix} · ${bundle.unitName} (${bundle.startNum}~${bundle.endNum}번) · ${questionIndex + 1}번부터`;
    } else if (hasSaved) {
      dom.resumeSubtitle.textContent = `${prefix} · ${bundle.unitName} (${bundle.startNum}~${bundle.endNum}번)`;
    } else {
      dom.resumeSubtitle.textContent = `${prefix} · ${bundle.unitName} (${bundle.startNum}~${bundle.endNum}번)부터 시작`;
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
    if (bundle.grade === "en-basic") {
      return "영어 · 왕초보";
    }
    return `영어 · ${bundle.unitName}`;
  }

  function renderCurrentQuestion() {
    const bundle = state.currentBundle;
    if (!bundle) return;

    const total = bundle.questions.length;
    const question = bundle.questions[state.questionIndex];

    state.isHintOpen = false;
    state.isAnswered = false;

    dom.quizUnitTag.textContent = getQuizUnitTag(bundle);
    dom.quizStepText.textContent = `${state.questionIndex + 1} / ${total}`;
    renderStepDots(total, state.questionIndex);

    dom.quizQuestion.textContent = question.question;

    if (
      question.subject === "en" &&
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

    dom.hintText.textContent = question.hint || "";
    dom.hintBox.classList.add("is-hidden");
    dom.hintToggleBtn.setAttribute("aria-expanded", "false");
    dom.hintToggleLabel.textContent = "힌트 먼저 보기";

    dom.feedbackBox.classList.add("is-hidden");
    dom.feedbackExplain.textContent = "";

    renderChoices(question);
    window.scrollTo({ top: 0, behavior: "auto" });
  }

  function renderStepDots(total, currentIndex) {
    dom.quizStepDots.textContent = "";
    for (let i = 0; i < total; i += 1) {
      const dot = document.createElement("span");
      dot.className = "step-dot";
      if (i < currentIndex) {
        dot.classList.add("is-done");
      } else if (i === currentIndex) {
        dot.classList.add("is-current");
      }
      dom.quizStepDots.appendChild(dot);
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

  function handleChoiceSelect(selectedIndex) {
    if (state.isAnswered || !state.currentBundle) return;
    state.isAnswered = true;

    const question = state.currentBundle.questions[state.questionIndex];
    const answerIdx = Number(question.answerIndex);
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

    dom.feedbackExplain.textContent = question.explain || "";
    const isLast =
      state.questionIndex >= state.currentBundle.questions.length - 1;
    dom.nextQuestionBtn.textContent = isLast ? "다 확인했어요" : "다음 한 문제";
    dom.feedbackBox.classList.remove("is-hidden");

    dom.feedbackBox.scrollIntoView({ behavior: "smooth", block: "nearest" });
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

    const bundle = state.currentBundle;
    const updatedStamps = incrementLeafStamps();
    markBundleCompleted(bundle.id);
    saveLastSession(bundle.id, 0);

    renderStampCount();
    renderHomeLists();
    updateResumeButton();

    dom.completeUnitLabel.textContent = `${bundle.unitName} (${bundle.startNum}~${bundle.endNum}번)`;
    dom.completeTotalStamps.textContent = `지금까지 모은 잎사귀 ${updatedStamps}개`;
    showView("complete");
    window.scrollTo({ top: 0, behavior: "auto" });

    const logEntry = createCompletionLog(bundle);
    enqueueAndSendLog(logEntry);
  }

  function returnToHome() {
    updateResumeButton();
    renderStampCount();
    showView("home");
    window.scrollTo({ top: 0, behavior: "auto" });
  }

  function showView(viewName) {
    const map = {
      home: dom.homeView,
      quiz: dom.quizView,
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
      subject: bundle.subject === "en" ? "영어" : "수학",
      unit: `${bundle.unitName} (${bundle.startNum}~${bundle.endNum}번)`,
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
    svg.setAttribute("stroke", "#5F7D6E");
    svg.setAttribute("stroke-width", "2.4");
    svg.setAttribute("stroke-linecap", "round");
    svg.setAttribute("stroke-linejoin", "round");

    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", "M20 6L9 17l-5-5");
    svg.appendChild(path);
    return svg;
  }
})();
