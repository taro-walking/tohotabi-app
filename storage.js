const STORAGE_KEY = 'tohotabi_app_data_v1';

// アプリ初期データのひな形
const DEFAULT_DATA = {
  currentCourseId: 'course1',
  heightCm: 160,
  strideCm: 72,
  totalSteps: 0,
  history: [],
  courseHistories: {},
  courseStartKm: {}
};

// 保存データ管理モジュール
const StorageManager = {

  // 古い保存データに新しい項目が無い場合に自動移行する
  _migrateData: function(rawData) {
    const data = Object.assign({}, DEFAULT_DATA, rawData);

    // 既存データに身長が未登録の場合、歩幅から身長を逆算して補完する
    if (!rawData || typeof rawData.heightCm !== 'number') {
      const baseStride = (rawData && rawData.strideCm) ? rawData.strideCm : 72;
      data.heightCm = Math.round(baseStride / 0.45);
    }

    if (!data.courseHistories || typeof data.courseHistories !== 'object') {
      data.courseHistories = {};
    }
    if (!data.courseStartKm || typeof data.courseStartKm !== 'object') {
      data.courseStartKm = {};
    }
    return data;
  },

  // LocalStorageから保存データを読み込む
  loadData: function() {
    const savedJson = localStorage.getItem(STORAGE_KEY);
    if (!savedJson) {
      return this._migrateData({});
    }
    try {
      const parsedData = JSON.parse(savedJson);
      return this._migrateData(parsedData);
    } catch (error) {
      console.error('データの読み込みに失敗しました:', error);
      return this._migrateData({});
    }
  },

  // 現在のデータをLocalStorageへ保存する
  saveData: function(data) {
    const jsonString = JSON.stringify(data);
    localStorage.setItem(STORAGE_KEY, jsonString);
  },

  // 新しい歩数記録を追加して保存する
  addStepRecord: function(dateStr, steps) {
    const data = this.loadData();
    const numSteps = Number(steps);
    const record = { date: dateStr, steps: numSteps };

    // 全コース共通の累計歩数とグラフ用履歴に追加
    data.totalSteps += numSteps;
    data.history.push(record);

    this.saveData(data);
    return data;
  },

  // 指定コースの履歴・累計歩数・スタート開始距離を取得する（全歩行実績を共通反映）
  getCourseStats: function(courseId, dataObj) {
    const data = dataObj || this.loadData();
    const cid = courseId || data.currentCourseId || 'course1';
    const rawStartKm = Reflect.get(data.courseStartKm, cid);
    const startKm = (typeof rawStartKm === 'number') ? rawStartKm : 0;

    // どのコースでも現在の全歩行実績（history）を取り込んで合計する
    const allHistory = Array.isArray(data.history) ? data.history : [];
    let sumSteps = 0;
    for (let i = 0; i < allHistory.length; i++) {
      const item = allHistory.at(i);
      if (item && typeof item.steps === 'number') {
        sumSteps += item.steps;
      }
    }

    return {
      history: allHistory,
      totalSteps: sumSteps,
      startKm: startKm
    };
  },

  // コース・身長・歩幅の設定を更新して保存する
  updateSettings: function(newCourseId, newHeightCm, newStrideCm) {
    const data = this.loadData();
    if (newCourseId) {
      data.currentCourseId = newCourseId;
    }
    if (newHeightCm) {
      data.heightCm = Number(newHeightCm);
    }
    if (newStrideCm) {
      data.strideCm = Number(newStrideCm);
    }
    this.saveData(data);
    return data;
  },

  // 指定コースのスタート地点を設定する
  setCourseWarp: function(courseId, startKm) {
    const data = this.loadData();
    const cid = courseId || data.currentCourseId || 'course1';
    const kmVal = Number(startKm) || 0;

    Reflect.set(data.courseStartKm, cid, kmVal);
    this.saveData(data);
    return data;
  },

  // 保存データをすべて消去して初期状態に戻す
  clearAllData: function() {
    localStorage.removeItem(STORAGE_KEY);
    return this._migrateData({});
  },

  // バックアップ用JSON文字列を生成する
  exportBackupJson: function() {
    const data = this.loadData();
    return JSON.stringify(data, null, 2);
  },

  // バックアップファイル（JSON文字列）からデータを復元する
  importBackupJson: function(jsonText) {
    const parsed = JSON.parse(jsonText);
    if (!parsed || !Array.isArray(parsed.history)) {
      throw new Error('バックアップデータの形式が正しくありません。');
    }

    let sumSteps = 0;
    for (let i = 0; i < parsed.history.length; i++) {
      const item = parsed.history.at(i);
      if (item && typeof item.steps === 'number') {
        sumSteps += item.steps;
      }
    }

    const restored = this._migrateData(parsed);
    restored.totalSteps = sumSteps;
    this.saveData(restored);
    return restored;
  }
};
// --- storage.js ここまで ---