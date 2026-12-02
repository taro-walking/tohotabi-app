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

    // 過去の履歴があり、コース別履歴が空の場合は現在コースへ引き継ぐ
    const hasHistory = Array.isArray(data.history) && data.history.length > 0;
    const keys = Object.keys(data.courseHistories);
    if (hasHistory && keys.length === 0) {
      const cid = data.currentCourseId || 'course1';
      Reflect.set(data.courseHistories, cid, data.history.slice());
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

    // 1. 全コース共通の累計歩数とグラフ用履歴に追加
    data.totalSteps += numSteps;
    data.history.push(record);

    // 2. 選択中コース専用の履歴にも追加
    const cid = data.currentCourseId || 'course1';
    const cList = Reflect.get(data.courseHistories, cid) || [];
    cList.push(record);
    Reflect.set(data.courseHistories, cid, cList);

    this.saveData(data);
    return data;
  },

  // 指定コースの履歴・累計歩数・スタート開始距離を取得する
  getCourseStats: function(courseId, dataObj) {
    const data = dataObj || this.loadData();
    const cid = courseId || data.currentCourseId || 'course1';
    const cHistory = Reflect.get(data.courseHistories, cid) || [];
    const rawStartKm = Reflect.get(data.courseStartKm, cid);
    const startKm = (typeof rawStartKm === 'number') ? rawStartKm : 0;

    let cTotalSteps = 0;
    for (let i = 0; i < cHistory.length; i++) {
      const item = cHistory.at(i);
      if (item && typeof item.steps === 'number') {
        cTotalSteps += item.steps;
      }
    }

    return {
      history: cHistory,
      totalSteps: cTotalSteps,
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

  // 指定コースのスタート地点を設定する（実歩行数は消さずにそのまま取り込む）
  setCourseWarp: function(courseId, startKm) {
    const data = this.loadData();
    const cid = courseId || data.currentCourseId || 'course1';
    const kmVal = Number(startKm) || 0;

    // コース履歴が未作成の場合のみ空配列を用意（既存の歩数履歴は保持）
    if (!Reflect.get(data.courseHistories, cid)) {
      Reflect.set(data.courseHistories, cid, []);
    }
    // スタート地点の距離(km)を保存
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