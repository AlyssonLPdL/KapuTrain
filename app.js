// app.js
let DATA = null;
let session = null;

const RANGES_REPS = ["4-6", "6-8", "8-10", "10-12"];
const RANGES_SEG = ["15-20s", "20-25s", "25-30s", "30-40s"];

const screens = {
  home: document.getElementById("screen-home"),
  workout: document.getElementById("screen-workout"),
  history: document.getElementById("screen-history"),
  progress: document.getElementById("screen-progress"),
};

// ===== HELPERS =====
function escape(s) {
  return String(s ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
}
function getLibExercise(libId) {
  return EXERCISE_LIBRARY.find((e) => e.id === libId) || null;
}
function getRanges(ex) {
  return ex.unidade === "seg" ? RANGES_SEG : RANGES_REPS;
}
function fecharModal(id) {
  document.getElementById(id).classList.remove("active");
}

// ===== SESSÃO (persistência) =====
function persistSession() {
  saveSession(session);
}

// ===== NAVEGAÇÃO =====
function showScreen(name) {
  Object.values(screens).forEach((s) => s.classList.remove("active"));
  screens[name].classList.add("active");
  document.body.classList.toggle("workout-active", name === "workout");
  document.getElementById("bottom-nav").style.display =
    name === "workout" ? "none" : "flex";
  document.querySelectorAll(".nav-btn").forEach((b) => {
    b.classList.toggle("active", b.dataset.screen === name);
  });
  if (name === "history") {
    try {
      renderHistory();
    } catch (e) {
      console.error(e);
    }
  }
  window.scrollTo(0, 0);
}

// ===== INIT =====
async function init() {
  DATA = await loadData();
  renderHome();
  renderHistory();

  const hoje = new Date();
  document.getElementById("hoje-text").textContent = hoje.toLocaleDateString(
    "pt-BR",
    { weekday: "long", day: "numeric", month: "long" },
  );

  // Nav
  document.querySelectorAll(".nav-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const target = btn.dataset.screen;
      showScreen(target);
      if (target === "history") renderHistory();
      if (target === "home") renderHome();
      if (target === "progress") renderProgress(); // <- Adicione esta linha
    });
  });

  // Home
  document
    .getElementById("btn-novo-treino")
    .addEventListener("click", () => abrirModalTreino(null));

  // Workout
  document
    .getElementById("btn-voltar")
    .addEventListener("click", voltarDoTreino);
  document.getElementById("btn-editar").addEventListener("click", () => {
    if (session) abrirModalTreino(session.treinoId);
  });
  document
    .getElementById("btn-finalizar")
    .addEventListener("click", finalizarTreino);
  setupCarouselEvents();

  // Edit modal
  document
    .getElementById("modal-edit-close")
    .addEventListener("click", () => fecharModal("modal-edit"));
  document
    .getElementById("btn-add-ex-lib")
    .addEventListener("click", abrirPicker);
  document
    .getElementById("btn-save-edit")
    .addEventListener("click", salvarTreino);

  // Picker
  document
    .getElementById("modal-picker-close")
    .addEventListener("click", () => {
      pickerState = null;
      fecharModal("modal-picker");
    });
  document
    .getElementById("btn-picker-confirm")
    .addEventListener("click", confirmarPicker);

  // History info
  document
    .getElementById("modal-history-close")
    .addEventListener("click", () => fecharModal("modal-history"));
  document
    .getElementById("modal-info-close")
    .addEventListener("click", () => fecharModal("modal-info"));

  // Timer
  document
    .getElementById("timer-cancel")
    .addEventListener("click", cancelTimer);
  document
    .getElementById("timer-skip-options")
    .addEventListener("click", skipToFinish);
  document
    .getElementById("timer-skip-rest")
    .addEventListener("click", skipToFinish);

  // #5: +10s / -10s no descanso
  document
    .getElementById("timer-plus-10")
    ?.addEventListener("click", () => adjustRestTime(10));
  document
    .getElementById("timer-minus-10")
    ?.addEventListener("click", () => adjustRestTime(-10));
  document.querySelectorAll(".timer-option").forEach((btn) => {
    btn.addEventListener("click", () => chooseRestTime(+btn.dataset.sec));
  });
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && activeTimer) tickTimer();
  });

  // Overlay click-outside
  document.querySelectorAll(".modal-overlay").forEach((ov) => {
    ov.addEventListener("click", (e) => {
      if (e.target === ov) ov.classList.remove("active");
    });
  });

  // #4: aviso ao fechar/recarregar com progresso
  window.addEventListener("beforeunload", (e) => {
    if (
      session &&
      session.exercicios &&
      session.exercicios.some((ex) => ex.series.some((s) => s.feito))
    ) {
      e.preventDefault();
      e.returnValue = "";
    }
  });

  // #4: restaura sessão salva (se o usuário recarregou sem querer)
  const savedSession = loadSession();
  if (savedSession) {
    if (savedSession.treinoId && DATA.treinos[savedSession.treinoId]) {
      session = savedSession;
      showScreen("workout");
      renderWorkout();
    } else {
      clearSession();
    }
  }
}

