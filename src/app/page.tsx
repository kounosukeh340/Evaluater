"use client";

import React, { useState, useRef } from 'react';
import * as xlsx from 'xlsx';
import { Upload, Play, Download, CheckCircle, AlertCircle, Loader2 } from 'lucide-react';

type RowData = Record<string, any>;

export default function Home() {
  const [data, setData] = useState<RowData[]>([]);
  const [headers, setHeaders] = useState<string[]>([]);
  const [targetColumn, setTargetColumn] = useState<string>('');
  const [prompt, setPrompt] = useState<string>(
    '以下の生徒の記述を読み、[理解度, 表現力, 独創性]の3つの観点でそれぞれ5段階評価し、最後に全体的なフィードバックコメントを1〜2文で添えてください。\n\n出力形式は以下の通りにしてください:\n理解度: 〇/5\n表現力: 〇/5\n独創性: 〇/5\nコメント: ...'
  );

  const [isEvaluating, setIsEvaluating] = useState(false);
  const [progress, setProgress] = useState(0);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (evt) => {
      const bstr = evt.target?.result;
      const wb = xlsx.read(bstr, { type: 'binary' });
      const wsname = wb.SheetNames[0];
      const ws = wb.Sheets[wsname];
      const rawData = xlsx.utils.sheet_to_json<RowData>(ws);

      if (rawData.length > 0) {
        setData(rawData.map((row, i) => ({ ...row, _id: i }))); // 識別用IDを追加
        const cols = Object.keys(rawData[0]);
        setHeaders(cols);
        setTargetColumn(cols[cols.length - 1]); // デフォルトは最後の列
      }
    };
    reader.readAsBinaryString(file);
  };

  const startEvaluation = async () => {
    if (!targetColumn) {
      alert("評価対象の列を選択してください。");
      return;
    }
    if (data.length === 0) return;

    setIsEvaluating(true);
    setProgress(0);

    const updatedData = [...data];

    for (let i = 0; i < updatedData.length; i++) {
      const textToEvaluate = updatedData[i][targetColumn];

      // 既に評価済みの場合はスキップ
      if (updatedData[i]['AI評価結果']) {
        setProgress(((i + 1) / updatedData.length) * 100);
        continue;
      }

      if (textToEvaluate) {
        let retries = 0;
        let success = false;

        while (!success && retries < 4) { // 最大4回までリトライ (20秒×4回待ちで対応)
          try {
            const res = await fetch('/api/evaluate', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ prompt, text: String(textToEvaluate) })
            });

            if (!res.ok) {
              const errorData = await res.json();

              // 429(Rate Limit)エラーの文言が含まれている場合
              const errStr = String(errorData.error || "");
              if (res.status === 429 || errStr.includes('429') || errStr.includes('quota') || errStr.includes('Too Many Requests')) {
                console.log(`Rate limit exceeded for row ${i}. Waiting 20 seconds before retry...`);
                updatedData[i]['AI評価結果'] = `一時停止中 (待機 20s)...`;
                setData([...updatedData]); // UIに進捗と一時停止を知らせる
                await new Promise(resolve => setTimeout(resolve, 20000));
                retries++;
                continue;
              }

              updatedData[i]['AI評価結果'] = `エラー: ${errorData.error}`;
              success = true; // 他のエラーであればループを抜ける
            } else {
              const resultData = await res.json();
              updatedData[i]['AI評価結果'] = resultData.result;
              success = true;
            }
          } catch (error) {
            updatedData[i]['AI評価結果'] = '通信エラーが発生しました。';
            success = true;
          }
        }

        if (!success) {
          updatedData[i]['AI評価結果'] = 'APIリミット超過（またはエラー連続）のためスキップされました。';
        }

        // 連続リクエストで即座に上限に達するのを防ぐため、基本ディレイ(2秒)を入れる。これでも上限になれば上で拾われる。
        await new Promise(resolve => setTimeout(resolve, 2000));
      } else {
        updatedData[i]['AI評価結果'] = '空白データ';
      }

      setData([...updatedData]);
      setProgress(((i + 1) / updatedData.length) * 100);
    }

    setIsEvaluating(false);
  };

  const downloadExcel = () => {
    // 内部用の_idキーを削除してエクスポート
    const exportData = data.map(({ _id, ...rest }) => rest);
    const ws = xlsx.utils.json_to_sheet(exportData);
    const wb = xlsx.utils.book_new();
    xlsx.utils.book_append_sheet(wb, ws, "評価結果");
    xlsx.writeFile(wb, "evaluation_results.xlsx");
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 font-sans selection:bg-indigo-100">
      {/* Header */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-10 shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className="bg-indigo-600 p-2 rounded-lg">
              <CheckCircle className="w-5 h-5 text-white" />
            </div>
            <h1 className="text-xl font-bold text-slate-900 tracking-tight">Form Evaluator AI</h1>
          </div>
          {data.length > 0 && (
            <div className="text-sm font-medium text-slate-500 bg-slate-100 px-3 py-1 rounded-full">
              {data.length} 件のデータ
            </div>
          )}
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">

        {/* Settings Card */}
        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
          <div className="p-6 sm:p-8 space-y-8">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">

              {/* Left Column: File & Column */}
              <div className="space-y-6">
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-2">1. データの読み込み</label>
                  <p className="text-xs text-slate-500 mb-4">Googleフォームの回答スプレッドシート(Excel/CSV)をアップロードしてください。</p>

                  <div
                    onClick={() => fileInputRef.current?.click()}
                    className="border-2 border-dashed border-slate-300 rounded-xl p-6 text-center hover:bg-slate-50 hover:border-indigo-400 transition-colors cursor-pointer group"
                  >
                    <Upload className="w-8 h-8 text-slate-400 group-hover:text-indigo-500 mx-auto mb-3 transition-colors" />
                    <p className="text-sm font-medium text-slate-700 group-hover:text-indigo-600">
                      ここをクリックしてファイルを選択
                    </p>
                    <p className="text-xs text-slate-400 mt-1">.xlsx, .csv形式に対応</p>
                    <input
                      type="file"
                      accept=".csv, application/vnd.openxmlformats-officedocument.spreadsheetml.sheet, application/vnd.ms-excel"
                      className="hidden"
                      ref={fileInputRef}
                      onChange={handleFileUpload}
                    />
                  </div>
                </div>

                {headers.length > 0 && (
                  <div className="animate-in fade-in slide-in-from-top-4 duration-500">
                    <label className="block text-sm font-semibold text-slate-700 mb-2">2. 評価対象の項目を選択</label>
                    <select
                      value={targetColumn}
                      onChange={(e) => setTargetColumn(e.target.value)}
                      className="w-full border-slate-200 rounded-xl shadow-sm focus:border-indigo-500 focus:ring-indigo-500 text-sm p-3 bg-slate-50"
                    >
                      <option value="">-- 列を選択 --</option>
                      {headers.map(h => <option key={h} value={h}>{h}</option>)}
                    </select>
                  </div>
                )}
              </div>

              {/* Right Column: Prompt */}
              <div className="space-y-2">
                <label className="block text-sm font-semibold text-slate-700 mb-2 flex justify-between items-center">
                  <span>3. AIへの評価指示 (プロンプト)</span>
                  <span className="text-xs text-indigo-600 bg-indigo-50 px-2 py-1 rounded-md font-medium">Gemini 2.5 Flash</span>
                </label>
                <textarea
                  className="w-full h-[220px] p-4 text-sm border border-slate-200 rounded-xl shadow-sm focus:border-indigo-500 focus:ring-indigo-500 bg-slate-50 resize-y"
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  placeholder="ここにAIへの評価基準を入力してください..."
                />
              </div>

            </div>
          </div>

          {/* Action Bar */}
          <div className="bg-slate-50 border-t border-slate-100 p-6 flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="flex-1 w-full flex items-center gap-4">
              {isEvaluating && (
                <div className="flex-1 max-w-md">
                  <div className="flex justify-between text-xs font-semibold text-indigo-600 mb-1.5">
                    <span>評価中...</span>
                    <span>{Math.round(progress)}%</span>
                  </div>
                  <div className="w-full bg-slate-200 rounded-full h-2.5 overflow-hidden">
                    <div className="bg-indigo-600 h-2.5 rounded-full transition-all duration-300 ease-out" style={{ width: `${progress}%` }}></div>
                  </div>
                </div>
              )}
            </div>
            <div className="flex items-center gap-3 w-full sm:w-auto">
              <button
                onClick={startEvaluation}
                disabled={data.length === 0 || isEvaluating || !targetColumn}
                className="flex-1 sm:flex-none flex items-center justify-center space-x-2 bg-indigo-600 hover:bg-indigo-700 text-white px-6 py-2.5 rounded-xl font-medium transition-all disabled:opacity-50 disabled:cursor-not-allowed shadow-sm hover:shadow active:scale-95"
              >
                {isEvaluating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4 fill-current" />}
                <span>{isEvaluating ? '実行中...' : '一括評価を実行'}</span>
              </button>

              <button
                onClick={downloadExcel}
                disabled={data.length === 0 || isEvaluating}
                className="flex-1 sm:flex-none flex items-center justify-center space-x-2 bg-emerald-600 hover:bg-emerald-700 text-white px-6 py-2.5 rounded-xl font-medium transition-all disabled:opacity-50 disabled:cursor-not-allowed shadow-sm hover:shadow active:scale-95"
              >
                <Download className="w-4 h-4" />
                <span>Excelでダウンロード</span>
              </button>
            </div>
          </div>
        </div>

        {/* Data Preview Table */}
        {data.length > 0 && (
          <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden animate-in fade-in slide-in-from-bottom-4 duration-700">
            <div className="p-4 sm:p-6 border-b border-slate-100 flex items-center justify-between">
              <h2 className="text-lg font-semibold text-slate-800">データプレビュー</h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="bg-slate-50 text-slate-600 font-medium border-b border-slate-200">
                    <th className="px-6 py-4 whitespace-nowrap">状態</th>
                    {headers.map((h, i) => (
                      <th key={i} className={`px-6 py-4 whitespace-nowrap ${h === targetColumn ? 'bg-indigo-50/50 text-indigo-700' : ''}`}>
                        {h} {h === targetColumn && <span className="ml-1 text-xs bg-indigo-100 text-indigo-700 px-1.5 py-0.5 rounded">対象</span>}
                      </th>
                    ))}
                    <th className="px-6 py-4 whitespace-nowrap font-bold text-slate-800 bg-emerald-50/30">AI評価結果</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.slice(0, 50).map((row, i) => ( // UIパフォーマンスのため最大50件を表示
                    <tr key={row._id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="px-6 py-4 whitespace-nowrap">
                        {row['AI評価結果'] ? (
                          <span className="flex items-center text-xs font-medium text-emerald-600 bg-emerald-50 px-2 py-1 rounded-full w-fit">
                            <CheckCircle className="w-3 h-3 mr-1" /> 完了
                          </span>
                        ) : (
                          <span className="flex items-center text-xs font-medium text-slate-400 bg-slate-100 px-2 py-1 rounded-full w-fit">
                            未評価
                          </span>
                        )}
                      </td>
                      {headers.map((h, j) => (
                        <td key={j} className={`px-6 py-4 max-w-[200px] truncate text-slate-600 ${h === targetColumn ? 'font-medium text-slate-800' : ''}`}>
                          {String(row[h] || '')}
                        </td>
                      ))}
                      <td className="px-6 py-4 max-w-[300px] whitespace-pre-wrap text-slate-700 bg-emerald-50/10">
                        {row['AI評価結果'] ? row['AI評価結果'] : '-'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {data.length > 50 && (
                <div className="p-4 text-center text-sm text-slate-500 border-t border-slate-100 bg-slate-50">
                  プレビューは最初の50件のみ表示しています。ダウンロード時は全 {data.length} 件が出力されます。
                </div>
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
