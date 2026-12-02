// 画面表示の更新やタブ切り替えを担当するモジュール
const UIManager = {

  // アプリ全体の画面を最新データで描き直す
  renderAll: function(data, progress, message, chartSummary, chartMode) {
    // 1. ヘッダーのコース名を更新
    const headerEl = document.getElementById('header-course-name');
    headerEl.textContent = progress.courseName;

    // 2. 励ましメッセージを更新
    const msgEl = document.getElementById('encouragement-msg');
    msgEl.textContent = message;

    // 選択中コースの履歴・累計歩数・スタート開始距離を取得
    const cStats = StorageManager.getCourseStats(data.currentCourseId, data);

    // 3. 現在の到達地点（街の名前・距離・歩数）を更新
    const lp = progress.latestPoint;
    document.getElementById('latest-point-name').textContent = lp.name;
    document.getElementById('total-km').textContent = progress.currentKm + ' km';
    const stepsStr = cStats.totalSteps.toLocaleString() + ' 歩';
    document.getElementById('total-steps').textContent = stepsStr;

    // 4. 名所と特産品を更新
    document.getElementById('latest-spot').textContent = lp.spot;
    document.getElementById('latest-specialty').textContent = lp.specialty;

    // 5. 地域の話題がある場合は表示し、空白なら非表示にする
    const topicRow = document.getElementById('latest-topic-row');
    const topicSpan = document.getElementById('latest-topic');
    if (topicRow && topicSpan) {
      if (lp.topic && lp.topic.trim() !== '') {
        topicSpan.textContent = lp.topic;
        topicRow.style.display = 'block';
      } else {
        topicSpan.textContent = '';
        topicRow.style.display = 'none';
      }
    }

    // 6. 期間別の歩数グラフと切り替えボタンを描画
    const mode = chartMode || 'day';
    this.updateChartButtons(mode);
    this.renderChart(chartSummary, mode);

    // 7. コース通過チェックリストを描画
    const reachedMap = WalkLogic.calcPointReachedDates(
      data.currentCourseId,
      cStats.history,
      data.strideCm,
      cStats.startKm
    );
    this.renderPointList(data.currentCourseId, progress.currentKm, reachedMap);

    // 8. 設定画面の選択状態（コース・身長・自動計算歩幅・スタート地点）を反映
    document.getElementById('select-course').value = data.currentCourseId;
    const heightInput = document.getElementById('input-height');
    if (heightInput) {
      heightInput.value = data.heightCm || 160;
      this.updateStridePreview();
    }
    this.updateWarpOptions(data.currentCourseId, cStats.startKm);
  },

  // 身長入力値から自動計算された歩幅（cm）を画面に反映する
  updateStridePreview: function() {
    const heightInput = document.getElementById('input-height');
    const strideDisp = document.getElementById('calc-stride-display');
    if (!heightInput || !strideDisp) {
      return 72;
    }
    const hVal = Number(heightInput.value);
    if (!hVal || hVal <= 0) {
      strideDisp.textContent = '---';
      return 0;
    }
    const calcStride = Math.round(hVal * 0.45);
    strideDisp.textContent = String(calcStride);
    return calcStride;
  },

  // グラフ期間切替ボタンの見た目とタイトルを更新する
  updateChartButtons: function(mode) {
    const titleEl = document.getElementById('chart-title');
    if (titleEl) {
      if (mode === 'week') {
        titleEl.textContent = '歩数グラフ（週別・直近7週）';
      } else if (mode === 'month') {
        titleEl.textContent = '歩数グラフ（月別・直近6ヶ月）';
      } else if (mode === 'half') {
        titleEl.textContent = '歩数グラフ（半年別推移）';
      } else {
        titleEl.textContent = '歩数グラフ（日別・直近7日）';
      }
    }

    const btns = document.querySelectorAll('.chart-mode-btn');
    for (let i = 0; i < btns.length; i++) {
      const btn = btns.item(i);
      const bMode = btn.getAttribute('data-mode');
      if (bMode === mode) {
        btn.style.background = '#2e6f40';
        btn.style.color = '#ffffff';
        btn.style.borderColor = '#2e6f40';
      } else {
        btn.style.background = '#ffffff';
        btn.style.color = '#333333';
        btn.style.borderColor = '#cccccc';
      }
    }
  },

  // 期間別の歩数グラフを描画する
  renderChart: function(summaryList, mode) {
    const container = document.getElementById('step-chart');
    container.innerHTML = '';

    if (!summaryList || summaryList.length === 0) {
      container.innerHTML = '<p class="empty-text">まだ記録がありません</p>';
      return;
    }

    let baseMax = 10000;
    if (mode === 'week') {
      baseMax = 50000;
    } else if (mode === 'month') {
      baseMax = 200000;
    } else if (mode === 'half') {
      baseMax = 1000000;
    }

    let maxSteps = baseMax;
    for (let i = 0; i < summaryList.length; i++) {
      const item = summaryList.at(i);
      if (item && item.steps > maxSteps) {
        maxSteps = item.steps;
      }
    }

    for (let i = 0; i < summaryList.length; i++) {
      const item = summaryList.at(i);
      if (!item) {
        continue;
      }
      const barHeight = Math.max(4, Math.round((item.steps / maxSteps) * 100));
      const labelText = item.label || item.date.slice(5).replace('-', '/');

      const col = document.createElement('div');
      col.className = 'chart-bar-item';

      let html = '<span class="chart-val">';
      html += item.steps.toLocaleString() + '</span>';
      html += '<div class="chart-bar" style="height: ';
      html += barHeight + 'px;"></div>';
      html += '<span class="chart-date">' + labelText + '</span>';
      col.innerHTML = html;

      container.appendChild(col);
    }
  },
 // コース内の全地点と到達状況・到達日付けを描画する
  renderPointList: function(courseId, currentKm, reachedMap) {
    const listEl = document.getElementById('point-list');
    listEl.innerHTML = '';

    const course = Reflect.get(MASTER_DATA, courseId) || MASTER_DATA.course1;
    const points = course.points;
    const dateMap = reachedMap || {};

    for (let i = 0; i < points.length; i++) {
      const pt = points.at(i);
      if (!pt) {
        continue;
      }
      const isPassed = currentKm >= pt.km;
      const isEv = CourseHelper.isEvent(pt);

      const rawDate = Reflect.get(dateMap, String(pt.id));
      const dateStr = rawDate ? rawDate.replace(/-/g, '/') : '';

      const li = document.createElement('li');
      let cls = 'point-item';
      if (isEv) {
        cls += ' event';
      }
      if (isPassed) {
        cls += ' passed';
      }
      li.className = cls;

      const tagHtml = isEv ? '<span class="event-tag">🚩イベント</span>' : '';

      let statusText = '未到達（' + pt.km + 'km）';
      if (isPassed) {
        if (dateStr) {
          statusText = '✅ ' + dateStr + '（' + pt.km + 'km）';
        } else {
          statusText = '✅ 到達済（' + pt.km + 'km）';
        }
      }

      li.innerHTML = '<span>' + tagHtml + pt.name + '</span>' +
        '<span style="flex-shrink:0;">' + statusText + '</span>';
      listEl.appendChild(li);
    }
  },

  // 設定画面のコース選択プルダウンを生成する
  initCourseOptions: function() {
    const selectEl = document.getElementById('select-course');
    selectEl.innerHTML = '';

    const courseIds = Object.keys(MASTER_DATA);
    for (let i = 0; i < courseIds.length; i++) {
      const id = courseIds.at(i);
      const course = Reflect.get(MASTER_DATA, id);
      if (!course) {
        continue;
      }
      const option = document.createElement('option');
      option.value = id;
      option.textContent = course.name;
      selectEl.appendChild(option);
    }
  },

  // 設定画面のスタート地点プルダウンを生成する
  updateWarpOptions: function(courseId, currentStartKm) {
    const warpSelect = document.getElementById('select-warp-point');
    if (!warpSelect) {
      return;
    }
    warpSelect.innerHTML = '';

    const course = Reflect.get(MASTER_DATA, courseId) || MASTER_DATA.course1;
    const points = course.points;
    const baseKm = (typeof currentStartKm === 'number') ? currentStartKm : 0;

    for (let i = 0; i < points.length; i++) {
      const pt = points.at(i);
      if (!pt) {
        continue;
      }
      const opt = document.createElement('option');
      opt.value = String(pt.km);
      const isEv = CourseHelper.isEvent(pt);

      if (pt.km === 0) {
        opt.textContent = '0km：' + pt.name + '（最初から）';
      } else if (isEv) {
        opt.textContent = pt.km + 'km：　└ ' + pt.name;
      } else {
        opt.textContent = pt.km + 'km：' + pt.name;
      }

      if (pt.km === baseKm) {
        opt.selected = true;
      }
      warpSelect.appendChild(opt);
    }
  },

  // 枠の中に「2026/12/02（水）」の形式で日付と曜日を表示する
  updateDateDisplay: function() {
    const inputEl = document.getElementById('input-date');
    const dispEl = document.getElementById('input-date-display');
    if (!inputEl || !dispEl) {
      return;
    }
    const val = inputEl.value;
    if (!val) {
      dispEl.textContent = '';
      return;
    }
    const parts = val.split('-');
    if (parts.length !== 3) {
      dispEl.textContent = '';
      return;
    }
    const y = Number(parts.at(0));
    const m = Number(parts.at(1));
    const d = Number(parts.at(2));
    const dt = new Date(y, m - 1, d);
    const weekChars = '日月火水木金土';
    const wChar = weekChars.charAt(dt.getDay());
    const slashDate = val.replace(/-/g, '/');
    dispEl.textContent = slashDate + '（' + wChar + '）';
  },

  // 日付入力欄に今日の日付を自動セットし、曜日連動を設定する
  setTodayDate: function() {
    const inputEl = document.getElementById('input-date');
    if (!inputEl) {
      return;
    }
    const today = new Date();
    const yyyy = today.getFullYear();
    const mm = String(today.getMonth() + 1).padStart(2, '0');
    const dd = String(today.getDate()).padStart(2, '0');
    inputEl.value = yyyy + '-' + mm + '-' + dd;

    this.updateDateDisplay();

    if (!inputEl.dataset.weekReady) {
      inputEl.dataset.weekReady = 'true';
      inputEl.addEventListener('change', () => {
        this.updateDateDisplay();
      });
    }
  },

  // タブボタンが押された時に画面を切り替える
  switchTab: function(targetId) {
    const buttons = document.querySelectorAll('.tab-btn');
    for (let i = 0; i < buttons.length; i++) {
      const btn = buttons.item(i);
      btn.classList.remove('active');
      if (btn.getAttribute('data-target') === targetId) {
        btn.classList.add('active');
      }
    }

    const contents = document.querySelectorAll('.tab-content');
    for (let i = 0; i < contents.length; i++) {
      contents.item(i).classList.remove('active');
    }

    document.getElementById(targetId).classList.add('active');
  }
};
// --- ui.js ここまで ---  