// ===== HOME =====
function renderHome() {
  const main = document.getElementById("home-list");
  const novoBtn = document.getElementById("btn-novo-treino");
  main.querySelectorAll(".treino-card").forEach((c) => c.remove());
  main.querySelectorAll(".empty").forEach((c) => c.remove());

  const ids = Object.keys(DATA.treinos);
  if (ids.length === 0) {
    const p = document.createElement("p");
    p.className = "empty";
    p.textContent = "Nenhum treino ainda. Crie o primeiro!";
    main.insertBefore(p, novoBtn);
    return;
  }

  ids.forEach((id) => {
    const t = DATA.treinos[id];
    const card = document.createElement("div");
    card.className = "treino-card";
    card.innerHTML = `
      <div class="treino-card-head">
        <h3>${escape(t.nome)}</h3>
        <button class="treino-card-edit" data-treino-id="${id}" aria-label="Editar">✏️</button>
      </div>
      <p>${t.exercicios.length} exercício${t.exercicios.length === 1 ? "" : "s"}</p>
      <span class="treino-card-start">Iniciar →</span>
    `;
    card.querySelector(".treino-card-start").addEventListener("click", (e) => {
      e.stopPropagation();
      iniciarTreino(id);
    });
    card.querySelector(".treino-card-edit").addEventListener("click", (e) => {
      e.stopPropagation();
      abrirModalTreino(id);
    });
    main.insertBefore(card, novoBtn);
  });
}

// ===== INICIAR TREINO =====
function iniciarTreino(treinoId) {
  const t = DATA.treinos[treinoId];
  if (!t) return;
  session = {
    treinoId,
    treinoNome: t.nome,
    exercicios: t.exercicios.map((ex) => {
      const lib = getLibExercise(ex.libId);
      const ranges = getRanges(ex);
      return {
        libId: ex.libId,
        nome: lib?.nome || ex.nome || "Exercício",
        grupo: lib?.grupo || null,
        subgrupo: lib?.subgrupo || null,
        explicacao: lib?.explicacao || "",
        imagem: lib?.imagem || "",
        unidade: ex.unidade || "reps",
        pesoSugerido: ex.pesoSugerido,
        series: Array.from({ length: Math.max(1, ex.series || 3) }, () => ({
          range: ranges[2],
          peso: ex.pesoSugerido ?? 0,
          feito: false,
        })),
      };
    }),
  };
  persistSession(); // #4
  showScreen("workout");
  renderWorkout();
}

// ===== WORKOUT SCREEN =====
function renderWorkout() {
  document.getElementById("workout-title").textContent = session.treinoNome;
  updateProgress();

  const carousel = document.getElementById("carousel");
  carousel.innerHTML = "";
  session.exercicios.forEach((ex, i) => {
    carousel.appendChild(createExerciseCard(ex, i));
  });

  setupCarouselObserver();
  setupSeriesCarouselObserver();
  renderDots();
}

function createExerciseCard(ex, i) {
  const card = document.createElement("div");
  card.className = "exercise-card";
  card.dataset.ex = i;

  const ranges = getRanges(ex);
  const isIso = ex.unidade === "seg";
  const grupoLabel = ex.grupo ? GRUPOS[ex.grupo] || "" : "";
  const equipLabel = ex.subgrupo || "";

  const imgInner = ex.imagem
    ? `<img src="${escape(ex.imagem)}" alt="${escape(ex.nome)}" class="ex-image" loading="lazy">`
    : `<div class="ex-image-placeholder">💪</div>`;

  card.innerHTML = `
    <div class="card-top">
      <span class="ex-counter">${i + 1} / ${session.exercicios.length}</span>
      <div class="card-top-actions">
        <button class="btn-quick" data-action="skip-ex" data-ex="${i}" aria-label="Pular para o próximo exercício" title="Pular exercício">⏭</button>
        <button class="btn-quick btn-quick-done" data-action="done-ex" data-ex="${i}" aria-label="Concluir todas as séries" title="Concluir todas as séries">✓✓</button>
        <div class="series-control">
          <button class="btn-series" data-action="dec" aria-label="Menos séries">−</button>
          <span class="series-label">${ex.series.length}x</span>
          <button class="btn-series" data-action="inc" aria-label="Mais séries">+</button>
        </div>
      </div>
    </div>

    <div class="ex-image-wrap">
      ${imgInner}
      <button class="info-btn" data-ex="${i}" aria-label="Info">ⓘ</button>
    </div>

    <h2 class="ex-name">${escape(ex.nome)}</h2>
    <div class="ex-tags">
      ${grupoLabel ? `<span class="ex-tag">${escape(grupoLabel)}</span>` : ""}
      ${equipLabel ? `<span class="ex-tag equip">${escape(equipLabel)}</span>` : ""}
    </div>

    <div class="series-carousel" data-ex="${i}">
      ${ex.series
        .map(
          (s, si) => `
        <div class="serie-slide" data-serie="${si}">
          <div class="serie-header">
            <span class="serie-title">Série ${si + 1}</span>
            <button class="check-btn ${s.feito ? "checked" : ""}"
                    data-ex="${i}" data-serie="${si}" aria-label="Concluir série">✓</button>
          </div>
          <div class="rep-pills">
            ${ranges
              .map(
                (r) => `
              <button class="rep-pill ${s.range === r ? "active" : ""}"
                      data-ex="${i}" data-serie="${si}" data-range="${r}">${r}</button>
            `,
              )
              .join("")}
          </div>
          ${
            isIso
              ? ""
              : `
            <div class="weight-stepper">
              <button class="weight-btn" data-ex="${i}" data-serie="${si}" data-action="dec">−</button>
              <span class="weight-input-wrap">
                <input type="number" class="weight-value" data-ex="${i}" data-serie="${si}"
                       inputmode="decimal" step="0.5" min="0"
                       value="${s.peso != null ? s.peso : 0}">
                <span class="weight-unit">kg</span>
              </span>
              <button class="weight-btn" data-ex="${i}" data-serie="${si}" data-action="inc">+</button>
            </div>
          `
          }
        </div>
      `,
        )
        .join("")}
    </div>

    <div class="series-dots" data-ex="${i}">
      ${ex.series.map((_, si) => `<span class="series-dot ${si === 0 ? "active" : ""}"></span>`).join("")}
    </div>
  `;

  return card;
}

