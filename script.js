/**
 * SIGN-ON — 프론트엔드
 */
(function () {
  "use strict";

  const CONFIG = window.SIGN_ON_CONFIG || {};
  const STORAGE_KEY = "signon_admin_token";

  const Api = {
    get baseUrl() {
      const url = String(CONFIG.gasWebAppUrl || "").trim();
      if (!url || url.includes("YOUR_GAS")) {
        throw new Error("config.js에 Apps Script 웹 앱 URL을 설정해 주세요.");
      }
      return url;
    },

    getAdminToken() {
      return sessionStorage.getItem(STORAGE_KEY) || "";
    },

    setAdminToken(token) {
      if (token) sessionStorage.setItem(STORAGE_KEY, token);
      else sessionStorage.removeItem(STORAGE_KEY);
    },

    async call(action, payload = {}, requireAdmin = false) {
      const body = { action, payload };
      if (requireAdmin) body.adminToken = Api.getAdminToken();

      const res = await fetch(Api.baseUrl, {
        method: "POST",
        mode: "cors",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify(body),
      });

      let data;
      try {
        data = await res.json();
      } catch {
        throw new Error("서버 응답을 읽을 수 없습니다. Apps Script 배포 설정을 확인해 주세요.");
      }
      if (!data.ok) throw new Error(data.message || "요청 처리 중 오류가 발생했습니다.");
      return data.data;
    },
  };

  const UI = {
    overlay: document.getElementById("loadingOverlay"),
    overlayText: document.getElementById("loadingText"),
    toast: document.getElementById("globalToast"),
    _loadingCount: 0,

    showLoading(msg = "불러오는 중…") {
      UI._loadingCount++;
      if (UI.overlayText) UI.overlayText.textContent = msg;
      if (UI.overlay) UI.overlay.hidden = false;
    },

    hideLoading() {
      UI._loadingCount = Math.max(0, UI._loadingCount - 1);
      if (UI._loadingCount === 0 && UI.overlay) UI.overlay.hidden = true;
    },

    async withLoading(fn, msg) {
      UI.showLoading(msg);
      try {
        return await fn();
      } finally {
        UI.hideLoading();
      }
    },

    toastMsg(text, isError = false) {
      if (!UI.toast) return;
      UI.toast.textContent = text;
      UI.toast.classList.toggle("is-error", isError);
      UI.toast.classList.add("is-show");
      clearTimeout(UI._toastTimer);
      UI._toastTimer = setTimeout(() => UI.toast.classList.remove("is-show"), 2800);
    },

    setMessage(el, text, isError = false) {
      if (!el) return;
      el.textContent = text || "";
      el.classList.toggle("is-error", !!isError);
    },

    openModal(id) {
      const el = document.getElementById(id);
      if (el) el.hidden = false;
    },

    closeModal(id) {
      const el = document.getElementById(id);
      if (el) el.hidden = true;
    },

    setButtonLoading(btn, loading, label) {
      if (!btn) return;
      const spinner = btn.querySelector(".btn-spinner");
      const icon = btn.querySelector(".btn-primary__icon");
      const labelEl = btn.querySelector(".btn-label");
      if (loading) {
        if (!btn.dataset.prevLabel && labelEl) btn.dataset.prevLabel = labelEl.textContent;
        btn.classList.add("is-loading");
        btn.disabled = true;
        btn.setAttribute("aria-busy", "true");
        if (spinner) spinner.hidden = false;
        if (icon) icon.hidden = true;
        if (label && labelEl) labelEl.textContent = label;
      } else {
        btn.classList.remove("is-loading");
        btn.removeAttribute("aria-busy");
        if (spinner) spinner.hidden = true;
        if (icon) icon.hidden = false;
        if (labelEl && btn.dataset.prevLabel) {
          labelEl.textContent = btn.dataset.prevLabel;
          delete btn.dataset.prevLabel;
        }
      }
    },
  };

  const SignaturePad = {
    canvas: null,
    ctx: null,
    drawing: false,
    hasStroke: false,

    init(canvasEl) {
      SignaturePad.canvas = canvasEl;
      SignaturePad.ctx = canvasEl.getContext("2d");
      SignaturePad.resize();
      window.addEventListener("resize", () => SignaturePad.resize());

      const start = (e) => {
        e.preventDefault();
        SignaturePad.drawing = true;
        SignaturePad.hasStroke = true;
        StaffApp.validateSubmitButton();
        const p = SignaturePad.point(e);
        SignaturePad.ctx.beginPath();
        SignaturePad.ctx.moveTo(p.x, p.y);
      };
      const move = (e) => {
        if (!SignaturePad.drawing) return;
        e.preventDefault();
        const p = SignaturePad.point(e);
        SignaturePad.ctx.lineTo(p.x, p.y);
        SignaturePad.ctx.stroke();
        StaffApp.validateSubmitButton();
      };
      const end = () => {
        SignaturePad.drawing = false;
        StaffApp.validateSubmitButton();
      };

      canvasEl.addEventListener("mousedown", start);
      canvasEl.addEventListener("mousemove", move);
      canvasEl.addEventListener("mouseup", end);
      canvasEl.addEventListener("mouseleave", end);
      canvasEl.addEventListener("touchstart", start, { passive: false });
      canvasEl.addEventListener("touchmove", move, { passive: false });
      canvasEl.addEventListener("touchend", end);
      canvasEl.addEventListener("touchcancel", end);
    },

    fillCanvasBackground() {
      const c = SignaturePad.canvas;
      const ctx = SignaturePad.ctx;
      if (!c || !ctx) return;
      const rect = c.getBoundingClientRect();
      const ratio = window.devicePixelRatio || 1;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.scale(ratio, ratio);
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, rect.width, rect.height);
      ctx.strokeStyle = "#0f172a";
      ctx.lineWidth = 2;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
    },

    resize() {
      const c = SignaturePad.canvas;
      if (!c) return;
      const rect = c.getBoundingClientRect();
      const ratio = window.devicePixelRatio || 1;
      c.width = rect.width * ratio;
      c.height = rect.height * ratio;
      SignaturePad.fillCanvasBackground();
      SignaturePad.hasStroke = false;
    },

    point(e) {
      const c = SignaturePad.canvas;
      const rect = c.getBoundingClientRect();
      const t = e.touches ? e.touches[0] : e;
      return { x: t.clientX - rect.left, y: t.clientY - rect.top };
    },

    clear() {
      SignaturePad.fillCanvasBackground();
      SignaturePad.hasStroke = false;
      StaffApp.validateSubmitButton();
    },

    isEmpty() {
      return !SignaturePad.hasStroke;
    },

    toDataUrl() {
      return SignaturePad.canvas ? SignaturePad.canvas.toDataURL("image/png") : "";
    },
  };

  function escapeHtml(str) {
    if (str == null) return "";
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function formatPrintDatetime(dateStr) {
    if (!dateStr) return "";
    const normalized = String(dateStr).trim().slice(0, 10);
    const parts = normalized.split("-").map(Number);
    if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) return dateStr;
    const date = new Date(parts[0], parts[1] - 1, parts[2]);
    if (Number.isNaN(date.getTime())) return dateStr;
    const weekdays = ["일", "월", "화", "수", "목", "금", "토"];
    return `${parts[0]}. ${parts[1]}. ${parts[2]}(${weekdays[date.getDay()]})`;
  }

  function safeSignatureImg(signatureData) {
    const src = String(signatureData || "");
    if (!src.startsWith("data:image/")) return "";
    return `<img class="print-sig" src="${src}" alt="" />`;
  }

  function getUrlParam(name) {
    return new URLSearchParams(window.location.search).get(name) || "";
  }

  function buildQrLink(eventCode) {
    const code = String(eventCode || "").trim();
    const url = new URL(window.location.href);
    url.searchParams.set("code", code);
    return url.toString();
  }

  const StaffApp = {
    event: null,
    state: { schoolName: "", name: "" },
    _lastVisibleStep: 0,

    init() {
      const canvas = document.getElementById("signatureCanvas");
      if (canvas) SignaturePad.init(canvas);

      document.getElementById("btnClearSignature")?.addEventListener("click", () => SignaturePad.clear());
      document.getElementById("btnLoadEvent")?.addEventListener("click", () => StaffApp.loadEventByCode());
      document.getElementById("staffEventCode")?.addEventListener("keydown", (e) => {
        if (e.key === "Enter") StaffApp.loadEventByCode();
      });
      document.getElementById("staffSchoolName")?.addEventListener("input", StaffApp.onInfoChange);
      document.getElementById("staffName")?.addEventListener("input", StaffApp.onInfoChange);
      document.getElementById("btnStaffSubmit")?.addEventListener("click", StaffApp.onSubmitClick);
      document.getElementById("btnStaffAnother")?.addEventListener("click", () => StaffApp.resetAfterSuccess());
      document.getElementById("btnConfirmCancel")?.addEventListener("click", () => UI.closeModal("confirmModal"));
      document.getElementById("btnConfirmSubmit")?.addEventListener("click", () => StaffApp.doSubmit(false));
      document.getElementById("btnOverwriteCancel")?.addEventListener("click", () => UI.closeModal("overwriteModal"));
      document.getElementById("btnOverwriteOk")?.addEventListener("click", () => {
        UI.closeModal("overwriteModal");
        StaffApp.doSubmit(true);
      });

      const codeFromUrl = getUrlParam("code");
      if (codeFromUrl) {
        const input = document.getElementById("staffEventCode");
        if (input) input.value = codeFromUrl;
        StaffApp.loadEventByCode();
      }
    },

    async loadEventByCode() {
      const msgEl = document.getElementById("staffCodeMessage");
      const code = document.getElementById("staffEventCode")?.value || "";
      if (!String(code).trim()) {
        UI.setMessage(msgEl, "연수 코드를 입력해 주세요.", true);
        return;
      }

      try {
        const ev = await UI.withLoading(
          () => Api.call("getEventByCode", { eventCode: code }),
          "연수 확인 중…"
        );
        StaffApp.event = ev;
        StaffApp.renderEventPreview(ev);
        StaffApp.state = { schoolName: "", name: "" };
        document.getElementById("staffSchoolName").value = "";
        document.getElementById("staffName").value = "";
        SignaturePad.clear();
        UI.setMessage(msgEl, "");
        StaffApp._lastVisibleStep = 0;
        StaffApp.refreshSteps();
        UI.toastMsg("연수를 확인했습니다.");
      } catch (err) {
        StaffApp.event = null;
        document.getElementById("staffEventPreview").hidden = true;
        StaffApp.hideStepsFrom(2);
        UI.setMessage(msgEl, err.message, true);
      }
    },

    renderEventPreview(ev) {
      const card = document.getElementById("staffEventPreview");
      const titleEl = document.getElementById("previewEventTitle");
      const metaEl = document.getElementById("previewEventMeta");
      if (!card || !titleEl || !metaEl) return;

      titleEl.textContent = ev.title || "연수";
      metaEl.innerHTML = "";
      const items = [
        ["일시", formatPrintDatetime(ev.date)],
        ["장소", ev.location || "미정"],
        ["코드", ev.eventCode || ""],
      ];
      if (ev.description) items.push(["설명", ev.description]);

      items.forEach(([label, value]) => {
        if (!value) return;
        const li = document.createElement("li");
        li.innerHTML = `<strong>${escapeHtml(label)}</strong> ${escapeHtml(value)}`;
        metaEl.appendChild(li);
      });
      card.hidden = false;
    },

    onInfoChange() {
      StaffApp.state.schoolName = document.getElementById("staffSchoolName")?.value.trim() || "";
      StaffApp.state.name = document.getElementById("staffName")?.value.trim() || "";
      StaffApp.refreshSteps();
      StaffApp.validateSubmitButton();
    },

    hideStepsFrom(n) {
      ["staffStep2", "staffStep3"].forEach((id, i) => {
        const step = i + 2;
        const card = document.getElementById(id);
        if (card) card.hidden = step < n ? false : true;
      });
    },

    refreshSteps() {
      const completed = {
        1: !!StaffApp.event,
        2: !!(StaffApp.state.schoolName && StaffApp.state.name),
      };

      let lastVisible = 1;
      if (completed[1]) lastVisible = 2;
      if (completed[1] && completed[2]) lastVisible = 3;

      const stepRevealed = lastVisible > StaffApp._lastVisibleStep;
      StaffApp._lastVisibleStep = lastVisible;

      const steps = [
        { id: "staffStep1", n: 1 },
        { id: "staffStep2", n: 2 },
        { id: "staffStep3", n: 3 },
      ];

      steps.forEach(({ id, n }) => {
        const card = document.getElementById(id);
        if (!card) return;
        const badge = card.querySelector(".step-badge");
        const visible = n <= lastVisible;
        const complete = !!completed[n];
        const active = visible && n === lastVisible && !complete;

        card.hidden = !visible;
        card.classList.toggle("is-complete", complete);
        card.classList.toggle("is-active", active);
        badge?.classList.toggle("is-complete", complete);
        card.classList.remove("is-step-enter");
        if (visible && n === lastVisible && stepRevealed) card.classList.add("is-step-enter");
      });

      if (lastVisible === 3 && completed[2]) {
        requestAnimationFrame(() => SignaturePad.resize());
      }
    },

    validateSubmitButton() {
      const btn = document.getElementById("btnStaffSubmit");
      const ok =
        StaffApp.event &&
        StaffApp.state.schoolName &&
        StaffApp.state.name &&
        !SignaturePad.isEmpty();
      if (btn) btn.disabled = !ok;
    },

    async onSubmitClick() {
      if (!StaffApp.event) {
        UI.toastMsg("연수 코드를 먼저 확인해 주세요.", true);
        return;
      }
      if (!StaffApp.state.schoolName || !StaffApp.state.name) {
        UI.toastMsg("소속 학교와 성함을 입력해 주세요.", true);
        return;
      }
      if (SignaturePad.isEmpty()) {
        UI.toastMsg("서명을 입력해 주세요.", true);
        return;
      }

      const submitBtn = document.getElementById("btnStaffSubmit");
      UI.setButtonLoading(submitBtn, true, "확인 중…");
      try {
        const check = await Api.call("checkSignature", {
          eventId: StaffApp.event.eventId,
          schoolName: StaffApp.state.schoolName,
          name: StaffApp.state.name,
        });
        if (check.exists) {
          UI.openModal("overwriteModal");
          return;
        }
        StaffApp.showConfirmModal();
      } catch (err) {
        UI.toastMsg(err.message, true);
      } finally {
        UI.setButtonLoading(submitBtn, false);
        StaffApp.validateSubmitButton();
      }
    },

    showConfirmModal() {
      const text = document.getElementById("confirmModalText");
      if (text) {
        text.textContent =
          `${StaffApp.state.schoolName} ${StaffApp.state.name} 선생님,\n` +
          `「${StaffApp.event.title || "연수"}」에 서명을 제출합니다.\n\n제출하시겠습니까?`;
      }
      UI.openModal("confirmModal");
    },

    async doSubmit(overwrite) {
      UI.closeModal("confirmModal");
      UI.closeModal("overwriteModal");
      const msgEl = document.getElementById("staffSubmitMessage");
      const submitBtn = document.getElementById("btnStaffSubmit");

      UI.setButtonLoading(submitBtn, true, "제출 중…");
      try {
        await Api.call("submitSignature", {
          eventId: StaffApp.event.eventId,
          schoolName: StaffApp.state.schoolName,
          name: StaffApp.state.name,
          signatureData: SignaturePad.toDataUrl(),
          overwrite: !!overwrite,
        });
        UI.setMessage(msgEl, "");
        UI.openModal("staffSuccessModal");
      } catch (err) {
        UI.setMessage(msgEl, err.message, true);
        UI.toastMsg(err.message, true);
      } finally {
        UI.setButtonLoading(submitBtn, false);
        StaffApp.validateSubmitButton();
      }
    },

    resetAfterSuccess() {
      UI.closeModal("staffSuccessModal");
      StaffApp.state = { schoolName: "", name: "" };
      document.getElementById("staffSchoolName").value = "";
      document.getElementById("staffName").value = "";
      SignaturePad.clear();
      StaffApp._lastVisibleStep = 1;
      StaffApp.refreshSteps();
      StaffApp.validateSubmitButton();
      document.getElementById("staffSchoolName")?.focus();
    },
  };

  const AdminApp = {
    events: [],

    init() {
      document.getElementById("btnAdminLogin")?.addEventListener("click", AdminApp.login);
      document.getElementById("btnAdminLogout")?.addEventListener("click", AdminApp.logout);
      document.getElementById("adminPassword")?.addEventListener("keydown", (e) => {
        if (e.key === "Enter") AdminApp.login();
      });
      document.getElementById("adminUsername")?.addEventListener("keydown", (e) => {
        if (e.key === "Enter") AdminApp.login();
      });

      document.querySelectorAll(".admin-menu__item").forEach((btn) => {
        btn.addEventListener("click", () => AdminApp.switchTab(btn.dataset.adminTab));
      });

      document.getElementById("adminEventForm")?.addEventListener("submit", AdminApp.saveEvent);
      document.getElementById("btnAdminEventReset")?.addEventListener("click", AdminApp.resetEventForm);
      document.getElementById("adminEventModalForm")?.addEventListener("submit", AdminApp.saveEventModal);
      document.getElementById("btnEventModalClose")?.addEventListener("click", AdminApp.closeEventModal);
      document.getElementById("btnEventModalDelete")?.addEventListener("click", AdminApp.deleteEventModal);
      document.getElementById("btnCopyQrLink")?.addEventListener("click", AdminApp.copyQrLink);
      document.getElementById("eventDetailModal")?.addEventListener("click", (e) => {
        if (e.target.id === "eventDetailModal") AdminApp.closeEventModal();
      });

      document.getElementById("adminStatusEventSelect")?.addEventListener("change", AdminApp.loadStatus);
      document.getElementById("adminSignedTableBody")?.addEventListener("click", AdminApp.onSignedTableClick);
      document.getElementById("btnLoadPrint")?.addEventListener("click", AdminApp.loadPrint);
      document.getElementById("btnPrintRegister")?.addEventListener("click", () => window.print());

      if (Api.getAdminToken()) AdminApp.showDashboard();
    },

    async login() {
      const username = document.getElementById("adminUsername")?.value.trim() || "";
      const password = document.getElementById("adminPassword")?.value || "";
      const msgEl = document.getElementById("adminLoginMessage");

      if (!username || !password) {
        UI.setMessage(msgEl, "아이디와 비밀번호를 입력해 주세요.", true);
        return;
      }

      try {
        const data = await UI.withLoading(
          () => Api.call("loginAdmin", { username, password }),
          "확인 중…"
        );
        Api.setAdminToken(data.token);
        UI.setMessage(msgEl, "");
        AdminApp.showDashboard();
      } catch (err) {
        UI.setMessage(msgEl, err.message, true);
      }
    },

    logout() {
      Api.setAdminToken("");
      document.getElementById("adminLoginCard").hidden = false;
      document.getElementById("adminDashboard").hidden = true;
      document.getElementById("adminUsername").value = "";
      document.getElementById("adminPassword").value = "";
    },

    showDashboard() {
      document.getElementById("adminLoginCard").hidden = true;
      document.getElementById("adminDashboard").hidden = false;
      AdminApp.refreshAll();
    },

    async refreshAll() {
      await AdminApp.loadAdminEvents();
      AdminApp.fillEventSelects();
    },

    switchTab(tab) {
      document.querySelectorAll(".admin-menu__item").forEach((b) => {
        b.classList.toggle("is-active", b.dataset.adminTab === tab);
      });
      document.querySelectorAll(".admin-tab-panel").forEach((p) => {
        const active = p.dataset.tab === tab;
        p.classList.toggle("is-active", active);
        p.hidden = !active;
      });
      if (tab === "status") AdminApp.loadStatus();
    },

    async loadAdminEvents() {
      try {
        AdminApp.events = await UI.withLoading(
          () => Api.call("getAdminEvents", {}, true),
          "연수 목록…"
        );
        AdminApp.renderEventList();
      } catch (err) {
        if (err.message.includes("인증") || err.message.includes("로그인")) AdminApp.logout();
        UI.toastMsg(err.message, true);
      }
    },

    renderEventList() {
      const list = document.getElementById("adminEventList");
      if (!list) return;
      list.innerHTML = "";
      if (!AdminApp.events.length) {
        list.innerHTML = '<p class="admin-list-empty muted">등록된 연수가 없습니다.</p>';
        return;
      }
      AdminApp.events.forEach((ev) => {
        const div = document.createElement("div");
        div.className = "admin-list-item";
        div.innerHTML = `
          <div>
            <div class="admin-list-item__title">${escapeHtml(ev.title)}</div>
            <small>코드 ${escapeHtml(ev.eventCode)} · ${escapeHtml(ev.date || "")} · ${escapeHtml(ev.status)}</small>
          </div>
          <span class="status-pill status-pill--${statusClass(ev.status)}">${escapeHtml(ev.status)}</span>
        `;
        div.addEventListener("click", () => AdminApp.openEventModal(ev));
        list.appendChild(div);
      });
    },

    openEventModal(ev) {
      document.getElementById("eventDetailModalTitle").textContent = ev.title || "연수 상세";
      document.getElementById("modalEventId").value = ev.eventId;
      document.getElementById("modalEventCode").value = ev.eventCode || "";
      document.getElementById("modalEventTitle").value = ev.title || "";
      document.getElementById("modalEventDate").value = ev.date || "";
      document.getElementById("modalEventLocation").value = ev.location || "";
      document.getElementById("modalEventDesc").value = ev.description || "";
      document.getElementById("modalEventStatus").value = ev.status || "진행중";
      document.getElementById("modalQrLink").value = buildQrLink(ev.eventCode);
      UI.setMessage(document.getElementById("adminEventModalMessage"), "");
      UI.openModal("eventDetailModal");
    },

    closeEventModal() {
      UI.closeModal("eventDetailModal");
    },

    copyQrLink() {
      const input = document.getElementById("modalQrLink");
      if (!input?.value) return;
      navigator.clipboard.writeText(input.value).then(
        () => UI.toastMsg("QR 링크를 복사했습니다."),
        () => {
          input.select();
          document.execCommand("copy");
          UI.toastMsg("QR 링크를 복사했습니다.");
        }
      );
    },

    resetEventForm() {
      document.getElementById("adminEventForm").reset();
      document.getElementById("adminEventStatus").value = "진행중";
      UI.setMessage(document.getElementById("adminEventMessage"), "");
    },

    async saveEvent(e) {
      e.preventDefault();
      const msgEl = document.getElementById("adminEventMessage");
      const payload = {
        eventCode: document.getElementById("adminEventCode").value.trim(),
        title: document.getElementById("adminEventTitle").value.trim(),
        date: document.getElementById("adminEventDate").value,
        location: document.getElementById("adminEventLocation").value.trim(),
        description: document.getElementById("adminEventDesc").value.trim(),
        status: document.getElementById("adminEventStatus").value,
      };
      if (!payload.eventCode || !payload.title || !payload.date) {
        UI.setMessage(msgEl, "연수 코드, 제목, 날짜는 필수입니다.", true);
        return;
      }
      try {
        await UI.withLoading(() => Api.call("createEvent", payload, true), "등록 중…");
        UI.setMessage(msgEl, "연수가 등록되었습니다.");
        UI.toastMsg("연수가 등록되었습니다.");
        AdminApp.resetEventForm();
        await AdminApp.loadAdminEvents();
        AdminApp.fillEventSelects();
      } catch (err) {
        UI.setMessage(msgEl, err.message, true);
      }
    },

    async saveEventModal(e) {
      e.preventDefault();
      const msgEl = document.getElementById("adminEventModalMessage");
      const payload = {
        eventId: document.getElementById("modalEventId").value,
        eventCode: document.getElementById("modalEventCode").value.trim(),
        title: document.getElementById("modalEventTitle").value.trim(),
        date: document.getElementById("modalEventDate").value,
        location: document.getElementById("modalEventLocation").value.trim(),
        description: document.getElementById("modalEventDesc").value.trim(),
        status: document.getElementById("modalEventStatus").value,
      };
      if (!payload.eventCode || !payload.title || !payload.date) {
        UI.setMessage(msgEl, "연수 코드, 제목, 날짜는 필수입니다.", true);
        return;
      }
      try {
        await UI.withLoading(() => Api.call("updateEvent", payload, true), "저장 중…");
        UI.toastMsg("저장되었습니다.");
        AdminApp.closeEventModal();
        await AdminApp.loadAdminEvents();
        AdminApp.fillEventSelects();
      } catch (err) {
        UI.setMessage(msgEl, err.message, true);
      }
    },

    async deleteEventModal() {
      const eventId = document.getElementById("modalEventId").value;
      const title = document.getElementById("modalEventTitle").value.trim();
      if (!eventId) return;
      if (!confirm(`「${title || "이 연수"}」를 삭제하시겠습니까?\n서명 기록도 함께 삭제됩니다.`)) return;
      try {
        await UI.withLoading(() => Api.call("deleteEvent", { eventId }, true), "삭제 중…");
        UI.toastMsg("삭제되었습니다.");
        AdminApp.closeEventModal();
        await AdminApp.loadAdminEvents();
        AdminApp.fillEventSelects();
      } catch (err) {
        UI.setMessage(document.getElementById("adminEventModalMessage"), err.message, true);
      }
    },

    fillEventSelects() {
      ["adminStatusEventSelect", "adminPrintEventSelect"].forEach((id) => {
        const sel = document.getElementById(id);
        if (!sel) return;
        sel.innerHTML = '<option value="">선택</option>';
        AdminApp.events.forEach((ev) => {
          const o = document.createElement("option");
          o.value = ev.eventId;
          o.textContent = `${ev.title} (${ev.eventCode})`;
          sel.appendChild(o);
        });
      });
    },

    onSignedTableClick(e) {
      const btn = e.target.closest("[data-action='delete-signature']");
      if (!btn) return;
      AdminApp.deleteSignature(btn.dataset.entryId);
    },

    async deleteSignature(entryId) {
      const eventId = document.getElementById("adminStatusEventSelect")?.value;
      if (!eventId || !entryId) return;
      if (!confirm("이 서명을 삭제하시겠습니까?")) return;
      try {
        await UI.withLoading(() => Api.call("deleteSignature", { eventId, entryId }, true), "삭제 중…");
        UI.toastMsg("삭제되었습니다.");
        await AdminApp.loadStatus();
      } catch (err) {
        UI.toastMsg(err.message, true);
      }
    },

    async loadStatus() {
      const eventId = document.getElementById("adminStatusEventSelect")?.value;
      if (!eventId) return;
      try {
        const data = await UI.withLoading(
          () => Api.call("getSignatureList", { eventId }, true),
          "목록 불러오는 중…"
        );
        document.getElementById("adminStatusSummary").hidden = false;
        document.getElementById("statSigned").textContent = data.total;

        const tbody = document.getElementById("adminSignedTableBody");
        tbody.innerHTML = "";
        (data.signatures || []).forEach((r, idx) => {
          const tr = document.createElement("tr");
          tr.innerHTML = `
            <td>${idx + 1}</td>
            <td>${escapeHtml(r.schoolName)}</td>
            <td>${escapeHtml(r.name)}</td>
            <td>${escapeHtml(r.timestamp || "")}</td>
            <td><img class="sig-thumb" src="${r.signatureData}" alt="서명" /></td>
            <td>
              <button type="button" class="icon-btn icon-btn--xs" data-action="delete-signature"
                data-entry-id="${escapeHtml(r.entryId)}" aria-label="삭제">×</button>
            </td>
          `;
          tbody.appendChild(tr);
        });
        document.getElementById("adminSignedCard").hidden = false;
      } catch (err) {
        UI.toastMsg(err.message, true);
      }
    },

    async loadPrint() {
      const eventId = document.getElementById("adminPrintEventSelect")?.value;
      if (!eventId) {
        UI.toastMsg("연수를 선택해 주세요.", true);
        return;
      }
      try {
        const data = await UI.withLoading(
          () => Api.call("getPrintableRegister", { eventId }, true),
          "등록부 생성 중…"
        );
        AdminApp.renderPrintRegister(data);
        document.getElementById("printRegisterArea").hidden = false;
      } catch (err) {
        UI.toastMsg(err.message, true);
      }
    },

    renderPrintRegister(data) {
      const contentParts = [data.title, data.description].filter(Boolean);
      document.getElementById("printTrainingContent").textContent =
        [...new Set(contentParts)].join(", ") || "-";

      const datetimeParts = [formatPrintDatetime(data.date)];
      if (data.location) datetimeParts.push(data.location);
      document.getElementById("printTrainingDatetime").textContent =
        datetimeParts.filter(Boolean).join(" · ") || "-";

      const rows = data.rows || [];
      document.getElementById("printSignatureSummary").textContent = `총 ${rows.length}명`;
      document.getElementById("printAttendeeCount").textContent = `${rows.length} 명`;

      const tbody = document.getElementById("printTableBody");
      tbody.innerHTML = "";
      const half = Math.ceil(rows.length / 2) || 1;
      const leftRows = rows.slice(0, half);
      const rightRows = rows.slice(half);

      for (let i = 0; i < half; i++) {
        const tr = document.createElement("tr");
        tr.innerHTML =
          AdminApp.renderPrintRowCells(leftRows[i]) +
          AdminApp.renderPrintRowCells(rightRows[i]);
        tbody.appendChild(tr);
      }
    },

    renderPrintRowCells(row) {
      if (!row) return "<td></td><td></td><td></td><td></td><td></td>";
      return `
        <td>${row.num}</td>
        <td>${escapeHtml(row.schoolName || "")}</td>
        <td>${escapeHtml(row.name || "")}</td>
        <td class="print-sig-cell">${safeSignatureImg(row.signatureData)}</td>
        <td></td>
      `;
    },
  };

  function statusClass(status) {
    if (status === "진행중") return "active";
    if (status === "마감") return "closed";
    return "archived";
  }

  function switchMainView(view) {
    const staffPanel = document.getElementById("staffPanel");
    const adminPanel = document.getElementById("adminPanel");
    const nextView = view === "admin" ? "admin" : "staff";

    document.querySelectorAll(".main-nav__tab").forEach((t) => {
      t.classList.toggle("is-active", t.dataset.view === nextView);
    });
    document.body.classList.toggle("view-admin", nextView === "admin");
    staffPanel.hidden = nextView !== "staff";
    adminPanel.hidden = nextView !== "admin";
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  document.addEventListener("DOMContentLoaded", () => {
    try {
      document.querySelectorAll(".main-nav__tab").forEach((tab) => {
        tab.addEventListener("click", () => switchMainView(tab.dataset.view || "staff"));
      });
      switchMainView("staff");
      StaffApp.init();
      AdminApp.init();
    } catch (err) {
      console.error("SIGN-ON 초기화 오류:", err);
      UI?.toastMsg?.("페이지 초기화 중 오류가 발생했습니다.", true);
    }
  });
})();
