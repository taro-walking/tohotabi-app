document.addEventListener('DOMContentLoaded', function() {
  let currentChartMode = 'day';

  // 最新データを読み込み、画面と地図をまとめて再描画する
  function refreshApp() {
    const data = StorageManager.loadData();
    const cStats = StorageManager.getCourseStats(data.currentCourseId, data);
    const progress = WalkLogic.evaluateProgress(
      data.currentCourseId,
      cStats.totalSteps,
      data.strideCm,
      cStats.startKm
    );
    const message = WalkLogic.createEncouragementMessage(progress);
    const chartSummary = WalkLogic.aggregateByPeriod(
      data.history,
      currentChartMode
    );
    UIManager.renderAll(data, progress, message, chartSummary, currentChartMode);
    MapManager.updateMap(data.currentCourseId, progress);
  }

  // アプリ起動時の初期セットアップ
  UIManager.initCourseOptions();
  UIManager.setTodayDate();
  refreshApp();

  // --- イベント1：上部のタブ切り替え ---
  const tabButtons = document.querySelectorAll('.tab-btn');
  for (let i = 0; i < tabButtons.length; i++) {
    const btn = tabButtons.item(i);
    btn.addEventListener('click', function() {
      const targetId = this.getAttribute('data-target');
      if (targetId) {
        UIManager.switchTab(targetId);
        if (targetId === 'tab-home') {
          refreshApp();
        }
      }
    });
  }

  // --- イベント2：「この歩数を記録する」ボタン ---
  const addStepsBtn = document.getElementById('btn-add-steps');
  if (addStepsBtn) {
    addStepsBtn.addEventListener('click', function() {
      const dateInput = document.getElementById('input-date');
      const stepsInput = document.getElementById('input-steps');
      const dateVal = dateInput ? dateInput.value : '';
      const stepsVal = stepsInput ? Number(stepsInput.value) : 0;

      if (!dateVal) {
        alert('日付を選択してください。');
        return;
      }
      if (!stepsVal || stepsVal <= 0) {
        alert('1歩以上の歩数を入力してください。');
        return;
      }

      StorageManager.addStepRecord(dateVal, stepsVal);
      stepsInput.value = '';
      refreshApp();
      alert(stepsVal.toLocaleString() + ' 歩を記録しました！');
    });
  }

  // --- イベント3-1：コース変更時＆身長入力時のリアルタイム連動 ---
  const courseSelectEl = document.getElementById('select-course');
  if (courseSelectEl) {
    courseSelectEl.addEventListener('change', function() {
      const data = StorageManager.loadData();
      const nextCid = courseSelectEl.value;
      const stats = StorageManager.getCourseStats(nextCid, data);
      UIManager.updateWarpOptions(nextCid, stats.startKm);
    });
  }

  const heightInputEl = document.getElementById('input-height');
  if (heightInputEl) {
    heightInputEl.addEventListener('input', function() {
      UIManager.updateStridePreview();
    });
  }
 // --- イベント3-2：「この地点からスタートする」統合設定ボタン ---
  const applyWarpBtn = document.getElementById('btn-apply-warp');
  if (applyWarpBtn) {
    applyWarpBtn.addEventListener('click', function() {
      const courseSelect = document.getElementById('select-course');
      const heightInput = document.getElementById('input-height');
      const warpSelect = document.getElementById('select-warp-point');

      const cid = courseSelect ? courseSelect.value : 'course1';
      const nextHeight = heightInput ? Number(heightInput.value) : 160;
      const targetKm = warpSelect ? Number(warpSelect.value) : 0;

      // 身長が極端な値でないかチェック
      if (!nextHeight || nextHeight < 80 || nextHeight > 250) {
        alert('身長は 80〜250 cm の間で入力してください。');
        return;
      }

      // 身長から歩幅（cm）と現在の歩行実績距離・合計距離を計算
      const calcStride = Math.round(nextHeight * 0.45);
      const data = StorageManager.loadData();
      const cStats = StorageManager.getCourseStats(cid, data);
      const currentSteps = cStats.totalSteps;
      const walkedKm = WalkLogic.calculateDistanceKm(currentSteps, calcStride);
      const totalStartKm = Math.round((targetKm + walkedKm) * 100) / 100;

      // 選択中のスタート地点名を取得
      let pointLabel = targetKm + 'km地点';
      if (warpSelect && warpSelect.selectedIndex >= 0) {
        pointLabel = warpSelect.options.item(warpSelect.selectedIndex).textContent;
      }

      // 分かりやすい確認メッセージ（1回のみ表示）
      const course = Reflect.get(MASTER_DATA, cid) || MASTER_DATA.course1;
      const msg = '【設定内容の確認】\n'
        + '・コース：' + course.name + '\n'
        + '・スタート地点：' + pointLabel + '\n'
        + '・身長 / 歩幅：' + nextHeight + ' cm / ' + calcStride + ' cm\n\n'
        + 'これまでの歩行実績 ' + currentSteps.toLocaleString()
        + ' 歩（' + walkedKm + ' km）を加えて、\n'
        + '合計 ' + totalStartKm + ' km 地点から旅を始めますか？';

      if (!confirm(msg)) {
        return;
      }

      // 設定保存とスタート地点設定を実行してホーム画面へ戻る
      StorageManager.updateSettings(cid, nextHeight, calcStride);
      StorageManager.setCourseWarp(cid, targetKm);
      refreshApp();
      UIManager.switchTab('tab-home');
    });
  }

  // --- イベント4：「実歩行数を完全に消去」ボタン ---
  const resetAllBtn = document.getElementById('btn-reset-data');
  if (resetAllBtn) {
    resetAllBtn.addEventListener('click', function() {
      const msg = '【注意】すべての実歩行数（グラフ・全コースの進捗）を完全に消去しますか？\n'
        + '※この操作は取り消せません。';
      if (!confirm(msg)) {
        return;
      }
      StorageManager.clearAllData();
      UIManager.setTodayDate();
      refreshApp();
      UIManager.switchTab('tab-home');
      alert('実歩行数を完全に消去しました。');
    });
  }

  // --- イベント5：グラフ期間切り替えボタン ---
  const modeButtons = document.querySelectorAll('.chart-mode-btn');
  for (let i = 0; i < modeButtons.length; i++) {
    const mBtn = modeButtons.item(i);
    mBtn.addEventListener('click', function() {
      const nextMode = this.getAttribute('data-mode');
      if (nextMode) {
        currentChartMode = nextMode;
        refreshApp();
      }
    });
  }

  // --- イベント6：「データのバックアップ」ボタン ---
  const exportBtn = document.getElementById('btn-export-data');
  if (exportBtn) {
    exportBtn.addEventListener('click', function() {
      const jsonText = StorageManager.exportBackupJson();
      const now = new Date();
      const y = now.getFullYear();
      const m = String(now.getMonth() + 1).padStart(2, '0');
      const d = String(now.getDate()).padStart(2, '0');
      const fileName = 'tohotabi_backup_' + y + m + d + '.json';

      const blob = new Blob([jsonText], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    });
  }

  // --- イベント7：「データの復元」ボタン ---
  const importBtn = document.getElementById('btn-import-data');
  const importInput = document.getElementById('input-import-file');
  if (importBtn && importInput) {
    importBtn.addEventListener('click', function() {
      importInput.value = '';
      importInput.click();
    });

    importInput.addEventListener('change', function() {
      const files = importInput.files;
      if (!files || files.length === 0) {
        return;
      }
      const file = files.item(0);
      if (!file) {
        return;
      }
      const reader = new FileReader();
      reader.onload = function() {
        try {
          const text = String(reader.result || '');
          const ok = confirm('選択した保存ファイルの内容で現在のデータを上書き復元しますか？');
          if (!ok) {
            return;
          }
          StorageManager.importBackupJson(text);
          refreshApp();
          alert('保存ファイルからデータを復元しました！');
        } catch (err) {
          const msg = (err instanceof Error) ? err.message : String(err);
          alert('復元に失敗しました：' + msg);
        }
      };
      reader.readAsText(file);
    });
  }
});
// --- main.js ここまで --- 