function setupCarouselEvents() {
  const carousel = document.getElementById("carousel");

  carousel.addEventListener("click", (e) => {
    const infoBtn = e.target.closest(".info-btn");
    if (infoBtn) {
      abrirInfoExercicio(+infoBtn.dataset.ex);
      return;
    }

    // #2: pular exercício
    const skipBtn = e.target.closest('[data-action="skip-ex"]');
    if (skipBtn) {
      scrollToNextExercise(+skipBtn.dataset.ex);
      return;
    }

    // #3: concluir todas as séries do exercício
    const doneBtn = e.target.closest('[data-action="done-ex"]');
    if (doneBtn) {
      completeExercise(+doneBtn.dataset.ex);
      return;
    }

    const check = e.target.closest(".check-btn");
    if (check) {
      const exIdx = +check.dataset.ex;
      const serieIdx = +check.dataset.serie;
      const s = session.exercicios[exIdx].series[serieIdx];
      if (s.feito) {
        s.feito = false;
        check.classList.remove("checked");
        updateProgress();
        persistSession();
      } else if (!activeTimer) {
        startSeriesFlow(exIdx, serieIdx);
      }
      return;
    }

    const pill = e.target.closest(".rep-pill");
    if (pill) {
      const exIdx = +pill.dataset.ex;
      const serieIdx = +pill.dataset.serie;
      session.exercicios[exIdx].series[serieIdx].range = pill.dataset.range;
      pill.parentElement
        .querySelectorAll(".rep-pill")
        .forEach((p) => p.classList.toggle("active", p === pill));
      persistSession();
      return;
    }

    const wBtn = e.target.closest(".weight-btn");
    if (wBtn) {
      const exIdx = +wBtn.dataset.ex;
      const serieIdx = +wBtn.dataset.serie;
      const s = session.exercicios[exIdx].series[serieIdx];
      const cur = s.peso ?? 0;
      const delta = wBtn.dataset.action === "inc" ? 1 : -1;
      s.peso = Math.max(0, cur + delta);
      const input = wBtn.parentElement.querySelector(".weight-value");
      if (input) input.value = s.peso;
      persistSession();
      return;
    }

    const seriesBtn = e.target.closest(".btn-series");
    if (seriesBtn) {
      const card = seriesBtn.closest(".exercise-card");
      const exIdx = +card.dataset.ex;
      const delta = seriesBtn.dataset.action === "inc" ? 1 : -1;
      changeSeriesCount(exIdx, delta, card);
    }
  });

  // #1: digitar peso diretamente
  carousel.addEventListener("input", (e) => {
    const wInput = e.target.closest(".weight-value");
    if (!wInput) return;
    const exIdx = +wInput.dataset.ex;
    const serieIdx = +wInput.dataset.serie;
    const s = session.exercicios[exIdx]?.series?.[serieIdx];
    if (!s) return;
    const raw = wInput.value;
    if (raw === "") s.peso = 0;
    else {
      const v = Number(raw);
      s.peso = isNaN(v) ? 0 : Math.max(0, v);
    }
    persistSession();
  });

  // normaliza o valor ao sair do campo
  carousel.addEventListener("focusout", (e) => {
    const wInput = e.target.closest(".weight-value");
    if (!wInput) return;
    const exIdx = +wInput.dataset.ex;
    const serieIdx = +wInput.dataset.serie;
    const s = session.exercicios[exIdx]?.series?.[serieIdx];
    if (s) wInput.value = s.peso ?? 0;
  });
}

// #2: navega para o próximo exercício
function scrollToNextExercise(idx) {
  const next = document.querySelector(`.exercise-card[data-ex="${idx + 1}"]`);
  if (next) {
    next.scrollIntoView({
      behavior: "smooth",
      inline: "center",
      block: "nearest",
    });
  }
}

// #3: marca todas as séries como feitas (sem timer)
function completeExercise(exIdx) {
  const ex = session.exercicios[exIdx];
  if (!ex) return;
  ex.series.forEach((s) => (s.feito = true));
  const card = document.querySelector(`.exercise-card[data-ex="${exIdx}"]`);
  if (card) {
    card
      .querySelectorAll(".check-btn")
      .forEach((b) => b.classList.add("checked"));
  }
  updateProgress();
  persistSession();
  scrollToNextExercise(exIdx);
}

function changeSeriesCount(exIdx, delta, cardEl) {
  const ex = session.exercicios[exIdx];
  const newLen = Math.max(1, ex.series.length + delta);
  if (newLen === ex.series.length) return;

  const ranges = getRanges(ex);
  const defaultRange = ranges[2];

  if (newLen > ex.series.length) {
    while (ex.series.length < newLen) {
      ex.series.push({
        range: defaultRange,
        peso: ex.pesoSugerido ?? 0,
        feito: false,
      });
    }
  } else {
    ex.series.length = newLen;
  }

  cardEl.replaceWith(createExerciseCard(ex, exIdx));
  setupCarouselObserver();
  setupSeriesCarouselObserver();
  updateProgress();
  persistSession();
}

function updateProgress() {
  const total = session.exercicios.length;
  const done = session.exercicios.filter((ex) =>
    ex.series.some((s) => s.feito),
  ).length;
  document.getElementById("workout-progress").textContent =
    `${done} de ${total} feitos`;
}

function renderDots() {
  const dots = document.getElementById("dots");
  dots.innerHTML = session.exercicios
    .map((_, i) => `<span class="dot ${i === 0 ? "active" : ""}"></span>`)
    .join("");
}

let carouselObserver = null;
function setupCarouselObserver() {
  const carousel = document.getElementById("carousel");
  if (carouselObserver) carouselObserver.disconnect();
  carouselObserver = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting && entry.intersectionRatio > 0.6) {
          const idx = +entry.target.dataset.ex;
          document
            .querySelectorAll(".dot")
            .forEach((d, i) => d.classList.toggle("active", i === idx));
        }
      });
    },
    { root: carousel, threshold: 0.6 },
  );
  carousel
    .querySelectorAll(".exercise-card")
    .forEach((c) => carouselObserver.observe(c));
}

