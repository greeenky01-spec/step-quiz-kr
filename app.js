(() => {
  "use strict";

  const QUESTIONS_URL = "./questions.json";
  const GAS_EXEC_URL =
    "https://script.google.com/macros/s/AKfycbxR-o3cEY7nRCgX29_fG07tUBUKG37jkvk_oq0VQBe3JO-veO5kaTW-Gz40XBwdQUwp/exec";
  const GEMINI_APP_URL = "https://gemini.google.com/app";
  const BUNDLE_SIZE = 5;
  const COOLDOWN_SECONDS = 3;
  const DEFAULT_MATH_GRADES = ["1-1", "1-2", "2-1", "2-2"];
  const DEFAULT_REWARD_CONFIG = {
    rewardRound: 1,
    dailyCap: 2,
    shortGoal: 20,
    totalGoal1: 50,
    totalGoal2: 100
  };

  const SUBJECT_DISPLAY_MAP = {
    math: "수학",
    수학: "수학",
    en: "영어",
    english: "영어",
    영어: "영어",
    science: "과학",
    과학: "과학",
    korean: "국어",
    국어: "국어",
    social: "사회",
    사회: "사회",
    history: "역사",
    역사: "역사"
  };

  const SW_RELOAD_GUARD_KEY = "stepQuizSwReloadAt";

  const STORAGE_KEYS = {
    stamps: "stepQuizLeafStamps",
    roundLeaves: "stepQuizRoundLeaves",
    rewardRound: "stepQuizRewardRound",
    dailyLeaves: "stepQuizDailyLeaves",
    rewardConfig: "stepQuizRewardConfig",
    rewardRequested: "stepQuizRewardRequested",
    claimedTotalGoals: "stepQuizClaimedTotalGoals",
    resetVersion: "stepQuizResetVersion",
    lastSession: "stepQuizLastSession",
    completedBundles: "stepQuizCompletedBundles",
    pendingLogs: "pendingLogs",
    reviewIds: "stepQuizReviewIds",
    autoReviewQueue: "stepQuizAutoReviewQueue"
  };

  const state = {
    questions: [],
    bundles: [],
    subjectGroups: [],
    expandedSubjects: new Set(),
    selectedGradesBySubject: {},
    currentBundle: null,
    sessionQuestions: [],
    firstTryResults: [],
    questionIndex: 0,
    currentRenderedChoices: [],
    currentAnswerRenderedIdx: -1,
    hasFirstAttempt: false,
    answerConfirmed: false,
    isHintOpen: false,
    isCooldownActive: false,
    cooldownTimerId: null,
    bundleFinalized: false,
    isFlushingLogs: false,
    pendingFlushRequested: false,
    isSyncingServer: false,
    pendingSyncRequested: false,
    swRegistration: null,
    isReloadingForSwUpdate: false,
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
    if (handleResetQueryIfNeeded()) {
      return;
    }
    cacheDom();
    bindEvents();
    renderStampCount();
    registerServiceWorker();
    syncWithServer();
    loadQuestions();
  }

  function cacheDom() {
    dom.homeView = document.getElementById("home-view");
    dom.quizView = document.getElementById("quiz-view");
    dom.reviewView = document.getElementById("review-view");
    dom.completeView = document.getElementById("complete-view");

    dom.homeStampCount = document.getElementById("home-stamp-count");
    dom.shortGoalLabel = document.getElementById("short-goal-label");
    dom.shortProgressText = document.getElementById("short-progress-text");
    dom.shortProgressTrack = document.getElementById("short-progress-track");
    dom.shortProgressFill = document.getElementById("short-progress-fill");
    dom.totalProgressText = document.getElementById("total-progress-text");
    dom.totalProgressTrack = document.getElementById("total-progress-track");
    dom.totalProgressFill = document.getElementById("total-progress-fill");
    dom.dailyCapNote = document.getElementById("daily-cap-note");
    dom.rewardCard = document.getElementById("reward-card");
    dom.rewardCardTitle = document.getElementById("reward-card-title");
    dom.rewardCardDesc = document.getElementById("reward-card-desc");
    dom.rewardClaimBtn = document.getElementById("reward-claim-btn");
    dom.rewardShareNote = document.getElementById("reward-share-note");

    dom.loadNotice = document.getElementById("load-notice");
    dom.loadNoticeText = document.getElementById("load-notice-text");
    dom.retryLoadBtn = document.getElementById("retry-load-btn");

    dom.resumeBtn = document.getElementById("resume-btn");
    dom.resumeSubtitle = document.getElementById("resume-subtitle");

    dom.reviewHomeSection = document.getElementById("review-home-section");
    dom.reviewHomeBtn = document.getElementById("review-home-btn");
    dom.reviewHomeTitle = document.getElementById("review-home-title");

    dom.subjectCardsContainer = document.getElementById(
      "subject-cards-container"
    );

    dom.quizUnitTag = document.getElementById("quiz-unit-tag");
    dom.quizReviewBadge = document.getElementById("quiz-review-badge");
    dom.quizStepDots = document.getElementById("quiz-step-dots");
    dom.quizStepText = document.getElementById("quiz-step-text");
    dom.quizQuestion = document.getElementById("quiz-question");
    dom.questionVisual = document.getElementById("question-visual");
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
    dom.feedbackTitle = document.getElementById("feedback-title");
    dom.feedbackExplain = document.getElementById("feedback-explain");
    dom.confirmGuideText = document.getElementById("confirm-guide-text");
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
    dom.reviewQuestionVisual = document.getElementById("review-question-visual");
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
    dom.completeTitle = document.getElementById("complete-title");
    dom.completeTotalStamps = document.getElementById("complete-total-stamps");
    dom.completeQuietNote = document.getElementById("complete-quiet-note");
    dom.completeHomeBtn = document.getElementById("complete-home-btn");
  }

  function bindEvents() {
    dom.retryLoadBtn.addEventListener("click", loadQuestions);
    dom.resumeBtn.addEventListener("click", handleResumeClick);
    dom.reviewHomeBtn.addEventListener("click", startReviewMode);
    if (dom.rewardClaimBtn) {
      dom.rewardClaimBtn.addEventListener("click", handleRewardClaimClick);
    }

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

    window.addEventListener("pagehide", () => {
      stopSpeechActivities();
      clearNextCooldownTimer();
    });

    window.addEventListener("online", () => {
      syncWithServer();
    });

    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") {
        checkForServiceWorkerUpdate();
        syncWithServer();
      }
    });
  }

  function triggerSwAutoReload() {
    if (typeof window.__stepQuizTriggerSwReload === "function") {
      window.__stepQuizTriggerSwReload();
      return;
    }
    if (state.isReloadingForSwUpdate) {
      return;
    }

    const now = Date.now();
    try {
      const prev = Number.parseInt(
        sessionStorage.getItem(SW_RELOAD_GUARD_KEY) || "0",
        10
      );
      if (Number.isFinite(prev) && now - prev < 15000) {
        return;
      }
      sessionStorage.setItem(SW_RELOAD_GUARD_KEY, String(now));
    } catch (_) {
      // sessionStorage가 제한된 환경에서도 메모리 플래그로 무한 새로고침을 방지합니다.
    }

    state.isReloadingForSwUpdate = true;
    window.location.reload();
  }

  function checkForServiceWorkerUpdate() {
    if (
      state.swRegistration &&
      typeof state.swRegistration.update === "function"
    ) {
      state.swRegistration.update().catch(() => {
        // 오프라인 상태에서도 앱 동작에는 영향을 주지 않습니다.
      });
    }
  }

  function registerServiceWorker() {
    if (!("serviceWorker" in navigator)) return;

    const hadController = Boolean(navigator.serviceWorker.controller);
    if (!window.__stepQuizSwListenerAttached) {
      window.__stepQuizSwListenerAttached = true;
      navigator.serviceWorker.addEventListener("controllerchange", () => {
        if (!hadController) {
          return;
        }
        triggerSwAutoReload();
      });
    }

    window.addEventListener("load", () => {
      navigator.serviceWorker
        .register("./sw.js", { updateViaCache: "none" })
        .then((registration) => {
          state.swRegistration = registration;
          registration.update().catch(() => {
            // 업데이트 확인 중 네트워크 오류가 나도 조용히 넘어갑니다.
          });
        })
        .catch(() => {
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
      hydrateAutoReviewQueueFromQuestions();
      state.bundles = buildBundles(data);
      state.subjectGroups = buildSubjectGroups(state.bundles);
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

  /* 과목명/스키마 자동 호환 유틸리티 */
  function getSubjectDisplayName(subject) {
    const raw = String(subject || "").trim();
    if (!raw) return "기타";
    const lower = raw.toLowerCase();
    if (SUBJECT_DISPLAY_MAP[lower]) {
      return SUBJECT_DISPLAY_MAP[lower];
    }
    return raw;
  }

  function isEnglishSubject(subject) {
    return getSubjectDisplayName(subject) === "영어";
  }

  function isMathSubject(subject) {
    return getSubjectDisplayName(subject) === "수학";
  }

  function formatGradeTag(subjectDisplay, grade) {
    const g = String(grade || "").trim();
    if (!g) return "";
    if (/^\d+-\d+$/.test(g)) {
      return `중${g}`;
    }
    if (g === "basic" || g === "en-basic") {
      return isEnglishSubject(subjectDisplay) ? "왕초보" : "";
    }
    return g;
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

  function getQuestionUnitLabel(question) {
    if (!question) return "";
    if (
      typeof question.bundleLabel === "string" &&
      question.bundleLabel.trim() !== ""
    ) {
      return question.bundleLabel.trim();
    }
    return String(question.unitName || "").trim();
  }

  function makeQuestionSummary(text) {
    const clean = String(text || "")
      .replace(/\s+/g, " ")
      .trim();
    if (clean.length <= 35) return clean;
    return `${clean.slice(0, 34)}…`;
  }

  function buildBundles(questions) {
    const unitMap = new Map();

    questions.forEach((item) => {
      if (!item || !item.subject || !item.unitName) return;
      const subjectDisplay = getSubjectDisplayName(item.subject);
      const grade = item.grade ? String(item.grade) : "공통";
      const unitOrder = Number(item.unitOrder) || 0;
      const unitKey = `${subjectDisplay}::${grade}::${unitOrder}::${item.unitName}`;

      if (!unitMap.has(unitKey)) {
        unitMap.set(unitKey, {
          subject: item.subject,
          subjectDisplay,
          grade,
          unitOrder,
          unitName: String(item.unitName),
          items: []
        });
      }
      unitMap.get(unitKey).items.push(item);
    });

    const subjectOrderHint = ["수학", "영어", "과학", "국어", "사회", "역사"];

    const sortedUnits = Array.from(unitMap.values()).sort((a, b) => {
      if (a.subjectDisplay !== b.subjectDisplay) {
        const idxA = subjectOrderHint.indexOf(a.subjectDisplay);
        const idxB = subjectOrderHint.indexOf(b.subjectDisplay);
        if (idxA !== -1 && idxB !== -1) return idxA - idxB;
        if (idxA !== -1) return -1;
        if (idxB !== -1) return 1;
        return a.subjectDisplay.localeCompare(b.subjectDisplay, "ko");
      }

      const gradeIdxA = DEFAULT_MATH_GRADES.indexOf(a.grade);
      const gradeIdxB = DEFAULT_MATH_GRADES.indexOf(b.grade);
      if (gradeIdxA !== gradeIdxB) {
        if (gradeIdxA !== -1 && gradeIdxB !== -1) return gradeIdxA - gradeIdxB;
        if (gradeIdxA !== -1) return -1;
        if (gradeIdxB !== -1) return 1;
        return a.grade.localeCompare(b.grade, "ko");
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
          subjectDisplay: unit.subjectDisplay,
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

  function buildSubjectGroups(bundles) {
    const map = new Map();

    bundles.forEach((bundle) => {
      const key = bundle.subjectDisplay;
      if (!map.has(key)) {
        map.set(key, {
          subjectDisplay: key,
          gradesSet: new Set(),
          bundles: []
        });
      }
      const group = map.get(key);
      group.gradesSet.add(bundle.grade);
      group.bundles.push(bundle);
    });

    return Array.from(map.values()).map((group) => {
      const foundGrades = Array.from(group.gradesSet);
      let grades = foundGrades;

      if (isMathSubject(group.subjectDisplay)) {
        const combined = [...DEFAULT_MATH_GRADES];
        foundGrades.forEach((g) => {
          if (!combined.includes(g)) combined.push(g);
        });
        grades = combined;
      }

      return {
        subjectDisplay: group.subjectDisplay,
        grades,
        bundles: group.bundles
      };
    });
  }

  function renderHomeLists() {
    renderSubjectCards();
  }

  function getSubjectCardMeta(group, index) {
    const name = group.subjectDisplay;
    if (isMathSubject(name)) {
      return {
        title: "수학 · 1-1 ~ 2-2",
        desc: "눌러서 학년별 단원을 펼쳐 보세요",
        badgeClass: "math-badge",
        iconType: "math",
        showGradeChips: true
      };
    }

    if (isEnglishSubject(name)) {
      const onlyBasic =
        group.grades.length === 1 &&
        (group.grades[0] === "basic" || group.grades[0] === "en-basic");
      return {
        title: onlyBasic
          ? "영어 · 왕초보 (5개씩)"
          : `영어 · ${group.grades[0]} ~ ${group.grades[group.grades.length - 1]}`,
        desc: "쉬운 말과 한글 발음을 함께 봐요",
        badgeClass: "en-badge",
        iconType: "english",
        showGradeChips: group.grades.length > 1
      };
    }

    const badgePool = ["sage-badge", "math-badge", "en-badge"];
    const multiGrades = group.grades.length > 1;
    return {
      title: multiGrades
        ? `${name} · ${group.grades[0]} ~ ${group.grades[group.grades.length - 1]}`
        : `${name} (5개씩)`,
      desc: multiGrades
        ? "눌러서 학년별 단원을 펼쳐 보세요"
        : "한 묶음씩 천천히 확인해요",
      badgeClass: badgePool[index % badgePool.length],
      iconType: "general",
      showGradeChips: multiGrades
    };
  }

  function renderSubjectCards() {
    if (!dom.subjectCardsContainer) return;
    dom.subjectCardsContainer.textContent = "";

    const completedSet = new Set(getCompletedBundles());

    state.subjectGroups.forEach((group, groupIdx) => {
      const meta = getSubjectCardMeta(group, groupIdx);
      const subjectKey = group.subjectDisplay;
      const isExpanded = state.expandedSubjects.has(subjectKey);

      if (
        !state.selectedGradesBySubject[subjectKey] ||
        !group.grades.includes(state.selectedGradesBySubject[subjectKey])
      ) {
        const firstActiveGrade =
          group.bundles[0] && group.bundles[0].grade
            ? group.bundles[0].grade
            : group.grades[0] || "";
        state.selectedGradesBySubject[subjectKey] = firstActiveGrade;
      }

      const section = document.createElement("section");
      section.className = "subject-card";
      section.setAttribute("aria-label", `${subjectKey} 단원 선택`);

      const headerBtn = document.createElement("button");
      headerBtn.type = "button";
      headerBtn.className = "card-header-btn";
      headerBtn.setAttribute("aria-expanded", String(isExpanded));

      const panelId = `subject-panel-${groupIdx}`;
      headerBtn.setAttribute("aria-controls", panelId);

      const headerLeft = document.createElement("span");
      headerLeft.className = "card-header-left";

      const badge = document.createElement("span");
      badge.className = `subject-badge ${meta.badgeClass}`;
      badge.setAttribute("aria-hidden", "true");
      badge.appendChild(createSubjectIconSvg(meta.iconType));

      const titleGroup = document.createElement("span");
      titleGroup.className = "card-title-group";

      const titleSpan = document.createElement("span");
      titleSpan.className = "card-title";
      titleSpan.textContent = meta.title;

      const descSpan = document.createElement("span");
      descSpan.className = "card-desc";
      descSpan.textContent = meta.desc;

      titleGroup.appendChild(titleSpan);
      titleGroup.appendChild(descSpan);
      headerLeft.appendChild(badge);
      headerLeft.appendChild(titleGroup);

      const chevron = document.createElement("span");
      chevron.className = "chevron-icon";
      chevron.setAttribute("aria-hidden", "true");
      chevron.appendChild(createChevronSvg());

      headerBtn.appendChild(headerLeft);
      headerBtn.appendChild(chevron);

      const panel = document.createElement("div");
      panel.id = panelId;
      panel.className = isExpanded ? "card-panel" : "card-panel is-hidden";

      headerBtn.addEventListener("click", () => {
        if (state.expandedSubjects.has(subjectKey)) {
          state.expandedSubjects.delete(subjectKey);
          headerBtn.setAttribute("aria-expanded", "false");
          panel.classList.add("is-hidden");
        } else {
          state.expandedSubjects.add(subjectKey);
          headerBtn.setAttribute("aria-expanded", "true");
          panel.classList.remove("is-hidden");
        }
      });

      const unitList = document.createElement("div");
      unitList.className = "unit-list";
      unitList.setAttribute("aria-live", "polite");

      if (meta.showGradeChips) {
        const chipsWrap = document.createElement("div");
        chipsWrap.className = "grade-chips";
        chipsWrap.setAttribute("role", "tablist");
        chipsWrap.setAttribute("aria-label", `${subjectKey} 학년 선택`);

        const renderGradeChipsAndUnits = () => {
          const activeGrade = state.selectedGradesBySubject[subjectKey];
          const chipBtns = chipsWrap.querySelectorAll(".grade-chip");
          chipBtns.forEach((chip) => {
            const active = chip.dataset.grade === activeGrade;
            chip.classList.toggle("is-selected", active);
            chip.setAttribute("aria-selected", String(active));
          });

          const filtered = group.bundles.filter((b) => b.grade === activeGrade);
          renderUnitButtonsInto(
            unitList,
            filtered,
            completedSet,
            true,
            "준비 중인 학년이에요. 곧 천천히 채워질 예정이에요."
          );
        };

        group.grades.forEach((grade) => {
          const chip = document.createElement("button");
          chip.type = "button";
          chip.className = "grade-chip";
          chip.dataset.grade = grade;
          chip.setAttribute("role", "tab");
          chip.textContent = grade;
          chip.addEventListener("click", () => {
            state.selectedGradesBySubject[subjectKey] = grade;
            renderGradeChipsAndUnits();
          });
          chipsWrap.appendChild(chip);
        });

        panel.appendChild(chipsWrap);
        panel.appendChild(unitList);
        renderGradeChipsAndUnits();
      } else {
        const showOrder = isMathSubject(subjectKey);
        renderUnitButtonsInto(
          unitList,
          group.bundles,
          completedSet,
          showOrder,
          "준비 중인 단원이에요."
        );
        panel.appendChild(unitList);
      }

      section.appendChild(headerBtn);
      section.appendChild(panel);
      dom.subjectCardsContainer.appendChild(section);
    });
  }

  function renderUnitButtonsInto(
    container,
    bundles,
    completedSet,
    showOrder,
    emptyText
  ) {
    container.textContent = "";

    if (bundles.length === 0) {
      const empty = document.createElement("p");
      empty.className = "empty-grade-note";
      empty.textContent = emptyText;
      container.appendChild(empty);
      return;
    }

    bundles.forEach((bundle) => {
      container.appendChild(
        createUnitButton(bundle, completedSet.has(bundle.id), showOrder)
      );
    });
  }

  function createUnitButton(bundle, isCompleted, showOrder) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "unit-btn";
    btn.addEventListener("click", () => startFreshBundle(bundle));

    const main = document.createElement("span");
    main.className = "unit-btn-main";

    const title = document.createElement("span");
    title.className = "unit-btn-title";
    const label =
      bundle.bundleLabel ||
      `${bundle.unitName} (${bundle.startNum}~${bundle.endNum}번)`;
    title.textContent = showOrder ? `${bundle.unitOrder}. ${label}` : label;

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
        const expectedLen = Array.isArray(saved.sessionQuestionIds)
          ? saved.sessionQuestionIds.length
          : found.questions.length;
        const safeIdx =
          Number.isInteger(idx) && idx >= 0 && idx < expectedLen ? idx : 0;
        return {
          bundle: found,
          questionIndex: safeIdx,
          hasSaved: true,
          savedSession: saved
        };
      }
    }

    return {
      bundle: state.bundles[0],
      questionIndex: 0,
      hasSaved: false,
      savedSession: null
    };
  }

  function handleResumeClick() {
    if (state.bundles.length === 0) return;
    const { bundle, questionIndex, savedSession } = resolveResumeTarget();
    resumeSavedBundle(bundle, questionIndex, savedSession);
  }

  /* 홈에서 단원/묶음 카드를 직접 클릭했을 때는 항상 해당 묶음의 새 세션을 시작 */
  function startFreshBundle(bundle) {
    if (!bundle) return;
    state.currentBundle = bundle;
    state.bundleFinalized = false;
    state.sessionQuestions = buildSessionQuestionsWithAutoReview(bundle);
    state.firstTryResults = [];
    state.questionIndex = 0;

    persistCurrentSession();
    updateResumeButton();
    showView("quiz");
    renderCurrentQuestion();
  }

  /* 이어보기(#resume-btn)를 눌렀을 때만 저장된 stepQuizLastSession 복원 */
  function resumeSavedBundle(bundle, startIndex, savedSession) {
    if (!bundle) return;
    state.currentBundle = bundle;
    state.bundleFinalized = false;

    const restored = tryRestoreSessionQuestions(bundle, startIndex, savedSession);
    if (restored) {
      state.sessionQuestions = restored.questions;
      state.firstTryResults = restored.firstTryResults;
      state.questionIndex = startIndex;
    } else {
      state.sessionQuestions = buildSessionQuestionsWithAutoReview(bundle);
      state.firstTryResults = [];
      state.questionIndex = 0;
    }

    persistCurrentSession();
    updateResumeButton();
    showView("quiz");
    renderCurrentQuestion();
  }

  function tryRestoreSessionQuestions(bundle, startIndex, savedSession) {
    if (
      startIndex <= 0 ||
      !savedSession ||
      !Array.isArray(savedSession.sessionQuestionIds) ||
      savedSession.sessionQuestionIds.length === 0
    ) {
      return null;
    }

    const byId = new Map();
    state.questions.forEach((q) => {
      if (q && q.id) byId.set(String(q.id), q);
    });

    const bundleIdSet = new Set(bundle.questions.map((q) => String(q.id)));
    const restoredList = [];
    for (let i = 0; i < savedSession.sessionQuestionIds.length; i += 1) {
      const qId = String(savedSession.sessionQuestionIds[i]);
      const found = byId.get(qId);
      if (!found) return null;
      restoredList.push(
        Object.assign({}, found, { _isMixedReview: !bundleIdSet.has(qId) })
      );
    }

    if (startIndex >= restoredList.length) return null;

    const savedResults = Array.isArray(savedSession.firstTryResults)
      ? savedSession.firstTryResults.slice(0, restoredList.length)
      : [];

    return { questions: restoredList, firstTryResults: savedResults };
  }

  /* 복습 대기열에서 최대 1~2문제를 묶음 앞부분에 자연스럽게 섞기 */
  function buildSessionQuestionsWithAutoReview(bundle) {
    const queue = getAutoReviewQueue().filter(
      (item) => item && item.status === "복습 중" && item.questionId
    );
    const baseQuestions = bundle.questions.map((q) =>
      Object.assign({}, q, { _isMixedReview: false })
    );

    if (queue.length === 0) {
      return baseQuestions;
    }

    const byId = new Map();
    state.questions.forEach((q) => {
      if (q && q.id) byId.set(String(q.id), q);
    });

    const bundleIdSet = new Set(bundle.questions.map((q) => String(q.id)));
    const candidates = [];
    queue.forEach((item) => {
      const q = byId.get(String(item.questionId));
      if (q && !bundleIdSet.has(String(q.id))) {
        candidates.push(q);
      }
    });

    if (candidates.length === 0) {
      return baseQuestions;
    }

    const targetSubject = getSubjectDisplayName(bundle.subject);
    const sameSubject = candidates.filter(
      (q) => getSubjectDisplayName(q.subject) === targetSubject
    );
    if (sameSubject.length === 0) {
      return baseQuestions;
    }
    const picked = sameSubject
      .slice(0, 2)
      .map((q) => Object.assign({}, q, { _isMixedReview: true }));

    // 첫 문제는 항상 클릭한 묶음의 1번 문제를 유지하고, 복습 문제는 2번째 이후 앞부분에 자연스럽게 섞기
    const merged = [];
    if (baseQuestions.length === 0) {
      return picked;
    }
    if (picked.length === 1) {
      merged.push(baseQuestions[0], picked[0], ...baseQuestions.slice(1));
    } else if (picked.length >= 2) {
      merged.push(baseQuestions[0], picked[0]);
      if (baseQuestions.length > 1) {
        merged.push(baseQuestions[1], picked[1], ...baseQuestions.slice(2));
      } else {
        merged.push(picked[1]);
      }
    }
    return merged;
  }

  function persistCurrentSession() {
    if (!state.currentBundle) return;
    saveLastSession({
      bundleId: state.currentBundle.id,
      questionIndex: state.questionIndex,
      sessionQuestionIds: state.sessionQuestions.map((q) => String(q.id)),
      firstTryResults: state.firstTryResults
    });
  }

  function getTagPrefix(bundle) {
    const subjectDisplay = getSubjectDisplayName(bundle.subject);
    const gradeTag = formatGradeTag(subjectDisplay, bundle.grade);
    if (isMathSubject(subjectDisplay)) {
      return gradeTag || subjectDisplay;
    }
    if (gradeTag && gradeTag !== "왕초보") {
      return `${subjectDisplay} · ${gradeTag}`;
    }
    return subjectDisplay;
  }

  function getQuizUnitTag(item) {
    const subjectDisplay = getSubjectDisplayName(item.subject);
    const gradeTag = formatGradeTag(subjectDisplay, item.grade);
    const unitName = String(item.unitName || "").trim();

    if (isMathSubject(subjectDisplay)) {
      return gradeTag ? `${gradeTag} · ${unitName}` : `수학 · ${unitName}`;
    }
    if (unitName) {
      return gradeTag && gradeTag !== "왕초보"
        ? `${subjectDisplay} · ${gradeTag} · ${unitName}`
        : `${subjectDisplay} · ${unitName}`;
    }
    return gradeTag ? `${subjectDisplay} · ${gradeTag}` : subjectDisplay;
  }

  function renderCurrentQuestion() {
    const bundle = state.currentBundle;
    if (!bundle || state.sessionQuestions.length === 0) return;

    const total = state.sessionQuestions.length;
    const question = state.sessionQuestions[state.questionIndex];

    state.isHintOpen = false;
    state.hasFirstAttempt = false;
    state.answerConfirmed = false;
    state.isCooldownActive = false;
    clearNextCooldownTimer();
    stopSpeechActivities();

    dom.quizUnitTag.textContent = getQuizUnitTag(question);
    dom.quizUnitTag.classList.remove("unit-tag-pink");
    if (dom.quizReviewBadge) {
      dom.quizReviewBadge.classList.toggle("is-hidden", !question._isMixedReview);
    }

    dom.quizStepText.textContent = `${state.questionIndex + 1} / ${total}`;
    renderStepDots(total, state.questionIndex);

    renderFormattedMathText(dom.quizQuestion, question.question);
    resetQuestionVisual(dom.questionVisual);
    renderQuestionVisual(question, dom.questionVisual);

    if (
      isEnglishSubject(question.subject) &&
      typeof question.pronunciation === "string" &&
      question.pronunciation.trim() !== ""
    ) {
      const cleanPron = question.pronunciation
        .trim()
        .replace(/^\((.+)\)$/, "$1");
      dom.quizPronunciation.textContent = `(${cleanPron})`;
      dom.quizPronunciation.classList.remove("is-hidden");
    } else {
      dom.quizPronunciation.textContent = "";
      dom.quizPronunciation.classList.add("is-hidden");
    }

    setupEnglishVoiceArea(question);

    renderFormattedMathText(dom.hintText, question.hint || "");
    dom.hintBox.classList.add("is-hidden");
    dom.hintToggleBtn.setAttribute("aria-expanded", "false");
    dom.hintToggleLabel.textContent = "힌트 먼저 보기";

    dom.feedbackBox.classList.add("is-hidden");
    dom.feedbackTitle.textContent = "같이 확인해 봤어요";
    dom.feedbackExplain.textContent = "";
    dom.confirmGuideText.textContent = "";
    dom.confirmGuideText.classList.add("is-hidden");
    dom.nextQuestionBtn.disabled = false;
    resetGeminiStatus();

    renderShuffledChoices(question);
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

  function shuffleArray(items) {
    const arr = items.slice();
    for (let i = arr.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = arr[i];
      arr[i] = arr[j];
      arr[j] = tmp;
    }
    return arr;
  }

  /* (c) 보기 순서 랜덤 섞기 (2지선다·3지선다 이상 모두 자동 대응) */
  function renderShuffledChoices(question) {
    dom.choicesList.textContent = "";
    const choices = Array.isArray(question.choices) ? question.choices : [];
    const origAnswerIdx = getAnswerIndex(question);

    const prepared = choices.map((text, idx) => ({
      text,
      isAnswer: idx === origAnswerIdx
    }));
    const shuffled = shuffleArray(prepared);

    state.currentRenderedChoices = shuffled;
    state.currentAnswerRenderedIdx = shuffled.findIndex((c) => c.isAnswer);

    shuffled.forEach((choiceItem, renderedIdx) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "choice-btn";
      btn.dataset.index = String(renderedIdx);

      const label = document.createElement("span");
      label.className = "choice-label math-expr";
      renderFormattedMathText(label, choiceItem.text);

      const badge = document.createElement("span");
      badge.className = "choice-badge";
      badge.setAttribute("aria-hidden", "true");

      btn.appendChild(label);
      btn.appendChild(badge);
      btn.addEventListener("click", () => handleChoiceSelect(renderedIdx));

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
    const quotePatterns = [
      /"([^"]+)"/g,
      /“([^”]+)”/g,
      /‘([^’]+)’/g,
      /'([^']+)'/g
    ];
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

  /* 선택 처리: 첫 시도 확인 + (d) 정답 직접 클릭 필수 + (b) 3초 숨고르기 */
  function handleChoiceSelect(selectedRenderedIdx) {
    if (state.answerConfirmed || !state.currentBundle) return;

    const question = state.sessionQuestions[state.questionIndex];
    if (!question) return;

    const answerRenderedIdx = state.currentAnswerRenderedIdx;
    const isAnswerClick = selectedRenderedIdx === answerRenderedIdx;
    const buttons = dom.choicesList.querySelectorAll(".choice-btn");

    if (!state.hasFirstAttempt) {
      state.hasFirstAttempt = true;
      state.firstTryResults[state.questionIndex] = isAnswerClick;
      persistCurrentSession();
      processFirstAttemptForAutoReview(question, isAnswerClick);

      renderFormattedMathText(dom.feedbackExplain, getQuestionExplanation(question));
      updateReviewToggleButton(question.id);
      resetGeminiStatus();

      if (isAnswerClick) {
        lockAndHighlightConfirmedAnswer(buttons, answerRenderedIdx);
      } else {
        // 첫 선택이 정답과 다를 때: 정답 보기를 직접 한 번 더 눌러 확인하도록 유도
        buttons.forEach((btn, idx) => {
          const badge = btn.querySelector(".choice-badge");
          if (idx === answerRenderedIdx) {
            btn.disabled = false;
            btn.classList.add("is-confirm-target");
            if (badge) {
              badge.textContent = "";
              const pill = document.createElement("span");
              pill.className = "choice-confirm-pill";
              pill.textContent = "눌러 확인";
              badge.appendChild(pill);
            }
          } else {
            btn.disabled = true;
            if (idx === selectedRenderedIdx) {
              btn.classList.add("is-tapped-other");
            }
          }
        });

        state.answerConfirmed = false;
        dom.feedbackTitle.textContent = "다시 한 번 볼게요";
        dom.confirmGuideText.textContent = "";
        dom.confirmGuideText.classList.add("is-hidden");
        dom.nextQuestionBtn.disabled = true;
        dom.nextQuestionBtn.textContent = "정답을 직접 눌러 확인해요";
        dom.feedbackBox.classList.remove("is-hidden");
        dom.feedbackBox.scrollIntoView({ behavior: "smooth", block: "nearest" });
      }
      return;
    }

    // 첫 선택 이후 정답 확인 클릭 처리
    if (isAnswerClick) {
      lockAndHighlightConfirmedAnswer(buttons, answerRenderedIdx);
    }
  }

  function lockAndHighlightConfirmedAnswer(buttons, answerRenderedIdx) {
    state.answerConfirmed = true;

    buttons.forEach((btn, idx) => {
      btn.disabled = true;
      btn.classList.remove("is-confirm-target");
      if (idx === answerRenderedIdx) {
        btn.classList.add("is-key-choice");
        const badge = btn.querySelector(".choice-badge");
        if (badge) {
          badge.textContent = "";
          badge.appendChild(createSoftCheckSvg());
        }
      }
    });

    dom.feedbackTitle.textContent = "같이 확인해 봤어요";
    dom.confirmGuideText.classList.add("is-hidden");
    dom.feedbackBox.classList.remove("is-hidden");
    startNextButtonCooldown();
    dom.feedbackBox.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  function startNextButtonCooldown() {
    clearNextCooldownTimer();
    const isLast =
      state.questionIndex >= state.sessionQuestions.length - 1;
    const readyLabel = isLast ? "다 확인했어요" : "다음 한 문제";

    let remaining = COOLDOWN_SECONDS;
    state.isCooldownActive = true;
    dom.nextQuestionBtn.disabled = true;
    dom.nextQuestionBtn.textContent = `${readyLabel} (${remaining}...)`;

    state.cooldownTimerId = window.setInterval(() => {
      remaining -= 1;
      if (remaining > 0) {
        dom.nextQuestionBtn.textContent = `${readyLabel} (${remaining}...)`;
      } else {
        clearNextCooldownTimer();
        state.isCooldownActive = false;
        dom.nextQuestionBtn.disabled = false;
        dom.nextQuestionBtn.textContent = readyLabel;
      }
    }, 1000);
  }

  function clearNextCooldownTimer() {
    if (state.cooldownTimerId !== null) {
      window.clearInterval(state.cooldownTimerId);
      state.cooldownTimerId = null;
    }
    state.isCooldownActive = false;
  }

  /* 1. 자동 반복 복습 루프 (localStorage + GAS review_upsert) */
  function processFirstAttemptForAutoReview(question, isFirstChoiceMatch) {
    if (!question || !question.id) return;

    const qId = String(question.id);
    const today = getLocalDateString();
    const queue = getAutoReviewQueue();
    const existingIdx = queue.findIndex((item) => item.questionId === qId);

    if (!isFirstChoiceMatch) {
      const entry = {
        questionId: qId,
        subject: getSubjectDisplayName(question.subject),
        unit: getQuestionUnitLabel(question),
        summary: makeQuestionSummary(question.question),
        streak: 0,
        lastCorrectDate: "",
        status: "복습 중"
      };

      if (existingIdx >= 0) {
        queue[existingIdx] = entry;
      } else {
        queue.push(entry);
      }
      saveAutoReviewQueue(queue);

      enqueueAndSendLog({
        action: "review_upsert",
        date: today,
        subject: entry.subject,
        unit: entry.unit,
        questionId: entry.questionId,
        summary: entry.summary,
        streak: 0,
        status: "복습 중"
      });
      return;
    }

    // 첫 시도에 정답인 경우: 복습 대기 중인 문제만 streak 갱신 및 졸업 판정
    if (existingIdx < 0) return;
    const existing = queue[existingIdx];
    if (!existing || existing.status !== "복습 중") return;

    const prevStreak = Number(existing.streak) || 0;
    const subjectName = getSubjectDisplayName(
      existing.subject || question.subject
    );
    const unitLabel = existing.unit || getQuestionUnitLabel(question);
    const summaryText =
      existing.summary || makeQuestionSummary(question.question);

    if (existing.lastCorrectDate === today) {
      // 같은 날 여러 번 맞춰도 streak는 최대 1만 유지
      if (prevStreak === 0) {
        existing.streak = 1;
        existing.status = "복습 중";
        saveAutoReviewQueue(queue);

        enqueueAndSendLog({
          action: "review_upsert",
          date: today,
          subject: subjectName,
          unit: unitLabel,
          questionId: qId,
          summary: summaryText,
          streak: 1,
          status: "복습 중"
        });
      }
      return;
    }

    if (prevStreak >= 1) {
      // 서로 다른 날짜 2회 연속 첫 시도 정답 -> 졸업 처리 후 대기열 제거
      queue.splice(existingIdx, 1);
      saveAutoReviewQueue(queue);

      enqueueAndSendLog({
        action: "review_upsert",
        date: today,
        subject: subjectName,
        unit: unitLabel,
        questionId: qId,
        summary: summaryText,
        streak: 2,
        status: "졸업"
      });
    } else {
      existing.streak = 1;
      existing.lastCorrectDate = today;
      existing.status = "복습 중";
      existing.subject = subjectName;
      existing.unit = unitLabel;
      existing.summary = summaryText;
      saveAutoReviewQueue(queue);

      enqueueAndSendLog({
        action: "review_upsert",
        date: today,
        subject: subjectName,
        unit: unitLabel,
        questionId: qId,
        summary: summaryText,
        streak: 1,
        status: "복습 중"
      });
    }
  }

  /* 복습 홈 카드 / 직접 체크하는 '다시 보기' 기능 */
  function getValidReviewQuestions() {
    if (state.questions.length === 0) return [];
    const byId = new Map();
    state.questions.forEach((q) => {
      if (q && q.id) {
        byId.set(String(q.id), q);
      }
    });

    const seen = new Set();
    const list = [];

    getAutoReviewQueue().forEach((item) => {
      if (!item || item.status !== "복습 중" || !item.questionId) return;
      const qId = String(item.questionId);
      if (seen.has(qId)) return;
      const found = byId.get(qId);
      if (found) {
        seen.add(qId);
        list.push(found);
      }
    });

    getReviewIds().forEach((id) => {
      const qId = String(id);
      if (seen.has(qId)) return;
      const found = byId.get(qId);
      if (found) {
        seen.add(qId);
        list.push(found);
      }
    });

    return list;
  }

  function renderReviewHomeCard() {
    if (!dom.reviewHomeSection || !dom.reviewHomeTitle) return;
    const items = getValidReviewQuestions();
    const isEmpty = items.length === 0;
    dom.reviewHomeSection.hidden = isEmpty;
    dom.reviewHomeSection.classList.toggle("is-hidden", isEmpty);
    if (isEmpty) {
      dom.reviewHomeTitle.textContent = "다시 보기 (0개)";
      return;
    }
    dom.reviewHomeTitle.textContent = `다시 보기 (${items.length}개)`;
  }

  function updateReviewToggleButton(questionId) {
    if (!dom.reviewToggleBtn) return;
    const isSaved =
      Boolean(questionId) && getReviewIds().includes(String(questionId));
    dom.reviewToggleBtn.classList.toggle("is-saved", isSaved);
    dom.reviewToggleBtn.setAttribute("aria-pressed", String(isSaved));
  }

  function handleReviewToggleClick() {
    if (!state.currentBundle) return;
    const question = state.sessionQuestions[state.questionIndex];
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
    clearNextCooldownTimer();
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
    dom.reviewUnitTag.textContent = getQuizUnitTag(q);
    dom.reviewStepText.textContent = `${state.reviewIndex + 1} / ${total}`;
    renderStepDots(total, state.reviewIndex, dom.reviewStepDots);

    renderFormattedMathText(dom.reviewQuestion, q.question || "");
    resetQuestionVisual(dom.reviewQuestionVisual);
    renderQuestionVisual(q, dom.reviewQuestionVisual);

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
    renderFormattedMathText(dom.reviewExplain, getQuestionExplanation(q));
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
      label.className = "choice-label math-expr";
      renderFormattedMathText(label, choiceText);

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
    const question = state.sessionQuestions[state.questionIndex];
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
    if (
      !state.currentBundle ||
      !state.answerConfirmed ||
      state.isCooldownActive
    ) {
      return;
    }

    const nextIndex = state.questionIndex + 1;
    if (nextIndex < state.sessionQuestions.length) {
      state.questionIndex = nextIndex;
      persistCurrentSession();
      updateResumeButton();
      renderCurrentQuestion();
      return;
    }

    finalizeBundle();
  }

  function finalizeBundle() {
    if (!state.currentBundle || state.bundleFinalized) return;
    state.bundleFinalized = true;
    clearNextCooldownTimer();
    stopSpeechActivities();
    resetGeminiStatus();
    resetQuestionVisual(dom.questionVisual);

    const bundle = state.currentBundle;
    const totalCount = state.sessionQuestions.length;
    const firstTryCount = state.sessionQuestions.reduce(
      (sum, _, idx) => sum + (state.firstTryResults[idx] === true ? 1 : 0),
      0
    );
    const firstTryPass = `${firstTryCount}/${totalCount}`;

    const config = getRewardConfig();
    const alreadyClaimed = getCompletedBundles().includes(bundle.id);
    const todayLeaves = getTodayLeaves();

    if (alreadyClaimed) {
      const currentRoundLeaves = getRoundLeaves();
      const currentTotalStamps = getLeafStamps();
      dom.completeTitle.textContent = "가볍게 다시 복습했어요!";
      dom.completeTotalStamps.textContent = `이번 회차 ${currentRoundLeaves} / ${config.shortGoal} · 누적 잎사귀 ${currentTotalStamps}개`;
      dom.completeQuietNote.textContent =
        "이미 받은 잎사귀예요, 가볍게 다시 복습했어요!";
    } else if (todayLeaves >= config.dailyCap) {
      const currentRoundLeaves = getRoundLeaves();
      const currentTotalStamps = getLeafStamps();
      dom.completeTitle.textContent = "오늘 목표까지 다 채웠어요!";
      dom.completeTotalStamps.textContent = `이번 회차 ${currentRoundLeaves} / ${config.shortGoal} · 누적 잎사귀 ${currentTotalStamps}개`;
      dom.completeQuietNote.textContent = `오늘 잎사귀 ${config.dailyCap}개를 다 모았어요. 가볍게 복습했어요!`;
    } else {
      const updatedTotalStamps = incrementLeafStamps();
      const updatedRoundLeaves = incrementRoundLeaves();
      incrementTodayLeaves();
      markBundleCompleted(bundle.id);
      dom.completeTitle.textContent = "잎사귀 스탬프 +1";
      dom.completeTotalStamps.textContent = `이번 회차 ${updatedRoundLeaves} / ${config.shortGoal} · 누적 잎사귀 ${updatedTotalStamps}개`;
      dom.completeQuietNote.textContent = "완료 표시가 기록돼요";
    }

    saveLastSession({
      bundleId: bundle.id,
      questionIndex: 0,
      sessionQuestionIds: [],
      firstTryResults: []
    });

    renderStampCount();
    renderHomeLists();
    renderReviewHomeCard();
    updateResumeButton();

    dom.completeUnitLabel.textContent =
      bundle.bundleLabel ||
      `${bundle.unitName} (${bundle.startNum}~${bundle.endNum}번)`;
    showView("complete");
    window.scrollTo({ top: 0, behavior: "auto" });

    const logEntry = createCompletionLog(bundle, firstTryPass);
    enqueueAndSendLog(logEntry);
  }

  function returnToHome() {
    clearNextCooldownTimer();
    stopSpeechActivities();
    resetGeminiStatus();
    resetQuestionVisual(dom.questionVisual);
    resetQuestionVisual(dom.reviewQuestionVisual);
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

  function clearAppLocalStorageKeys() {
    try {
      const keysToRemove = [];
      for (let i = 0; i < localStorage.length; i += 1) {
        const key = localStorage.key(i);
        if (
          key &&
          (key.startsWith("stepQuiz") || key === STORAGE_KEYS.pendingLogs)
        ) {
          keysToRemove.push(key);
        }
      }
      keysToRemove.forEach((key) => {
        localStorage.removeItem(key);
      });
    } catch (_) {
      // 저장소 접근 제한 시에도 정상 진행합니다.
    }
  }

  function resetInMemoryQuizState() {
    clearNextCooldownTimer();
    stopSpeechActivities();
    resetGeminiStatus();
    resetQuestionVisual(dom.questionVisual);
    resetQuestionVisual(dom.reviewQuestionVisual);

    state.expandedSubjects.clear();
    state.selectedGradesBySubject = {};
    state.currentBundle = null;
    state.sessionQuestions = [];
    state.firstTryResults = [];
    state.questionIndex = 0;
    state.currentRenderedChoices = [];
    state.currentAnswerRenderedIdx = -1;
    state.hasFirstAttempt = false;
    state.answerConfirmed = false;
    state.isHintOpen = false;
    state.bundleFinalized = false;
    state.reviewItems = [];
    state.reviewIndex = 0;
  }

  function handleResetQueryIfNeeded() {
    try {
      const params = new URLSearchParams(window.location.search);
      if (params.get("reset") !== "1") {
        return false;
      }

      clearAppLocalStorageKeys();
      window.location.replace(window.location.pathname);
      return true;
    } catch (_) {
      return false;
    }
  }

  function getActiveRewardState() {
    const config = getRewardConfig();
    const rewardRound = getRewardRound();
    const roundLeaves = getRoundLeaves();
    const totalLeaves = getLeafStamps();
    const todayLeaves = getTodayLeaves();
    const claimedTotals = getClaimedTotalGoals();
    const requested = getRewardRequested();
    const alreadyRequested = Boolean(
      requested && Number(requested.round) === rewardRound
    );
    const isDuplicateRequest = Boolean(
      alreadyRequested && requested && requested.duplicate === true
    );

    const reachedRoundGoal = roundLeaves >= config.shortGoal;
    const reachedTotalGoal2 =
      totalLeaves >= config.totalGoal2 &&
      !claimedTotals.includes(config.totalGoal2);
    const reachedTotalGoal1 =
      totalLeaves >= config.totalGoal1 &&
      !claimedTotals.includes(config.totalGoal1);

    const reachedTargets = [];
    const newTotalGoals = [];
    if (reachedRoundGoal) {
      reachedTargets.push(`단기 ${config.shortGoal}개`);
    }
    if (reachedTotalGoal2) {
      reachedTargets.push(`누적 ${config.totalGoal2}개`);
      newTotalGoals.push(config.totalGoal2);
    } else if (reachedTotalGoal1) {
      reachedTargets.push(`누적 ${config.totalGoal1}개`);
      newTotalGoals.push(config.totalGoal1);
    }

    const isEligible = alreadyRequested || reachedTargets.length > 0;
    const requestType =
      reachedTargets.join(" + ") ||
      (requested && requested.requestType) ||
      `단기 ${config.shortGoal}개`;

    return {
      config,
      rewardRound,
      roundLeaves,
      totalLeaves,
      todayLeaves,
      alreadyRequested,
      isDuplicateRequest,
      isEligible,
      requestType,
      newTotalGoals
    };
  }

  function renderStampCount() {
    const info = getActiveRewardState();
    const { config, rewardRound, roundLeaves, totalLeaves, todayLeaves } = info;

    if (dom.homeStampCount) {
      dom.homeStampCount.textContent = `${roundLeaves} / ${config.shortGoal}`;
    }

    if (dom.shortGoalLabel) {
      dom.shortGoalLabel.textContent = `이번 목표 (${rewardRound}회차)`;
    }
    if (dom.shortProgressText) {
      dom.shortProgressText.textContent = `${roundLeaves} / ${config.shortGoal}`;
    }
    if (dom.shortProgressFill) {
      const shortPct = Math.min(
        100,
        Math.round((roundLeaves / config.shortGoal) * 100)
      );
      dom.shortProgressFill.style.width = `${shortPct}%`;
    }
    if (dom.shortProgressTrack) {
      dom.shortProgressTrack.setAttribute("aria-valuemax", String(config.shortGoal));
      dom.shortProgressTrack.setAttribute(
        "aria-valuenow",
        String(Math.min(roundLeaves, config.shortGoal))
      );
    }

    const currentTotalTarget =
      totalLeaves >= config.totalGoal1 ? config.totalGoal2 : config.totalGoal1;
    if (dom.totalProgressText) {
      dom.totalProgressText.textContent = `${totalLeaves} / ${currentTotalTarget}`;
    }
    if (dom.totalProgressFill) {
      const totalPct = Math.min(
        100,
        Math.round((totalLeaves / currentTotalTarget) * 100)
      );
      dom.totalProgressFill.style.width = `${totalPct}%`;
    }
    if (dom.totalProgressTrack) {
      dom.totalProgressTrack.setAttribute(
        "aria-valuemax",
        String(currentTotalTarget)
      );
      dom.totalProgressTrack.setAttribute(
        "aria-valuenow",
        String(Math.min(totalLeaves, currentTotalTarget))
      );
    }

    if (dom.dailyCapNote) {
      if (todayLeaves >= config.dailyCap) {
        dom.dailyCapNote.textContent = `오늘 잎사귀 ${config.dailyCap} / ${config.dailyCap}개 완료 · 더 풀어도 복습 기록은 쌓여요`;
      } else if (todayLeaves > 0) {
        dom.dailyCapNote.textContent = `오늘 모은 잎사귀 ${todayLeaves} / ${config.dailyCap}개`;
      } else {
        dom.dailyCapNote.textContent = `하루에 잎사귀를 최대 ${config.dailyCap}개까지 모을 수 있어요`;
      }
    }

    renderRewardCardState(info);
  }

  function renderRewardCardState(rewardInfo) {
    if (!dom.rewardCard) return;

    const info = rewardInfo || getActiveRewardState();
    const shouldShow = info.isEligible;
    dom.rewardCard.hidden = !shouldShow;
    dom.rewardCard.classList.toggle("is-hidden", !shouldShow);

    if (!shouldShow) {
      if (dom.rewardShareNote) {
        dom.rewardShareNote.textContent = "";
        dom.rewardShareNote.hidden = true;
        dom.rewardShareNote.classList.add("is-hidden");
      }
      return;
    }

    if (dom.rewardCardTitle) {
      dom.rewardCardTitle.textContent = info.isDuplicateRequest
        ? `${info.rewardRound}회차는 이미 알렸어요`
        : info.alreadyRequested
          ? `${info.rewardRound}회차 확인을 기다리는 중이에요`
          : `${info.requestType} 목표를 채웠어요!`;
    }
    if (dom.rewardCardDesc) {
      dom.rewardCardDesc.textContent = info.isDuplicateRequest
        ? `이번 회차(${info.roundLeaves}개) 알림은 이미 전송되어 확인 중이에요.`
        : info.alreadyRequested
          ? `지금까지 이번 회차 ${info.roundLeaves}개, 누적 ${info.totalLeaves}개를 모았어요.`
          : `이번 회차 ${info.roundLeaves}개(누적 ${info.totalLeaves}개)를 차곡차곡 모았어요.`;
    }
    if (dom.rewardClaimBtn) {
      dom.rewardClaimBtn.disabled = info.alreadyRequested;
      dom.rewardClaimBtn.textContent = info.isDuplicateRequest
        ? "이미 알렸어요"
        : info.alreadyRequested
          ? "요청했어요! 확인 중이에요"
          : "아빠한테 알리기";
    }
  }

  function showRewardShareNote(text) {
    if (!dom.rewardShareNote) return;
    dom.rewardShareNote.textContent = text;
    dom.rewardShareNote.hidden = false;
    dom.rewardShareNote.classList.remove("is-hidden");
  }

  async function sendRewardRequestToAppsScript(entry) {
    const payload = sanitizeLogPayload(entry);
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      enqueuePendingLog(payload);
      return { queued: true, duplicate: false };
    }

    try {
      const response = await fetch(GAS_EXEC_URL, {
        method: "POST",
        mode: "cors",
        headers: {
          "Content-Type": "text/plain;charset=utf-8"
        },
        body: JSON.stringify(payload)
      });

      let parsed = null;
      try {
        parsed = await response.json();
      } catch (_) {
        parsed = null;
      }

      if (parsed && parsed.duplicate === true) {
        return { queued: false, duplicate: true };
      }
      if (response.ok) {
        return { queued: false, duplicate: false };
      }
    } catch (_) {
      // CORS 응답 읽기가 제한된 환경에서는 기존 no-cors 대기열 전송으로 안전하게 전달합니다.
    }

    await enqueueAndSendLog(payload);
    return { queued: false, duplicate: false };
  }

  async function handleRewardClaimClick() {
    const info = getActiveRewardState();
    if (!info.isEligible || info.alreadyRequested) {
      return;
    }

    const { rewardRound, requestType, roundLeaves, totalLeaves, newTotalGoals } =
      info;
    const today = getLocalDateString();

    saveRewardRequested({
      round: rewardRound,
      requestType,
      date: today,
      duplicate: false
    });
    if (newTotalGoals.length > 0) {
      markTotalGoalsClaimed(newTotalGoals);
    }

    renderRewardCardState();

    const rewardPostPromise = sendRewardRequestToAppsScript({
      action: "reward_request",
      date: today,
      rewardRound,
      requestType,
      roundLeaves,
      totalLeaves
    });

    const shareText = `잎사귀 ${roundLeaves}개 모았어요! (${rewardRound}회차) 확인해 주세요.`;

    let shareOpened = false;
    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      try {
        await navigator.share({ text: shareText });
        shareOpened = true;
        showRewardShareNote("공유 창을 열었어요. 아빠한테 메시지를 보내 보세요!");
      } catch (_) {
        // 공유 창을 닫았거나 미지원 환경이면 조용히 클립보드 복사로 이어갑니다.
      }
    }

    if (!shareOpened) {
      const copied = await copyTextSafely(shareText);
      if (copied) {
        showRewardShareNote(
          `문구가 복사됐어요. 카톡에 붙여 넣어 알려 주세요! (${shareText})`
        );
      } else {
        showRewardShareNote(`아래 문구를 복사해 알려 주세요: ${shareText}`);
      }
    }

    const postResult = await rewardPostPromise;
    if (postResult && postResult.duplicate === true) {
      saveRewardRequested({
        round: rewardRound,
        requestType,
        date: today,
        duplicate: true
      });
      renderRewardCardState();
      showRewardShareNote(
        "이미 알렸어요! 같은 회차 요청이 접수되어 확인 중이에요."
      );
    }
  }

  async function syncWithServer() {
    if (state.isSyncingServer) {
      state.pendingSyncRequested = true;
      return;
    }

    state.isSyncingServer = true;
    try {
      do {
        state.pendingSyncRequested = false;

        if (getPendingLogs().length > 0) {
          const initialData = await fetchAppsScriptState();
          if (initialData && isResetVersionAhead(initialData)) {
            applyAppsScriptState(initialData);
            continue;
          }

          await flushPendingLogs();
          const latestData = await fetchAppsScriptState();
          if (latestData) {
            applyAppsScriptState(latestData);
          }
          continue;
        }

        const data = await fetchAppsScriptState();
        if (data) {
          applyAppsScriptState(data);
        }
      } while (state.pendingSyncRequested);
    } finally {
      state.isSyncingServer = false;
    }
  }

  function isResetVersionAhead(data) {
    if (!data || data.ok !== true) return false;
    const serverResetVersion = parseOptionalNonNegativeInt(data.resetVersion);
    if (serverResetVersion === null) return false;
    const storedResetVersionRaw = getStoredResetVersionRaw();
    const prevResetVersion =
      storedResetVersionRaw !== null ? storedResetVersionRaw : 0;
    return serverResetVersion > prevResetVersion;
  }

  async function fetchAppsScriptState() {
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      return null;
    }

    try {
      const response = await fetch(GAS_EXEC_URL, {
        method: "GET",
        cache: "no-store"
      });
      if (!response.ok) {
        return null;
      }

      const data = await response.json();
      if (!data || data.ok !== true) {
        return null;
      }

      return data;
    } catch (_) {
      return null;
    }
  }

  function syncReviewItemsFromServer(serverReviewItems) {
    if (!Array.isArray(serverReviewItems)) {
      return;
    }

    const existingQueue = getAutoReviewQueue();
    const existingById = new Map();
    existingQueue.forEach((item) => {
      if (item && item.questionId) {
        existingById.set(String(item.questionId), item);
      }
    });

    const questionById = new Map();
    state.questions.forEach((q) => {
      if (q && q.id) {
        questionById.set(String(q.id), q);
      }
    });

    const seen = new Set();
    const syncedQueue = [];

    serverReviewItems.forEach((raw) => {
      if (!raw || typeof raw !== "object") return;
      const qId = String(raw.questionId || "").trim();
      if (!qId || seen.has(qId)) return;
      seen.add(qId);

      const localItem = existingById.get(qId);
      const qObj = questionById.get(qId);
      const streak = toNonNegativeInt(raw.streak, 0);
      const subjectName = raw.subject
        ? getSubjectDisplayName(raw.subject)
        : localItem && localItem.subject
          ? getSubjectDisplayName(localItem.subject)
          : qObj
            ? getSubjectDisplayName(qObj.subject)
            : "";
      const unitLabel = raw.unit
        ? String(raw.unit)
        : localItem && localItem.unit
          ? String(localItem.unit)
          : qObj
            ? getQuestionUnitLabel(qObj)
            : "";
      const summaryText = raw.summary
        ? makeQuestionSummary(raw.summary)
        : localItem && localItem.summary
          ? makeQuestionSummary(localItem.summary)
          : qObj
            ? makeQuestionSummary(qObj.question)
            : "";
      const lastCorrectDate =
        typeof raw.lastCorrectDate === "string" && raw.lastCorrectDate
          ? raw.lastCorrectDate
          : localItem &&
              toNonNegativeInt(localItem.streak, 0) === streak &&
              typeof localItem.lastCorrectDate === "string"
            ? localItem.lastCorrectDate
            : "";

      syncedQueue.push({
        questionId: qId,
        subject: subjectName,
        unit: unitLabel,
        summary: summaryText,
        streak,
        lastCorrectDate,
        status: "복습 중"
      });
    });

    saveAutoReviewQueue(syncedQueue);

    if (syncedQueue.length === 0) {
      saveReviewIds([]);
    } else {
      const syncedIdSet = new Set(syncedQueue.map((item) => item.questionId));
      const alignedReviewIds = getReviewIds().filter((id) =>
        syncedIdSet.has(id)
      );
      saveReviewIds(alignedReviewIds);
    }
  }

  function hydrateAutoReviewQueueFromQuestions() {
    if (state.questions.length === 0) return;
    const queue = getAutoReviewQueue();
    if (queue.length === 0) return;

    const questionById = new Map();
    state.questions.forEach((q) => {
      if (q && q.id) {
        questionById.set(String(q.id), q);
      }
    });

    let changed = false;
    const updated = queue.map((item) => {
      if (!item || !item.questionId) return item;
      const qObj = questionById.get(String(item.questionId));
      if (!qObj) return item;

      const nextSubject =
        item.subject || getSubjectDisplayName(qObj.subject);
      const nextUnit = item.unit || getQuestionUnitLabel(qObj);
      const nextSummary =
        item.summary || makeQuestionSummary(qObj.question);
      if (
        nextSubject !== item.subject ||
        nextUnit !== item.unit ||
        nextSummary !== item.summary
      ) {
        changed = true;
        return Object.assign({}, item, {
          subject: nextSubject,
          unit: nextUnit,
          summary: nextSummary
        });
      }
      return item;
    });

    if (changed) {
      saveAutoReviewQueue(updated);
    }
  }

  function applyAppsScriptState(data) {
    try {
      const serverResetVersion = parseOptionalNonNegativeInt(data.resetVersion);
      const storedResetVersionRaw = getStoredResetVersionRaw();
      const prevResetVersion =
        storedResetVersionRaw !== null ? storedResetVersionRaw : 0;
      const resetTriggered =
        serverResetVersion !== null && serverResetVersion > prevResetVersion;

      if (resetTriggered) {
        clearAppLocalStorageKeys();
        resetInMemoryQuizState();
        setResetVersion(serverResetVersion);
      } else if (
        serverResetVersion !== null &&
        storedResetVersionRaw === null
      ) {
        setResetVersion(serverResetVersion);
      }

      const storedConfig = getRewardConfig();
      const serverRound = toPositiveInt(
        data.rewardRound,
        storedConfig.rewardRound
      );
      const nextConfig = {
        rewardRound: serverRound,
        dailyCap: toPositiveInt(data.dailyCap, storedConfig.dailyCap),
        shortGoal: toPositiveInt(data.shortGoal, storedConfig.shortGoal),
        totalGoal1: toPositiveInt(data.totalGoal1, storedConfig.totalGoal1),
        totalGoal2: toPositiveInt(data.totalGoal2, storedConfig.totalGoal2)
      };
      if (nextConfig.totalGoal2 < nextConfig.totalGoal1) {
        nextConfig.totalGoal2 = nextConfig.totalGoal1;
      }
      saveRewardConfig(nextConfig);

      const prevRound = getRewardRound();
      const roundAdvanced = !resetTriggered && serverRound > prevRound;
      if (roundAdvanced) {
        setRoundLeaves(0);
        setRewardRound(serverRound);
        clearRewardRequested();
      } else if (
        resetTriggered ||
        localStorage.getItem(STORAGE_KEYS.rewardRound) === null
      ) {
        setRewardRound(serverRound);
      }

      const hasPendingRewardFromServer =
        typeof data.hasPendingReward === "boolean"
          ? data.hasPendingReward
          : null;
      const hasQueuedRewardForServerRound =
        !resetTriggered &&
        getPendingLogs().some(
          (entry) =>
            entry &&
            entry.action === "reward_request" &&
            toPositiveInt(entry.rewardRound, 1) === serverRound
        );

      if (hasPendingRewardFromServer === true) {
        const existingReq = getRewardRequested();
        const sameRoundReq =
          existingReq && Number(existingReq.round) === serverRound
            ? existingReq
            : null;
        saveRewardRequested({
          round: serverRound,
          requestType:
            (sameRoundReq && sameRoundReq.requestType) ||
            `단기 ${nextConfig.shortGoal}개`,
          date: (sameRoundReq && sameRoundReq.date) || getLocalDateString(),
          duplicate: Boolean(sameRoundReq && sameRoundReq.duplicate === true)
        });
      } else if (hasPendingRewardFromServer === false) {
        if (!hasQueuedRewardForServerRound) {
          clearRewardRequested();
        }
      }

      const hasPendingComplete =
        !resetTriggered &&
        getPendingLogs().some((entry) => entry && entry.action === "complete");

      const serverRoundLeaves = parseOptionalNonNegativeInt(data.roundLeaves);
      if (serverRoundLeaves !== null) {
        if (resetTriggered || roundAdvanced || !hasPendingComplete) {
          setRoundLeaves(serverRoundLeaves);
        } else {
          setRoundLeaves(Math.max(getRoundLeaves(), serverRoundLeaves));
        }
      }

      const serverTotalLeaves = parseOptionalNonNegativeInt(data.totalLeaves);
      if (serverTotalLeaves !== null) {
        setLeafStamps(
          !resetTriggered && hasPendingComplete
            ? Math.max(getLeafStamps(), serverTotalLeaves)
            : serverTotalLeaves
        );
      }

      const serverTodayLeaves = parseOptionalNonNegativeInt(data.todayLeaves);
      if (serverTodayLeaves !== null) {
        setTodayLeaves(
          !resetTriggered && hasPendingComplete
            ? Math.max(getTodayLeaves(), serverTodayLeaves)
            : serverTodayLeaves
        );
      }

      // 시트 복습 대기열 양방향 동기화 (앱 시작·visibilitychange·resetVersion 초기화 직후)
      if (Array.isArray(data.reviewItems)) {
        syncReviewItemsFromServer(data.reviewItems);
      }

      renderStampCount();
      renderReviewHomeCard();

      if (resetTriggered) {
        renderHomeLists();
        updateResumeButton();
        if (dom.homeView && !dom.homeView.classList.contains("is-active")) {
          showView("home");
          window.scrollTo({ top: 0, behavior: "auto" });
        }
        if (state.questions.length > 0) {
          loadQuestions();
        }
      }
    } catch (_) {
      // 오프라인이나 일시적 네트워크 문제에서는 localStorage 값을 그대로 유지합니다.
    }
  }

  /* Google Apps Script 전송 (complete / review_upsert) 및 오프라인 재전송 */
  function createCompletionLog(bundle, firstTryPass) {
    return {
      action: "complete",
      date: getLocalDateString(),
      subject: getSubjectDisplayName(bundle.subject),
      unit:
        bundle.bundleLabel ||
        `${bundle.unitName} (${bundle.startNum}~${bundle.endNum}번)`,
      status: "완료",
      firstTryPass: String(firstTryPass || "0/0")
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
    if (entry && entry.action === "review_upsert") {
      return {
        action: "review_upsert",
        date: String(entry.date || getLocalDateString()),
        subject: getSubjectDisplayName(entry.subject),
        unit: String(entry.unit || ""),
        questionId: String(entry.questionId || ""),
        summary: makeQuestionSummary(entry.summary || ""),
        streak: Number.isFinite(Number(entry.streak)) ? Number(entry.streak) : 0,
        status: entry.status === "졸업" ? "졸업" : "복습 중"
      };
    }

    if (entry && entry.action === "reward_request") {
      return {
        action: "reward_request",
        date: String(entry.date || getLocalDateString()),
        rewardRound: toPositiveInt(entry.rewardRound, 1),
        requestType: String(entry.requestType || "short"),
        roundLeaves: toNonNegativeInt(entry.roundLeaves, 0),
        totalLeaves: toNonNegativeInt(entry.totalLeaves, 0)
      };
    }

    return {
      action: "complete",
      date: String((entry && entry.date) || getLocalDateString()),
      subject: getSubjectDisplayName(entry && entry.subject),
      unit: String((entry && entry.unit) || ""),
      status: "완료",
      firstTryPass: String((entry && entry.firstTryPass) || "0/0")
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

  function toNonNegativeInt(value, fallback) {
    const num = Number.parseInt(String(value ?? ""), 10);
    return Number.isFinite(num) && num >= 0 ? num : fallback;
  }

  function toPositiveInt(value, fallback) {
    const num = Number.parseInt(String(value ?? ""), 10);
    return Number.isFinite(num) && num >= 1 ? num : fallback;
  }

  function parseOptionalNonNegativeInt(value) {
    if (value === null || value === undefined || value === "") {
      return null;
    }
    const num = Number.parseInt(String(value), 10);
    return Number.isFinite(num) && num >= 0 ? num : null;
  }

  function getLeafStamps() {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.stamps);
      return toNonNegativeInt(raw, 0);
    } catch (_) {
      return 0;
    }
  }

  function setLeafStamps(count) {
    const next = toNonNegativeInt(count, 0);
    try {
      localStorage.setItem(STORAGE_KEYS.stamps, String(next));
    } catch (_) {
      // 저장 공간 제한 시에도 화면에는 안전하게 반영합니다.
    }
    return next;
  }

  function incrementLeafStamps() {
    return setLeafStamps(getLeafStamps() + 1);
  }

  function getRoundLeaves() {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.roundLeaves);
      if (raw === null || raw === "") {
        return getLeafStamps();
      }
      return toNonNegativeInt(raw, 0);
    } catch (_) {
      return 0;
    }
  }

  function setRoundLeaves(count) {
    const next = toNonNegativeInt(count, 0);
    try {
      localStorage.setItem(STORAGE_KEYS.roundLeaves, String(next));
    } catch (_) {
      // 저장 공간 제한 시에도 화면에는 안전하게 반영합니다.
    }
    return next;
  }

  function incrementRoundLeaves() {
    return setRoundLeaves(getRoundLeaves() + 1);
  }

  function getRewardRound() {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.rewardRound);
      return toPositiveInt(raw, DEFAULT_REWARD_CONFIG.rewardRound);
    } catch (_) {
      return DEFAULT_REWARD_CONFIG.rewardRound;
    }
  }

  function setRewardRound(roundNum) {
    const next = toPositiveInt(roundNum, DEFAULT_REWARD_CONFIG.rewardRound);
    try {
      localStorage.setItem(STORAGE_KEYS.rewardRound, String(next));
    } catch (_) {
      // 저장 공간 제한 시에도 화면에는 안전하게 반영합니다.
    }
    return next;
  }

  function getTodayLeaves() {
    const today = getLocalDateString();
    const record = readStorageJson(STORAGE_KEYS.dailyLeaves, null);
    if (record && typeof record === "object" && record.date === today) {
      return toNonNegativeInt(record.count, 0);
    }
    return 0;
  }

  function setTodayLeaves(count) {
    const next = toNonNegativeInt(count, 0);
    writeStorageJson(STORAGE_KEYS.dailyLeaves, {
      date: getLocalDateString(),
      count: next
    });
    return next;
  }

  function incrementTodayLeaves() {
    return setTodayLeaves(getTodayLeaves() + 1);
  }

  function getRewardConfig() {
    const saved = readStorageJson(STORAGE_KEYS.rewardConfig, null);
    if (!saved || typeof saved !== "object") {
      return { ...DEFAULT_REWARD_CONFIG };
    }
    const totalGoal1 = toPositiveInt(
      saved.totalGoal1,
      DEFAULT_REWARD_CONFIG.totalGoal1
    );
    const totalGoal2 = Math.max(
      totalGoal1,
      toPositiveInt(saved.totalGoal2, DEFAULT_REWARD_CONFIG.totalGoal2)
    );
    return {
      rewardRound: toPositiveInt(
        saved.rewardRound,
        DEFAULT_REWARD_CONFIG.rewardRound
      ),
      dailyCap: toPositiveInt(saved.dailyCap, DEFAULT_REWARD_CONFIG.dailyCap),
      shortGoal: toPositiveInt(saved.shortGoal, DEFAULT_REWARD_CONFIG.shortGoal),
      totalGoal1,
      totalGoal2
    };
  }

  function saveRewardConfig(config) {
    writeStorageJson(STORAGE_KEYS.rewardConfig, config);
  }

  function getRewardRequested() {
    const data = readStorageJson(STORAGE_KEYS.rewardRequested, null);
    return data && typeof data === "object" ? data : null;
  }

  function saveRewardRequested(info) {
    writeStorageJson(STORAGE_KEYS.rewardRequested, info);
  }

  function clearRewardRequested() {
    try {
      localStorage.removeItem(STORAGE_KEYS.rewardRequested);
    } catch (_) {
      // 저장소 접근 제한 시에도 정상 진행합니다.
    }
  }

  function getClaimedTotalGoals() {
    const list = readStorageJson(STORAGE_KEYS.claimedTotalGoals, []);
    if (!Array.isArray(list)) return [];
    return list
      .map((item) => toPositiveInt(item, 0))
      .filter((item) => item > 0);
  }

  function markTotalGoalsClaimed(goals) {
    const existing = new Set(getClaimedTotalGoals());
    (Array.isArray(goals) ? goals : []).forEach((goal) => {
      const num = toPositiveInt(goal, 0);
      if (num > 0) {
        existing.add(num);
      }
    });
    writeStorageJson(STORAGE_KEYS.claimedTotalGoals, Array.from(existing));
  }

  function getStoredResetVersionRaw() {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.resetVersion);
      return parseOptionalNonNegativeInt(raw);
    } catch (_) {
      return null;
    }
  }

  function setResetVersion(versionNum) {
    const next = toNonNegativeInt(versionNum, 0);
    try {
      localStorage.setItem(STORAGE_KEYS.resetVersion, String(next));
    } catch (_) {
      // 저장 공간 제한 시에도 화면에는 안전하게 반영합니다.
    }
    return next;
  }

  function getLastSession() {
    return readStorageJson(STORAGE_KEYS.lastSession, null);
  }

  function saveLastSession(sessionData) {
    writeStorageJson(STORAGE_KEYS.lastSession, sessionData);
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

  function getAutoReviewQueue() {
    const list = readStorageJson(STORAGE_KEYS.autoReviewQueue, []);
    return Array.isArray(list) ? list : [];
  }

  function saveAutoReviewQueue(list) {
    writeStorageJson(STORAGE_KEYS.autoReviewQueue, Array.isArray(list) ? list : []);
  }

  /* 수학 분수([[분수:분자/분모]]), <sup>/<sub> 안전 렌더링 및 SVG 슬롯 */
  function appendSafeSupSubNodes(parentEl, text) {
    const tagRegex = /<(sup|sub)>([\s\S]*?)<\/\1>/gi;
    let lastIdx = 0;
    let match = tagRegex.exec(text);

    while (match) {
      if (match.index > lastIdx) {
        parentEl.appendChild(
          document.createTextNode(text.slice(lastIdx, match.index))
        );
      }
      const tagName = match[1].toLowerCase();
      const el = document.createElement(tagName);
      el.textContent = match[2];
      parentEl.appendChild(el);

      lastIdx = match.index + match[0].length;
      match = tagRegex.exec(text);
    }

    if (lastIdx < text.length) {
      parentEl.appendChild(document.createTextNode(text.slice(lastIdx)));
    }
  }

  function findFractionSlashIndex(inner) {
    for (let i = 0; i < inner.length; i += 1) {
      if (inner[i] === "/") {
        if (i > 0 && inner[i - 1] === "<") {
          continue;
        }
        return i;
      }
    }
    return -1;
  }

  function renderFormattedMathText(targetEl, rawText) {
    if (!targetEl) return;
    targetEl.textContent = "";
    const text = String(rawText || "");
    const fracRegex = /\[\[분수:([^\]]+)\]\]/g;
    let lastIdx = 0;
    let match = fracRegex.exec(text);

    while (match) {
      if (match.index > lastIdx) {
        appendSafeSupSubNodes(targetEl, text.slice(lastIdx, match.index));
      }

      const inner = match[1];
      const slashIdx = findFractionSlashIndex(inner);
      if (slashIdx > 0 && slashIdx < inner.length - 1) {
        const fracSpan = document.createElement("span");
        fracSpan.className = "math-frac";

        const numSpan = document.createElement("span");
        numSpan.className = "num";
        appendSafeSupSubNodes(numSpan, inner.slice(0, slashIdx).trim());

        const denSpan = document.createElement("span");
        denSpan.className = "den";
        appendSafeSupSubNodes(denSpan, inner.slice(slashIdx + 1).trim());

        fracSpan.appendChild(numSpan);
        fracSpan.appendChild(denSpan);
        targetEl.appendChild(fracSpan);
      } else {
        appendSafeSupSubNodes(targetEl, match[0]);
      }

      lastIdx = match.index + match[0].length;
      match = fracRegex.exec(text);
    }

    if (lastIdx < text.length) {
      appendSafeSupSubNodes(targetEl, text.slice(lastIdx));
    }
  }

  function sanitizeSvgElement(rawSvgText) {
    const trimmed = String(rawSvgText || "").trim();
    if (!trimmed || !trimmed.toLowerCase().startsWith("<svg")) {
      return null;
    }

    const withoutScriptText = trimmed
      .replace(/<script\b[\s\S]*?<\/script>/gi, "")
      .replace(/<script\b[^>]*\/>/gi, "");

    const withNs = /^<svg(?![^>]*\bxmlns\s*=)/i.test(withoutScriptText)
      ? withoutScriptText.replace(
          /^<svg\b/i,
          '<svg xmlns="http://www.w3.org/2000/svg"'
        )
      : withoutScriptText;

    let svgRoot = null;
    try {
      const parser = new DOMParser();
      const xmlDoc = parser.parseFromString(withNs, "image/svg+xml");
      const hasParseError = Boolean(xmlDoc.querySelector("parsererror"));
      if (
        !hasParseError &&
        xmlDoc.documentElement &&
        xmlDoc.documentElement.tagName.toLowerCase() === "svg"
      ) {
        svgRoot = xmlDoc.documentElement;
      } else {
        const htmlDoc = parser.parseFromString(withNs, "text/html");
        const candidate = htmlDoc.body && htmlDoc.body.firstElementChild;
        if (candidate && candidate.tagName.toLowerCase() === "svg") {
          svgRoot = candidate;
        }
      }
    } catch (_) {
      return null;
    }

    if (!svgRoot) return null;

    const blockedTags = new Set([
      "script",
      "iframe",
      "object",
      "embed",
      "foreignobject"
    ]);
    const nodes = [svgRoot, ...svgRoot.querySelectorAll("*")];
    nodes.forEach((node) => {
      const tag = node.tagName ? node.tagName.toLowerCase() : "";
      if (blockedTags.has(tag)) {
        if (node.parentNode) node.parentNode.removeChild(node);
        return;
      }
      Array.from(node.attributes).forEach((attr) => {
        const attrName = attr.name.toLowerCase();
        if (attrName.startsWith("on")) {
          node.removeAttribute(attr.name);
        } else if (
          (attrName === "href" || attrName === "xlink:href") &&
          /^\s*(javascript:|data:text\/html)/i.test(attr.value)
        ) {
          node.removeAttribute(attr.name);
        }
      });
    });

    return document.importNode(svgRoot, true);
  }

  function resetQuestionVisual(container) {
    if (!container) return;
    container.textContent = "";
    container.hidden = true;
    container.classList.add("is-hidden");
  }

  function renderQuestionVisual(question, container) {
    if (!container) return;
    resetQuestionVisual(container);

    if (!question || typeof question.svg !== "string") {
      return;
    }

    const safeSvgNode = sanitizeSvgElement(question.svg);
    if (!safeSvgNode) {
      return;
    }

    container.appendChild(safeSvgNode);

    if (
      typeof question.visualCaption === "string" &&
      question.visualCaption.trim() !== ""
    ) {
      const captionEl = document.createElement("p");
      captionEl.className = "visual-caption math-expr";
      renderFormattedMathText(captionEl, question.visualCaption.trim());
      container.appendChild(captionEl);
    }

    container.hidden = false;
    container.classList.remove("is-hidden");
  }

  /* 인라인 SVG 생성 */
  function createSvgBase(width, height) {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("width", String(width));
    svg.setAttribute("height", String(height));
    svg.setAttribute("fill", "none");
    svg.setAttribute("stroke", "currentColor");
    svg.setAttribute("stroke-width", "2.1");
    svg.setAttribute("stroke-linecap", "round");
    svg.setAttribute("stroke-linejoin", "round");
    return svg;
  }

  function createSvgPath(d) {
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", d);
    return path;
  }

  function createSubjectIconSvg(iconType) {
    const svg = createSvgBase(20, 20);
    if (iconType === "math") {
      svg.appendChild(createSvgPath("M7 7h10"));
      svg.appendChild(createSvgPath("M12 4v6"));
      svg.appendChild(createSvgPath("M7 16h10"));
      return svg;
    }
    if (iconType === "english") {
      svg.appendChild(createSvgPath("M4 6h16"));
      svg.appendChild(createSvgPath("M7 12h10"));
      svg.appendChild(createSvgPath("M9 18h6"));
      return svg;
    }
    svg.appendChild(
      createSvgPath(
        "M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3z"
      )
    );
    return svg;
  }

  function createChevronSvg() {
    const svg = createSvgBase(22, 22);
    svg.appendChild(createSvgPath("M6 9l6 6 6-6"));
    return svg;
  }

  function createArrowSvg() {
    const svg = createSvgBase(20, 20);
    svg.appendChild(createSvgPath("M9 6l6 6-6 6"));
    return svg;
  }

  function createSoftCheckSvg() {
    const svg = createSvgBase(22, 22);
    svg.setAttribute("stroke", "#5C4B43");
    svg.setAttribute("stroke-width", "2.4");
    svg.appendChild(createSvgPath("M20 6L9 17l-5-5"));
    return svg;
  }
})();
