import React, { useState } from 'react';
import { Copy, Check, Download } from 'lucide-react';
import { JAVA_SOURCE_FILES } from '../data/javaSources';

export const JavaSourceView: React.FC = () => {
  const [activeIndex, setActiveIndex] = useState(0);
  const [copied, setCopied] = useState(false);

  const activeFile = JAVA_SOURCE_FILES[activeIndex];

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(activeFile.code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard fallback ignored if blocked in iframe
    }
  };

  const handleDownload = (filename: string, code: string) => {
    const blob = new Blob([code], { type: 'text/x-java-source;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const lines = activeFile.code.split('\n');

  return (
    <div className="max-w-6xl mx-auto px-6 py-6 space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">
            Core Java SE Source Files (5 Files · Default Package)
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Built exclusively with standard Java SE libraries (javax.swing, java.awt, java.util, java.io). Zero external dependencies.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-sky-600" /> : <Copy className="w-3.5 h-3.5" />}
            {copied ? 'Copied' : 'Copy File'}
          </button>
          <button
            type="button"
            onClick={() => handleDownload(activeFile.filename, activeFile.code)}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-white bg-sky-600 hover:bg-sky-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Download {activeFile.filename}
          </button>
        </div>
      </div>

      {/* File Tabs */}
      <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-xl">
        {JAVA_SOURCE_FILES.map((file, idx) => (
          <button
            key={file.filename}
            type="button"
            onClick={() => {
              setActiveIndex(idx);
              setCopied(false);
            }}
            className={`px-3 py-1.5 text-xs font-mono font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              idx === activeIndex
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {file.filename}
          </button>
        ))}
      </div>

      {/* File Details & Code Viewer */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-slate-200 bg-slate-50">
          <div className="text-xs text-slate-600">
            <span className="font-mono font-semibold text-slate-900">{activeFile.filename}</span>
            <span className="mx-2 text-slate-300" aria-hidden="true">·</span>
            <span className="font-medium text-slate-700">{activeFile.role}</span>
            <span className="mx-2 text-slate-300" aria-hidden="true">·</span>
            <span>{activeFile.summary}</span>
          </div>
          <span className="font-mono text-xs text-slate-500 tabular-nums">
            {lines.length} lines
          </span>
        </div>

        <div className="overflow-x-auto max-h-[560px] overflow-y-auto bg-slate-950 text-slate-100 p-4">
          <table className="w-full border-collapse font-mono text-xs leading-relaxed">
            <tbody>
              {lines.map((line, i) => (
                <tr key={i} className="hover:bg-slate-900/70">
                  <td className="pr-4 text-right text-slate-500 select-none tabular-nums w-10 align-top">
                    {i + 1}
                  </td>
                  <td className="whitespace-pre text-slate-100">{line || ' '}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