function setupSeriesCarouselObserver() {
  document.querySelectorAll(".series-carousel").forEach((carousel) => {
    const exIdx = +carousel.dataset.ex;
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting && entry.intersectionRatio > 0.6) {
            const si = +entry.target.dataset.serie;
            document
              .querySelectorAll(`.series-dots[data-ex="${exIdx}"] .series-dot`)
              .forEach((d, i) => d.classList.toggle("active", i === si));
          }
        });
      },
      { root: carousel, threshold: 0.6 },
    );
    carousel
      .querySelectorAll(".serie-slide")
      .forEach((s) => observer.observe(s));
  });
}

// ===== FINALIZAR =====
async function finalizarTreino() {
  abortTimer();
  const algum = session.exercicios.some((ex) => ex.series.some((s) => s.feito));
  if (!algum) {
    alert("Marque pelo menos uma série antes de finalizar.");
    return;
  }
  if (!confirm("Finalizar este treino e salvar no histórico?")) return;

  const registro = {
    data: new Date().toISOString(),
    treinoId: session.treinoId,
    treinoNome: session.treinoNome,
    exercicios: session.exercicios,
    concluido: true,
  };
  DATA = await appendHistorico(registro);
  session = null;
  clearSession(); // #4
  renderHome();
  renderHistory();
  showScreen("home");
}

function voltarDoTreino() {
  const algo = session.exercicios.some((ex) => ex.series.some((s) => s.feito));
  if (algo && !confirm("Sair sem finalizar? As marcações serão perdidas."))
    return;
  abortTimer();
  session = null;
  clearSession(); // #4
  showScreen("home");
}

// ===== HISTÓRICO =====
function renderHistory() {
  if (!DATA) {
    setTimeout(renderHistory, 100);
    return;
  }
  const list = document.getElementById("history-list");
  const sub = document.getElementById("history-sub");
  if (!list || !sub) {
    setTimeout(renderHistory, 100);
    return;
  }

  list.innerHTML = "";
  const hist = Array.isArray(DATA.historico) ? DATA.historico : [];
  const total = hist.length;
  sub.textContent =
    total === 0
      ? "Nenhum treino ainda"
      : `${total} treino${total > 1 ? "s" : ""} registrado${total > 1 ? "s" : ""}`;

  if (total === 0) {
    list.innerHTML =
      '<p class="empty">Seus treinos finalizados aparecerão aqui.</p>';
    return;
  }

  hist.forEach((reg, idx) => {
    const d = new Date(reg.data);
    const dataFmt =
      d.toLocaleDateString("pt-BR", { day: "2-digit", month: "short" }) +
      " · " +
      d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
    const exs = Array.isArray(reg.exercicios) ? reg.exercicios : [];
    const feitos = exs.filter(
      (ex) => Array.isArray(ex.series) && ex.series.some((s) => s.feito),
    ).length;

    const card = document.createElement("button");
    card.className = "hist-card";
    card.innerHTML = `
      <div class="hist-top">
        <span class="hist-treino">${escape(reg.treinoNome || "Treino")}</span>
        <span class="hist-date">${dataFmt}</span>
      </div>
      <p class="hist-summary">${feitos} de ${exs.length} exercícios concluídos</p>
    `;
    card.onclick = () => abrirDetalheHistorico(idx);
    list.appendChild(card);
  });
}

// ===== PROGRESSO E ESTATÍSTICAS =====

// Função para extrair o número médio de um range (ex: "8-10" -> 9, "10" -> 10)
function parseReps(range) {
  if (!range) return 0;
  if (range.includes("-")) {
    const [min, max] = range.replace(/[^0-9-]/g, "").split("-").map(Number);
    return (min + max) / 2;
  }
  return Number(range.replace(/[^0-9]/g, "")) || 0;
}

function renderProgress() {
  const main = document.getElementById("progress-list");
  if (!DATA || !DATA.historico || DATA.historico.length === 0) {
    main.innerHTML = '<p class="empty">Finalize alguns treinos para ver suas estatísticas aqui.</p>';
    return;
  }

  const hist = DATA.historico; // Mais recente primeiro
  let totalVolume = 0;
  let totalSeriesFeitas = 0;
  let totalSeriesPuladas = 0;
  const prs = {};
  const skipCount = {};

  // Analisar cada treino no histórico
  hist.forEach((reg) => {
    const exs = Array.isArray(reg.exercicios) ? reg.exercicios : [];
    exs.forEach((ex) => {
      const isIso = ex.unidade === "seg";
      let exFeitas = 0;
      let exPuladas = 0;

      (ex.series || []).forEach((s) => {
        if (s.feito) {
          exFeitas++;
          totalSeriesFeitas++;
          
          // Calcular volume apenas para exercícios com peso
          if (!isIso && s.peso > 0) {
            const reps = parseReps(s.range);
            totalVolume += (s.peso * reps);
          }

          // Verificar Recorde Pessoal (PR)
          if (!isIso && s.peso > 0) {
            const nomeEx = ex.nome || "Exercício Desconhecido";
            if (!prs[nomeEx] || s.peso > prs[nomeEx]) {
              prs[nomeEx] = s.peso;
            }
          }
        } else {
          exPuladas++;
          totalSeriesPuladas++;
        }
      });

      // Contar exercícios parcialmente ou totalmente pulados
      if (exPuladas > 0) {
        const nomeEx = ex.nome || "Exercício Desconhecido";
        skipCount[nomeEx] = (skipCount[nomeEx] || 0) + 1;
      }
    });
  });

  // Formatar Volume (ex: 1.500 kg)
  const volFormatted = totalVolume > 1000 
    ? (totalVolume / 1000).toFixed(1) + "t" 
    : Math.round(totalVolume) + "kg";

  // Descobrir exercício mais pulado
  let mostSkipped = null;
  let maxSkips = 0;
  Object.entries(skipCount).forEach(([nome, qtd]) => {
    if (qtd > maxSkips) {
      maxSkips = qtd;
      mostSkipped = nome;
    }
  });

  // Preparar Top 3 PRs (Recordes)
  const topPRs = Object.entries(prs)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3);

  // Calcular frequência das últimas 4 semanas
  const now = new Date();
  const weeklyData = [0, 0, 0, 0]; // 3 semanas atrás até a atual (index 3)
  hist.forEach((reg) => {
    const d = new Date(reg.data);
    const diffTime = Math.abs(now - d);
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    const weekIdx = 3 - Math.floor(diffDays / 7);
    
    if (weekIdx >= 0 && weekIdx <= 3) {
      weeklyData[weekIdx]++;
    }
  });

  const maxWeekly = Math.max(...weeklyData, 1); // Evitar divisão por zero
  const weekLabels = ["-3 sem", "-2 sem", "-1 sem", "Atual"];

  // Montar o HTML
  main.innerHTML = `
    <div class="stats-grid">
      <div class="stat-card">
        <span class="stat-value">${hist.length}</span>
        <span class="stat-label">Treinos Feitos</span>
      </div>
      <div class="stat-card">
        <span class="stat-value">${volFormatted}</span>
        <span class="stat-label">Volume Total</span>
      </div>
      <div class="stat-card">
        <span class="stat-value">${totalSeriesFeitas}</span>
        <span class="stat-label">Séries Concluídas</span>
      </div>
      <div class="stat-card">
        <span class="stat-value">${totalSeriesPuladas}</span>
        <span class="stat-label">Séries Puladas</span>
      </div>
    </div>

    <div class="progress-section">
      <h3>🔥 Frequência Recente</h3>
      <div class="chart-bars">
        ${weeklyData.map((count, i) => {
          const height = (count / maxWeekly) * 100;
          return `
            <div class="chart-col">
              <span class="chart-value">${count}</span>
              <div class="chart-bar ${i === 3 ? 'active' : ''}" style="height: ${height}%"></div>
              <span class="chart-label">${weekLabels[i]}</span>
            </div>
          `;
        }).join("")}
      </div>
    </div>

    <div class="progress-section">
      <h3>🏆 Top Recordes (PRs)</h3>
      ${topPRs.length > 0 ? `
        <div class="pr-list">
          ${topPRs.map(([nome, peso]) => `
            <div class="pr-row">
              <span class="pr-name">${escape(nome)}</span>
              <span class="pr-weight">${peso} kg</span>
            </div>
          `).join("")}
        </div>
      ` : '<p class="empty-mini">Nenhum peso registrado ainda.</p>'}
    </div>

    ${mostSkipped ? `
    <div class="progress-section">
      <h3>⚠️ Mais Pulado</h3>
      <div class="pr-row" style="background: rgba(239, 68, 68, 0.1); border: 1px solid rgba(239, 68, 68, 0.2);">
        <span class="pr-name">${escape(mostSkipped)}</span>
        <span class="pr-weight" style="color: #ef4444;">${maxSkips}x pulado</span>
      </div>
    </div>
    ` : ""}
  `;
}

function abrirDetalheHistorico(idx) {
  const reg = (DATA.historico || [])[idx];
  if (!reg) return;
  const d = new Date(reg.data);
  document.getElementById("modal-history-title").textContent =
    reg.treinoNome || "Treino";
  const exs = Array.isArray(reg.exercicios) ? reg.exercicios : [];
  document.getElementById("modal-history-body").innerHTML = `
    <p style="color:var(--text-muted);font-size:.85rem;margin:0 0 12px;">
      ${d.toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" })} às
      ${d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}
    </p>
    ${exs
      .map((ex) => {
        const series = Array.isArray(ex.series) ? ex.series : [];
        const feitas = series.filter((s) => s.feito);
        if (feitas.length === 0) return "";
        const isIso = ex.unidade === "seg";
        return `
        <div class="hist-detail-ex">
          <strong>${escape(ex.nome || "Exercício")}</strong>
          ${feitas
            .map((s, i) => {
              const range = s.range || (s.reps != null ? `${s.reps}` : "-");
              const peso = !isIso && s.peso != null ? ` · ${s.peso}kg` : "";
              return `<div class="serie-line">Série ${i + 1}: ${range}${peso}</div>`;
            })
            .join("")}
        </div>
      `;
      })
      .join("")}
  `;
  document.getElementById("modal-history").classList.add("active");
}

// ===== INFO EXERCÍCIO =====
function mostrarInfo(ex) {
  document.getElementById("modal-info-title").textContent = ex.nome;
  const grupoLabel = ex.grupo ? GRUPOS[ex.grupo] || "" : "";
  const equip = ex.subgrupo || "";
  document.getElementById("modal-info-body").innerHTML = `
    ${ex.imagem ? `<img src="${escape(ex.imagem)}" alt="${escape(ex.nome)}" style="width:100%;border-radius:12px;margin-bottom:14px;display:block;">` : ""}
    <div class="info-tags">
      ${grupoLabel ? `<span class="tag">${escape(grupoLabel)}</span>` : ""}
      ${equip ? `<span class="tag equip">${escape(equip)}</span>` : ""}
    </div>
    ${ex.explicacao ? `<p class="info-desc">${escape(ex.explicacao)}</p>` : '<p class="empty-mini">Sem descrição na biblioteca.</p>'}
  `;
  document.getElementById("modal-info").classList.add("active");
}
function abrirInfoExercicio(exIdx) {
  const ex = session.exercicios[exIdx];
  if (ex) mostrarInfo(ex);
}
function abrirInfoLib(libId) {
  const lib = getLibExercise(libId);
  if (lib) mostrarInfo(lib);
}

// ===== MODAL EDITAR/CRIAR TREINO =====
let editTreinoDraft = null;

function abrirModalTreino(treinoId) {
  const isNovo = !treinoId;
  const t = isNovo ? null : DATA.treinos[treinoId];
  editTreinoDraft = {
    id: treinoId || null,
    nome: t ? t.nome : "",
    exercicios: t ? JSON.parse(JSON.stringify(t.exercicios)) : [],
  };
  document.getElementById("modal-edit-title").textContent = isNovo
    ? "Novo treino"
    : "Editar treino";
  renderTreinoBody();
  document.getElementById("modal-edit").classList.add("active");
}

function renderTreinoBody() {
  const body = document.getElementById("modal-edit-body");

  const header = `
    <div class="edit-name-wrap">
      <label>Nome do treino</label>
      <input type="text" id="edit-treino-nome" value="${escape(editTreinoDraft.nome)}" placeholder="Ex: Treino de Peito">
    </div>
  `;

  if (editTreinoDraft.exercicios.length === 0) {
    body.innerHTML =
      header +
      `<p class="empty-mini">Nenhum exercício ainda.<br>Toque em "+ Adicionar exercício" pra escolher da biblioteca.</p>`;
  } else {
    body.innerHTML =
      header +
      `
      <div class="edit-ex-list" id="edit-ex-list">
        ${editTreinoDraft.exercicios.map((ex, i) => renderEditExRow(ex, i)).join("")}
      </div>
    `;

    enableDragReorder(document.getElementById("edit-ex-list"), () => {
      const rows = [...document.querySelectorAll("#edit-ex-list [data-idx]")];
      editTreinoDraft.exercicios = rows.map(
        (r) => editTreinoDraft.exercicios[+r.dataset.idx],
      );
      renderTreinoBody();
    });

    document.querySelectorAll("#edit-ex-list .edit-ex-row").forEach((row) => {
      const idx = +row.dataset.idx;
      row.querySelector(".ex-series").oninput = (e) => {
        editTreinoDraft.exercicios[idx].series = Math.max(
          1,
          +e.target.value || 1,
        );
      };
      row.querySelector(".ex-peso").oninput = (e) => {
        editTreinoDraft.exercicios[idx].pesoSugerido =
          e.target.value === "" ? null : Number(e.target.value);
      };
      row.querySelector(".btn-remove").onclick = () => {
        editTreinoDraft.exercicios.splice(idx, 1);
        renderTreinoBody();
      };
    });
  }

  document.getElementById("edit-treino-nome").oninput = (e) =>
    (editTreinoDraft.nome = e.target.value);
}

function renderEditExRow(ex, i) {
  const lib = getLibExercise(ex.libId);
  const nome = lib?.nome || ex.nome || "(exercício removido)";
  const grupoLabel = lib ? GRUPOS[lib.grupo] || "" : "";
  const equip = lib?.subgrupo || "";
  return `
    <div class="edit-ex-row" data-idx="${i}">
      <button class="drag-handle" aria-label="Arrastar">⠿</button>
      <div class="edit-ex-main">
        <strong>${escape(nome)}</strong>
        <span class="edit-ex-meta">${escape(grupoLabel)}${equip ? " · " + escape(equip) : ""}</span>
        <div class="edit-ex-fields">
          <label>Séries <input type="number" min="1" class="ex-series" value="${ex.series}"></label>
          <label>Peso (kg) <input type="number" step="0.5" min="0" class="ex-peso" value="${ex.pesoSugerido ?? ""}" placeholder="—"></label>
        </div>
      </div>
      <button class="btn-remove" aria-label="Remover">×</button>
    </div>
  `;
}

// Drag reorder com Pointer Events — o item segue o dedo, os outros deslizam
function enableDragReorder(listEl, onEnd) {
  let dragEl = null;
  let pointerId = null;
  let startY = 0;
  let dy = 0;
  let initialOrder = [];
  let initialTops = [];
  let dragHeight = 0;
  let gap = 0;
  let dragOriginalIdx = -1;
  let targetIdx = -1;

  const getRows = () => [...listEl.querySelectorAll("[data-idx]")];

  const onDown = (e) => {
    if (dragEl) return;
    const handle = e.target.closest(".drag-handle");
    if (!handle || !listEl.contains(handle)) return;
    const row = handle.closest("[data-idx]");
    if (!row) return;

    dragEl = row;
    pointerId = e.pointerId;
    startY = e.clientY;
    dy = 0;

    initialOrder = getRows();
    const rects = initialOrder.map((r) => r.getBoundingClientRect());
    initialTops = rects.map((r) => r.top);
    dragOriginalIdx = initialOrder.indexOf(dragEl);
    dragHeight = rects[dragOriginalIdx].height;
    gap =
      rects.length > 1
        ? Math.max(0, rects[1].top - rects[0].top - rects[0].height)
        : 0;
    targetIdx = dragOriginalIdx;

    dragEl.style.transition = "none";
    dragEl.style.zIndex = "10";
    dragEl.style.position = "relative";
    dragEl.style.willChange = "transform";
    dragEl.classList.add("dragging");

    initialOrder.forEach((r) => {
      if (r === dragEl) return;
      r.style.transition = "transform 220ms cubic-bezier(.2,.7,.2,1)";
      r.style.willChange = "transform";
    });

    try {
      listEl.setPointerCapture(e.pointerId);
    } catch {}
    e.preventDefault();
  };

  const onMove = (e) => {
    if (!dragEl || e.pointerId !== pointerId) return;
    e.preventDefault();

    dy = e.clientY - startY;
    dragEl.style.transform = `translateY(${dy}px) scale(1.02)`;

    const dragCenter = initialTops[dragOriginalIdx] + dragHeight / 2 + dy;

    let newTarget = 0;
    for (let i = 0; i < initialOrder.length; i++) {
      if (initialOrder[i] === dragEl) continue;
      const slotCenter = initialTops[i] + dragHeight / 2;
      if (dragCenter < slotCenter) break;
      newTarget++;
    }

    if (newTarget === targetIdx) return;
    targetIdx = newTarget;

    const shift = dragHeight + gap;
    initialOrder.forEach((row, idx) => {
      if (row === dragEl) return;
      const otherIdx = idx < dragOriginalIdx ? idx : idx - 1;
      const finalIdx = otherIdx >= targetIdx ? otherIdx + 1 : otherIdx;
      const delta = (finalIdx - idx) * shift;
      row.style.transform = delta === 0 ? "" : `translateY(${delta}px)`;
    });
  };

  const finishDrag = () => {
    if (!dragEl) return;

    const others = initialOrder.filter((r) => r !== dragEl);
    const finalOrder = [
      ...others.slice(0, targetIdx),
      dragEl,
      ...others.slice(targetIdx),
    ];

    initialOrder.forEach((r) => {
      r.style.transition = "";
      r.style.transform = "";
      r.style.willChange = "";
    });
    dragEl.style.transform = "";
    dragEl.style.zIndex = "";
    dragEl.style.position = "";
    dragEl.style.willChange = "";
    dragEl.classList.remove("dragging");

    finalOrder.forEach((r) => listEl.appendChild(r));

    dragEl = null;
    pointerId = null;
    targetIdx = -1;
    dragOriginalIdx = -1;

    onEnd && onEnd();
  };

  listEl.addEventListener("pointerdown", onDown);
  listEl.addEventListener("pointermove", onMove);
  listEl.addEventListener("pointerup", finishDrag);
  listEl.addEventListener("pointercancel", finishDrag);
}

// ===== PICKER (biblioteca) =====
let pickerState = null;

function abrirPicker() {
  if (!editTreinoDraft) return;
  const base = editTreinoDraft.exercicios.map((e) => e.libId);
  pickerState = { grupoAtivo: "todos", busca: "", selecionados: [...base] };

  const s = document.getElementById("picker-search");
  s.value = "";
  s.oninput = () => {
    pickerState.busca = s.value;
    renderPickerList();
  };

  renderPickerTabs();
  renderPickerList();
  document.getElementById("modal-picker").classList.add("active");
}

function renderPickerTabs() {
  const tabs = document.getElementById("picker-tabs");
  const groups = [["todos", "Todos"], ...Object.entries(GRUPOS)];
  tabs.innerHTML = groups
    .map(
      ([id, label]) => `
    <button class="picker-tab ${pickerState.grupoAtivo === id ? "active" : ""}" data-grupo="${id}">${escape(label)}</button>
  `,
    )
    .join("");
  tabs.querySelectorAll(".picker-tab").forEach((b) => {
    b.onclick = () => {
      pickerState.grupoAtivo = b.dataset.grupo;
      renderPickerTabs();
      renderPickerList();
    };
  });
}

function renderPickerList() {
  const list = document.getElementById("picker-list");
  const busca = pickerState.busca.trim().toLowerCase();
  const items = EXERCISE_LIBRARY.filter((e) => {
    if (
      pickerState.grupoAtivo !== "todos" &&
      e.grupo !== pickerState.grupoAtivo
    )
      return false;
    if (busca && !e.nome.toLowerCase().includes(busca)) return false;
    return true;
  });

  if (items.length === 0) {
    list.innerHTML = '<p class="empty-mini">Nada encontrado.</p>';
    updatePickerCount();
    return;
  }

  list.innerHTML = items
    .map((e) => {
      const sel = pickerState.selecionados.includes(e.id);
      const thumb = e.imagem
        ? `<img src="${escape(e.imagem)}" alt="" loading="lazy">`
        : `<span class="pick-thumb-emoji">💪</span>`;
      return `
      <div class="pick-row ${sel ? "selected" : ""}" data-lib="${e.id}">
        <button class="pick-main" data-lib="${e.id}">
          <span class="pick-thumb">${thumb}</span>
          <span class="pick-info">
            <span class="pick-nome">${escape(e.nome)}</span>
            <span class="pick-meta">${escape(GRUPOS[e.grupo] || "")} · ${escape(e.subgrupo || "")}</span>
          </span>
          <span class="pick-check">${sel ? "✓" : ""}</span>
        </button>
        <button class="pick-info-btn" data-info="${e.id}" aria-label="Info">ⓘ</button>
      </div>
    `;
    })
    .join("");

  list.querySelectorAll(".pick-main").forEach((btn) => {
    btn.onclick = () => {
      const id = btn.dataset.lib;
      const row = btn.closest(".pick-row");
      const idx = pickerState.selecionados.indexOf(id);
      if (idx >= 0) {
        pickerState.selecionados.splice(idx, 1);
        row.classList.remove("selected");
        row.querySelector(".pick-check").textContent = "";
      } else {
        pickerState.selecionados.push(id);
        row.classList.add("selected");
        row.querySelector(".pick-check").textContent = "✓";
      }
      updatePickerCount();
    };
  });
  list.querySelectorAll(".pick-info-btn").forEach((btn) => {
    btn.onclick = (e) => {
      e.stopPropagation();
      abrirInfoLib(btn.dataset.info);
    };
  });

  updatePickerCount();
}

function updatePickerCount() {
  const el = document.getElementById("picker-count");
  if (el && pickerState)
    el.textContent = `${pickerState.selecionados.length} selecionado(s)`;
}

function confirmarPicker() {
  if (!pickerState || !editTreinoDraft) return;
  const sel = pickerState.selecionados;
  const existing = editTreinoDraft.exercicios;
  const newList = [];
  const added = new Set();

  existing.forEach((ex) => {
    if (sel.includes(ex.libId) && !added.has(ex.libId)) {
      newList.push(ex);
      added.add(ex.libId);
    }
  });

  sel.forEach((libId) => {
    if (!added.has(libId)) {
      const lib = getLibExercise(libId);
      newList.push({
        libId,
        nome: lib?.nome || "",
        series: 3,
        pesoSugerido: null,
        unidade: "reps",
      });
      added.add(libId);
    }
  });

  editTreinoDraft.exercicios = newList;
  pickerState = null;
  fecharModal("modal-picker");
  renderTreinoBody();
}

// ===== SALVAR TREINO =====
async function salvarTreino() {
  const nome = (editTreinoDraft.nome || "").trim();
  if (!nome) {
    alert("Dê um nome ao treino.");
    return;
  }
  if (editTreinoDraft.exercicios.length === 0) {
    alert("Adicione pelo menos um exercício.");
    return;
  }

  const exercicios = editTreinoDraft.exercicios.map((ex) => {
    const lib = getLibExercise(ex.libId);
    return {
      libId: ex.libId,
      nome: lib?.nome || ex.nome || "",
      series: Math.max(1, +ex.series || 3),
      pesoSugerido: ex.pesoSugerido ?? null,
      unidade: ex.unidade || "reps",
    };
  });

  let idFinal = editTreinoDraft.id;
  const isEditingCurrent = session && session.treinoId === idFinal;

  if (idFinal) {
    DATA.treinos[idFinal] = { nome, exercicios };
  } else {
    idFinal = genId("treino");
    DATA.treinos[idFinal] = { nome, exercicios };
  }

  await saveData(DATA);
  fecharModal("modal-edit");
  editTreinoDraft = null;

  if (isEditingCurrent) iniciarTreino(idFinal);
  renderHome();
}

// ===== TIMER (série + descanso) =====
let activeTimer = null;

function startSeriesFlow(exIdx, serieIdx) {
  if (activeTimer || !session) return;
  activeTimer = {
    exIdx,
    serieIdx,
    stage: "prep",
    endAt: Date.now() + 10000,
    interval: null,
  };
  document.getElementById("timer-overlay").classList.add("active");
  renderTimerStage();
  activeTimer.interval = setInterval(tickTimer, 250);
}

function tickTimer() {
  if (!activeTimer) return;
  const remaining = Math.max(0, activeTimer.endAt - Date.now());
  if (activeTimer.stage === "prep") {
    const el = document.getElementById("timer-prep-num");
    if (el) el.textContent = Math.ceil(remaining / 1000);
    if (remaining <= 0) {
      activeTimer.stage = "options";
      renderTimerStage();
    }
  } else if (activeTimer.stage === "rest") {
    const el = document.getElementById("timer-rest-num");
    if (el) el.textContent = formatTimer(Math.ceil(remaining / 1000));
    if (remaining <= 0) finishSeriesFlow(true);
  }
}

function renderTimerStage() {
  if (!activeTimer) return;
  const prep = document.getElementById("timer-stage-prep");
  const options = document.getElementById("timer-stage-options");
  const rest = document.getElementById("timer-stage-rest");
  prep.style.display = options.style.display = rest.style.display = "none";

  if (activeTimer.stage === "prep") {
    prep.style.display = "";
    document.getElementById("timer-prep-num").textContent = Math.ceil(
      Math.max(0, activeTimer.endAt - Date.now()) / 1000,
    );
  } else if (activeTimer.stage === "options") {
    options.style.display = "";
  } else if (activeTimer.stage === "rest") {
    rest.style.display = "";
    document.getElementById("timer-rest-num").textContent = formatTimer(
      Math.ceil(Math.max(0, activeTimer.endAt - Date.now()) / 1000),
    );
  }
}

function chooseRestTime(sec) {
  if (!activeTimer) return;
  activeTimer.stage = "rest";
  activeTimer.endAt = Date.now() + sec * 1000;
  renderTimerStage();
}

// #5: ajuste de ±10s durante o descanso
function adjustRestTime(deltaSec) {
  if (!activeTimer || activeTimer.stage !== "rest") return;
  activeTimer.endAt = Math.max(Date.now(), activeTimer.endAt + deltaSec * 1000);
  tickTimer();
}

function skipToFinish() {
  if (activeTimer) finishSeriesFlow(true);
}
function cancelTimer() {
  finishSeriesFlow(false);
}

function abortTimer() {
  if (!activeTimer) return;
  clearInterval(activeTimer.interval);
  activeTimer = null;
  document.getElementById("timer-overlay").classList.remove("active");
}

function finishSeriesFlow(validate) {
  if (!activeTimer) return;
  clearInterval(activeTimer.interval);
  const { exIdx, serieIdx } = activeTimer;
  activeTimer = null;
  document.getElementById("timer-overlay").classList.remove("active");
  if (!validate || !session) return;

  const s = session.exercicios[exIdx]?.series[serieIdx];
  if (!s) return;
  s.feito = true;
  const check = document.querySelector(
    `.check-btn[data-ex="${exIdx}"][data-serie="${serieIdx}"]`,
  );
  if (check) check.classList.add("checked");
  updateProgress();
  persistSession(); // #4

  const ex = session.exercicios[exIdx];
  if (ex && serieIdx + 1 < ex.series.length) {
    setTimeout(() => {
      const slide = document.querySelector(
        `.series-carousel[data-ex="${exIdx}"] [data-serie="${serieIdx + 1}"]`,
      );
      if (slide)
        slide.scrollIntoView({
          behavior: "smooth",
          inline: "center",
          block: "nearest",
        });
    }, 150);
  }
}

function formatTimer(sec) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

// ===== BOOT =====
document.addEventListener("DOMContentLoaded", init);
