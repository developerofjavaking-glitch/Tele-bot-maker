import React, { useState, useEffect } from 'react';
import {
  Bot,
  Zap,
  Code2,
  HelpCircle,
  Calculator,
  ShieldCheck,
  AlertTriangle,
  Play,
  RotateCw,
  Sparkles,
  ClipboardPaste,
  Terminal,
  Activity,
  Clock,
  Flame,
  Check,
} from 'lucide-react';
import { BotInfo, BotType, DEFAULT_REACTIONS } from './types';
import { webBot } from './services/webBotWorker';
import { BotActiveCard } from './components/BotActiveCard';
import { LiveLogViewer } from './components/LiveLogViewer';
import { TelegramSimulator } from './components/TelegramSimulator';
import { JsCodeViewer } from './components/JsCodeViewer';
import { BotFatherGuide } from './components/BotFatherGuide';
import { MathCheatSheet } from './components/MathCheatSheet';

const STANDARD_TELEGRAM_REACTIONS = [
  '🔥', '😍', '❤️', '👍', '🤩', '🎉', '⚡', '🥰',
  '👏', '😁', '💯', '🤯', '🙏', '👌', '😎', '🥳',
];

export default function App() {
  const [lang, setLang] = useState<'bn' | 'en'>('bn');
  const [botType, setBotType] = useState<BotType>('calculator');
  const [selectedReactions, setSelectedReactions] = useState<string[]>(DEFAULT_REACTIONS);
  const [isBigReaction, setIsBigReaction] = useState(false);
  const [tokenInput, setTokenInput] = useState('');
  const [isActivating, setIsActivating] = useState(false);
  const [activationError, setActivationError] = useState<string | null>(null);
  const [activeBot, setActiveBot] = useState<BotInfo | null>(null);
  const [activeBotType, setActiveBotType] = useState<BotType>('calculator');
  const [isBotRunning, setIsBotRunning] = useState(false);
  const [activeTab, setActiveTab] = useState<'logs' | 'simulator' | 'code' | 'guide' | 'cheat'>('logs');
  const [statusMessage, setStatusMessage] = useState<string>('');

  useEffect(() => {
    // Sync with webBot manager
    webBot.setCallbacks(
      () => {},
      (running) => setIsBotRunning(running)
    );

    // Initial status check
    const status = webBot.getStatus();
    if (status.isRunning && status.botInfo) {
      setActiveBot(status.botInfo);
      if (status.botType) {
        setBotType(status.botType);
        setActiveBotType(status.botType);
      }
      setIsBotRunning(true);
    }
  }, []);

  useEffect(() => {
    webBot.updateConfig({
      botType,
      reactions: selectedReactions,
      isBig: isBigReaction,
    });
  }, [botType, selectedReactions, isBigReaction]);

  const toggleReactionEmoji = (emoji: string) => {
    setSelectedReactions((prev) => {
      if (prev.includes(emoji)) {
        // Keep at least 1 reaction selected
        return prev.length > 1 ? prev.filter((e) => e !== emoji) : prev;
      }
      return [...prev, emoji];
    });
  };

  const handlePaste = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) {
        setTokenInput(text.trim());
      }
    } catch {
      // Fallback
    }
  };

  const handleStartBot = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const token = tokenInput.trim();

    if (!token) {
      setActivationError(
        lang === 'bn'
          ? 'অনুগ্রহ করে একটি বৈধ টেলিগ্রাম বট টোকেন দিন।'
          : 'Please enter a valid Telegram Bot Token.'
      );
      return;
    }

    if (!token.includes(':')) {
      setActivationError(
        lang === 'bn'
          ? 'টোকেন ফরম্যাট সঠিক নয়। টোকেনটিতে সংখ্যা এবং অক্ষরের মাঝে একটি কোলন (:) থাকে (যেমন: 123456789:ABCdefGhI...)'
          : 'Invalid token format. It must look like: 123456789:ABCdefGhI...'
      );
      return;
    }

    setIsActivating(true);
    setActivationError(null);
    setStatusMessage(
      lang === 'bn'
        ? 'ওয়েব সেশনে বট কানেক্ট করা হচ্ছে...'
        : 'Connecting bot to this web session...'
    );

    try {
      const result = await webBot.start(token, {
        botType,
        reactions: selectedReactions,
        isBig: isBigReaction,
      });

      if (!result.ok || !result.botInfo) {
        setActivationError(
          result.description ||
            (lang === 'bn'
              ? 'বট কানেক্ট করতে সমস্যা হয়েছে। টোকেনটি সঠিক কি না পরীক্ষা করুন।'
              : 'Failed to connect bot. Please verify your token.')
        );
        setIsActivating(false);
        return;
      }

      setActiveBot(result.botInfo);
      setActiveBotType(botType);
      setIsBotRunning(true);
      setActiveTab('logs'); // Automatically switch to live logs
    } catch (err: any) {
      setActivationError(err.message || 'Connection error. Please try again.');
    } finally {
      setIsActivating(false);
    }
  };

  const handleStopBot = async () => {
    await webBot.stop();
    setIsBotRunning(false);
  };

  const handleDisconnectBot = async () => {
    await webBot.disconnect();
    setIsBotRunning(false);
    setActiveBot(null);
  };

  const handleRestartBot = async () => {
    if (tokenInput.trim()) {
      await handleStartBot();
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col selection:bg-sky-500 selection:text-white">
      {/* Top Navbar */}
      <header className="border-b border-slate-800/80 bg-slate-950/80 backdrop-blur-md sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-sky-500 via-indigo-500 to-emerald-400 p-0.5 shadow-lg shadow-sky-500/20">
              <div className="w-full h-full bg-slate-950 rounded-[10px] flex items-center justify-center">
                {botType === 'reaction' ? (
                  <Flame className="w-5 h-5 text-amber-400" />
                ) : (
                  <Calculator className="w-5 h-5 text-sky-400" />
                )}
              </div>
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-sm sm:text-base font-extrabold tracking-tight bg-gradient-to-r from-sky-400 via-teal-300 to-emerald-400 bg-clip-text text-transparent">
                  Bot Builder
                </span>
                <span className="hidden sm:inline-flex items-center gap-1 text-[10px] uppercase font-mono px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
                  Web Session Engine
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {/* Status indicator */}
            {isBotRunning && activeBot && (
              <div className="hidden md:flex items-center gap-2 px-3 py-1 rounded-lg bg-emerald-950/40 border border-emerald-500/30 text-emerald-300 text-xs font-mono">
                <Activity className="w-3.5 h-3.5 text-emerald-400 animate-pulse" />
                <span>@{activeBot.username} (Live on Web)</span>
              </div>
            )}

            {/* Language toggle */}
            <button
              onClick={() => setLang(lang === 'bn' ? 'en' : 'bn')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-850 border border-slate-800 text-xs font-medium text-slate-300 transition cursor-pointer"
            >
              <span>{lang === 'bn' ? 'English' : 'বাংলা'}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
        {/* Hero Section */}
        <div className="text-center max-w-3xl mx-auto pt-2 pb-2">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-300 text-xs font-semibold mb-3 shadow-sm">
            <Clock className="w-3.5 h-3.5 text-emerald-400 animate-pulse" />
            <span>
              {lang === 'bn'
                ? 'যতক্ষণ এই ওয়েব পেজে থাকবেন, বট ততক্ষণ সক্রিয় থাকবে!'
                : 'As long as this webpage is open, your bot stays live!'}
            </span>
          </div>

          <h1 className="text-3xl sm:text-4xl md:text-5xl font-extrabold text-white tracking-tight leading-tight">
            {botType === 'reaction' ? (
              lang === 'bn' ? (
                <>
                  টেলিগ্রাম{' '}
                  <span className="bg-gradient-to-r from-amber-400 via-rose-400 to-pink-400 bg-clip-text text-transparent">
                    অটো-রিয়্যাকশন বট
                  </span>{' '}
                  ও লাইভ ওয়েব সেশন
                </>
              ) : (
                <>
                  Telegram{' '}
                  <span className="bg-gradient-to-r from-amber-400 via-rose-400 to-pink-400 bg-clip-text text-transparent">
                    Reaction Bot
                  </span>{' '}
                  & Web Engine
                </>
              )
            ) : lang === 'bn' ? (
              <>
                টেলিগ্রাম{' '}
                <span className="bg-gradient-to-r from-sky-400 via-teal-300 to-emerald-400 bg-clip-text text-transparent">
                  ক্যালকুলেটর বট
                </span>{' '}
                ও লাইভ ওয়েব সেশন
              </>
            ) : (
              <>
                Telegram{' '}
                <span className="bg-gradient-to-r from-sky-400 via-teal-300 to-emerald-400 bg-clip-text text-transparent">
                  Calculator Bot
                </span>{' '}
                & Web Engine
              </>
            )}
          </h1>

          <p className="mt-3 text-sm sm:text-base text-slate-400 leading-relaxed">
            {botType === 'reaction'
              ? lang === 'bn'
                ? 'টোকেন দিয়ে রিয়্যাকশন বট চালু করুন এবং গ্রুপ বা চ্যানেলে Admin হিসেবে অ্যাড করুন। নতুন কোনো মেসেজ বা পোস্ট এলেই সাথে সাথে সুন্দর সুন্দর রিয়্যাকশন দেবে!'
                : 'Start your auto-reaction bot from the web and add it as Admin to any group or channel. Every new post gets an instant emoji reaction!'
              : lang === 'bn'
              ? 'টোকেন দিয়ে বট চালু করুন এবং এই পেজটি যেকোনো ব্রাউজারে ওপেন রাখুন। আপনি যতক্ষণ এই ওয়েবসাইটে থাকবেন, টেলিগ্রামে যে কেউ যেকোনো অঙ্ক বা সমীকরণ পাঠালে আপনার বট মিলিসেকেন্ডে উত্তর দেবে!'
              : 'Start your bot and keep this webpage open in any browser. As long as you stay on this page, your bot answers all Telegram math equations instantly!'}
          </p>
        </div>

        {/* Token Input Form Card */}
        <div className="max-w-3xl mx-auto bg-slate-900/90 border border-slate-800 rounded-2xl p-6 sm:p-7 shadow-2xl backdrop-blur-md relative overflow-hidden">
          <div className="absolute top-0 right-0 -mt-10 -mr-10 w-44 h-44 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none" />

          <form onSubmit={handleStartBot} className="space-y-5">
            {/* Bot Type Selector */}
            <div>
              <label className="text-xs font-semibold uppercase tracking-wider text-slate-400 block mb-2">
                {lang === 'bn' ? 'বটের ধরন নির্বাচন করুন (Select Bot Type):' : 'Select Bot Type:'}
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setBotType('calculator')}
                  className={`p-3.5 rounded-xl border text-left transition cursor-pointer flex items-start gap-3 ${
                    botType === 'calculator'
                      ? 'bg-sky-950/50 border-sky-500/70 ring-1 ring-sky-500/40'
                      : 'bg-slate-950/70 border-slate-800 hover:border-slate-700'
                  }`}
                >
                  <div className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                    botType === 'calculator' ? 'bg-sky-500/20 text-sky-400' : 'bg-slate-900 text-slate-500'
                  }`}>
                    <Calculator className="w-5 h-5" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-white">
                        {lang === 'bn' ? 'ক্যালকুলেটর বট' : 'Calculator Bot'}
                      </span>
                      {botType === 'calculator' && (
                        <Check className="w-4 h-4 text-sky-400 shrink-0" />
                      )}
                    </div>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      {lang === 'bn'
                        ? 'ইনলাইন কিপ্যাড ও ডাইরেক্ট অঙ্ক সমাধান'
                        : 'Inline keypad & instant math solver'}
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setBotType('reaction')}
                  className={`p-3.5 rounded-xl border text-left transition cursor-pointer flex items-start gap-3 ${
                    botType === 'reaction'
                      ? 'bg-amber-950/40 border-amber-500/70 ring-1 ring-amber-500/40'
                      : 'bg-slate-950/70 border-slate-800 hover:border-slate-700'
                  }`}
                >
                  <div className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                    botType === 'reaction' ? 'bg-amber-500/20 text-amber-400' : 'bg-slate-900 text-slate-500'
                  }`}>
                    <Flame className="w-5 h-5" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-white">
                        {lang === 'bn' ? 'অটো-রিয়্যাকশন বট' : 'Auto-Reaction Bot'}
                      </span>
                      {botType === 'reaction' && (
                        <Check className="w-4 h-4 text-amber-400 shrink-0" />
                      )}
                    </div>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      {lang === 'bn'
                        ? 'গ্রুপ ও চ্যানেল পোস্টে অটো ইমোজি রিয়্যাকশন'
                        : 'Auto emoji reactions on groups & channels'}
                    </p>
                  </div>
                </button>
              </div>
            </div>

            {/* Reaction Bot Emoji Configuration */}
            {botType === 'reaction' && (
              <div className="bg-slate-950/80 border border-amber-500/25 rounded-xl p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="text-xs font-semibold text-amber-300 flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5" />
                      {lang === 'bn'
                        ? 'রিয়্যাকশন ইমোজি নির্বাচন করুন (Telegram Standard Emojis):'
                        : 'Choose Reaction Emojis (Telegram Standard):'}
                    </span>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      {lang === 'bn'
                        ? 'শুধু Telegram-এর অনুমোদিত ইমোজি ব্যবহার করা যায় — মেসেজ এলে এখান থেকে র‍্যান্ডম একটি বসবে।'
                        : 'Only standard Telegram reaction emojis are accepted by the API; one is picked randomly per post.'}
                    </p>
                  </div>

                  <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer select-none bg-slate-900 px-2.5 py-1.5 rounded-lg border border-slate-800">
                    <input
                      type="checkbox"
                      checked={isBigReaction}
                      onChange={(e) => setIsBigReaction(e.target.checked)}
                      className="accent-amber-500 rounded cursor-pointer"
                    />
                    <span>{lang === 'bn' ? 'বড় এনিমেশন (is_big)' : 'Big animation (is_big)'}</span>
                  </label>
                </div>

                <div className="flex flex-wrap gap-2">
                  {STANDARD_TELEGRAM_REACTIONS.map((emoji) => {
                    const active = selectedReactions.includes(emoji);
                    return (
                      <button
                        key={emoji}
                        type="button"
                        onClick={() => toggleReactionEmoji(emoji)}
                        className={`px-3 py-1.5 rounded-lg text-base transition cursor-pointer border ${
                          active
                            ? 'bg-amber-500/20 border-amber-500/60 shadow-sm scale-105'
                            : 'bg-slate-900 border-slate-800 opacity-45 hover:opacity-80'
                        }`}
                      >
                        {emoji}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="text-sm font-semibold text-slate-200 flex items-center gap-2">
                  <Bot className="w-4 h-4 text-emerald-400" />
                  {lang === 'bn' ? 'টেলিগ্রাম বট টোকেন দিন (Telegram Bot Token):' : 'Enter Telegram Bot Token:'}
                </label>
                <button
                  type="button"
                  onClick={handlePaste}
                  className="text-xs text-sky-400 hover:text-sky-300 inline-flex items-center gap-1 cursor-pointer"
                >
                  <ClipboardPaste className="w-3.5 h-3.5" />
                  {lang === 'bn' ? 'পেস্ট করুন' : 'Paste'}
                </button>
              </div>

              <div className="relative">
                <input
                  type="text"
                  value={tokenInput}
                  onChange={(e) => {
                    setTokenInput(e.target.value);
                    if (activationError) setActivationError(null);
                  }}
                  placeholder="e.g. 123456789:ABCdefGhIJKlmNoPQRsTUVwxyZ"
                  className="w-full bg-slate-950 border border-slate-700/80 rounded-xl px-4 py-3.5 font-mono text-sm text-emerald-200 placeholder-slate-600 focus:outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 transition shadow-inner"
                />
              </div>

              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
                <span className="flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  {lang === 'bn'
                    ? 'কোনো এনভায়রনমেন্ট ভ্যারিয়েবল লাগবে না — ওয়েব থেকেই সরাসরি টোকেন সেট হয়।'
                    : 'No environment variable needed — set your bot token directly from the web.'}
                </span>

                <button
                  type="button"
                  onClick={() => {
                    setTokenInput('7123456789:AAHTestTokenPreviewForTelegramBotXYZ');
                  }}
                  className="text-[11px] text-sky-400 hover:underline cursor-pointer"
                >
                  {lang === 'bn' ? 'নমুনা ফরম্যাট' : 'Sample Format'}
                </button>
              </div>
            </div>

            {/* Error banner */}
            {activationError && (
              <div className="p-3.5 rounded-xl bg-rose-950/60 border border-rose-800/60 text-rose-300 text-xs flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                <span className="leading-relaxed">{activationError}</span>
              </div>
            )}

            {/* Submit Button */}
            <div className="pt-1">
              <button
                type="submit"
                disabled={isActivating || !tokenInput.trim()}
                className="w-full py-3.5 px-6 rounded-xl bg-gradient-to-r from-emerald-500 via-teal-500 to-sky-500 hover:from-emerald-400 hover:to-sky-400 text-white font-bold text-sm shadow-lg shadow-emerald-500/25 transition-all transform active:scale-[0.99] disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 cursor-pointer"
              >
                {isActivating ? (
                  <>
                    <RotateCw className="w-4 h-4 animate-spin" />
                    <span>{statusMessage || (lang === 'bn' ? 'বট চালু করা হচ্ছে...' : 'Starting bot...')}</span>
                  </>
                ) : isBotRunning ? (
                  <>
                    <Zap className="w-4 h-4 text-emerald-300" />
                    <span>
                      {lang === 'bn'
                        ? 'বট সচল রয়েছে — পুনরায় কানেক্ট করুন'
                        : 'Bot is Live — Reconnect / Restart'}
                    </span>
                  </>
                ) : activeBot ? (
                  <>
                    <Play className="w-4 h-4 fill-current text-white" />
                    <span>
                      {lang === 'bn'
                        ? 'বট পুনরায় চালু করুন (Resume Bot)'
                        : 'Resume Bot & Stream Logs'}
                    </span>
                  </>
                ) : (
                  <>
                    <Zap className="w-4 h-4" />
                    <span>
                      {lang === 'bn'
                        ? 'বট চালু করুন ও লাইভ লগ দেখুন (Start Bot & Stream Logs)'
                        : 'Start Bot & Stream Live Logs'}
                    </span>
                  </>
                )}
              </button>
            </div>
          </form>
        </div>

        {/* Active Bot Status Card (If running or configured) */}
        {activeBot && (
          <div className="max-w-4xl mx-auto animate-in fade-in slide-in-from-bottom-4 duration-300">
            <BotActiveCard
              botInfo={activeBot}
              token={tokenInput.trim()}
              botType={activeBotType}
              isPolling={isBotRunning}
              onStop={handleStopBot}
              onRestart={handleRestartBot}
              onDisconnect={handleDisconnectBot}
              lang={lang}
            />
          </div>
        )}

        {/* Feature Tabs Navigation */}
        <div className="max-w-5xl mx-auto pt-2">
          <div className="flex items-center justify-center gap-2 p-1.5 bg-slate-900 border border-slate-800 rounded-2xl max-w-2xl mx-auto overflow-x-auto">
            <button
              onClick={() => setActiveTab('logs')}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
                activeTab === 'logs'
                  ? 'bg-emerald-600 text-white shadow-md'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Terminal className="w-3.5 h-3.5" />
              <span>{lang === 'bn' ? 'লাইভ লগ (Live Logs)' : 'Live Logs'}</span>
            </button>

            <button
              onClick={() => setActiveTab('simulator')}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
                activeTab === 'simulator'
                  ? 'bg-sky-600 text-white shadow-md'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Play className="w-3.5 h-3.5" />
              <span>{lang === 'bn' ? 'চ্যাট টেস্ট' : 'Simulator'}</span>
            </button>

            <button
              onClick={() => setActiveTab('code')}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
                activeTab === 'code'
                  ? 'bg-sky-600 text-white shadow-md'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Code2 className="w-3.5 h-3.5" />
              <span>{lang === 'bn' ? 'JS কোড' : 'Code (JS)'}</span>
            </button>

            <button
              onClick={() => setActiveTab('guide')}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
                activeTab === 'guide'
                  ? 'bg-sky-600 text-white shadow-md'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <HelpCircle className="w-3.5 h-3.5" />
              <span>{lang === 'bn' ? 'বট তৈরি গাইড' : 'BotFather'}</span>
            </button>

            <button
              onClick={() => setActiveTab('cheat')}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
                activeTab === 'cheat'
                  ? 'bg-sky-600 text-white shadow-md'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {botType === 'reaction' ? (
                <Flame className="w-3.5 h-3.5" />
              ) : (
                <Calculator className="w-3.5 h-3.5" />
              )}
              <span>
                {botType === 'reaction'
                  ? lang === 'bn'
                    ? 'রিয়্যাকশন নিয়ম'
                    : 'Reaction Guide'
                  : lang === 'bn'
                  ? 'হিসাব তালিকা'
                  : 'Math Features'}
              </span>
            </button>
          </div>

          {/* Tab Content Display */}
          <div className="mt-6">
            {activeTab === 'logs' && (
              <div className="max-w-4xl mx-auto">
                <LiveLogViewer
                  lang={lang}
                  isBotRunning={isBotRunning}
                  botType={botType}
                  reactions={selectedReactions}
                />
              </div>
            )}

            {activeTab === 'simulator' && (
              <div className="max-w-2xl mx-auto">
                <div className="mb-3 text-center">
                  <span className="text-xs text-slate-400">
                    {botType === 'reaction'
                      ? lang === 'bn'
                        ? '💡 এখানে আপনি অটো-রিয়্যাকশন বটের /start এবং মেসেজ রিয়্যাকশন প্রিভিউ করতে পারেন:'
                        : '💡 Preview /start buttons and automatic emoji reactions directly in the browser:'
                      : lang === 'bn'
                      ? '💡 এখানে আপনি সরাসরি ক্যালকুলেটর বটের হিসাব টেস্ট করতে পারেন:'
                      : '💡 Test the calculator bot live directly inside the browser:'}
                  </span>
                </div>
                <TelegramSimulator
                  botName={activeBot?.first_name || (botType === 'reaction' ? 'Reaction Bot' : 'Calculator Bot')}
                  botUsername={activeBot?.username}
                  botType={botType}
                  reactions={selectedReactions}
                  lang={lang}
                />
              </div>
            )}

            {activeTab === 'code' && (
              <div className="max-w-4xl mx-auto">
                <JsCodeViewer
                  token={tokenInput.trim()}
                  botType={botType}
                  reactions={selectedReactions}
                  isBig={isBigReaction}
                  lang={lang}
                />
              </div>
            )}

            {activeTab === 'guide' && (
              <div className="max-w-4xl mx-auto">
                <BotFatherGuide lang={lang} />
              </div>
            )}

            {activeTab === 'cheat' && (
              <div className="max-w-5xl mx-auto">
                {botType === 'reaction' ? (
                  <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-5 shadow-xl">
                    <div className="flex items-center gap-3 border-b border-slate-800 pb-4">
                      <div className="w-10 h-10 rounded-xl bg-amber-500/20 text-amber-400 flex items-center justify-center">
                        <Flame className="w-5 h-5" />
                      </div>
                      <div>
                        <h3 className="text-base font-bold text-white">
                          {lang === 'bn'
                            ? 'টেলিগ্রাম রিয়্যাকশন বট ব্যবহারের নিয়ম ও অনুমতি'
                            : 'Telegram Reaction Bot Setup & Permissions'}
                        </h3>
                        <p className="text-xs text-slate-400">
                          {lang === 'bn'
                            ? 'গ্রুপ এবং চ্যানেলে সঠিকভাবে অটো-রিয়্যাকশন পাওয়ার জন্য নিচের ধাপগুলো অনুসরণ করুন:'
                            : 'Follow these requirements so Telegram delivers reactions without permission errors:'}
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                      <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-4 space-y-2">
                        <h4 className="font-bold text-amber-300">
                          {lang === 'bn' ? '১. অবশ্যই Admin বানাতে হবে' : '1. Admin Permission Required'}
                        </h4>
                        <p className="text-slate-300 leading-relaxed">
                          {lang === 'bn'
                            ? 'রিয়্যাকশন কাজ করার জন্য বটকে গ্রুপ বা চ্যানেলে অবশ্যই Admin বানাতে হবে (চ্যানেলে অন্তত "Post Messages" রাইট সহ)। শুধু সাধারণ মেম্বার হিসেবে থাকলে রিয়্যাকশন কাজ করবে না।'
                            : 'The bot must be an Admin in your group or channel (with at least "Post Messages" permission in channels). Normal member bots cannot call setMessageReaction.'}
                        </p>
                      </div>

                      <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-4 space-y-2">
                        <h4 className="font-bold text-emerald-300">
                          {lang === 'bn' ? '২. দ্রুত অ্যাড করার /start বাটন' : '2. /start Add-to-Group & Channel'}
                        </h4>
                        <p className="text-slate-300 leading-relaxed">
                          {lang === 'bn'
                            ? 'বটকে প্রাইভেট চ্যাটে /start পাঠালে সরাসরি "➕ Add to Group" ও "📢 Add to Channel" ইনলাইন বাটন পাবেন, যেখান থেকে এক ক্লিকেই বট অ্যাড করা যাবে।'
                            : 'Sending /start to the bot replies with one-click "➕ Add to Group" and "📢 Add to Channel" buttons.'}
                        </p>
                      </div>

                      <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-4 space-y-2">
                        <h4 className="font-bold text-sky-300">
                          {lang === 'bn' ? '৩. স্ট্যান্ডার্ড রিয়্যাকশন ইমোজি' : '3. Standard Telegram Emojis Only'}
                        </h4>
                        <p className="text-slate-300 leading-relaxed">
                          {lang === 'bn'
                            ? 'Telegram Bot API শুধু অনুমোদিত স্ট্যান্ডার্ড ইমোজি (যেমন 🔥 😍 ❤️ 👍 🤩 🎉 ⚡ 🥰) সাপোর্ট করে। কাস্টম বা নন-স্ট্যান্ডার্ড ইমোজি দিলে API রিজেক্ট করে।'
                            : 'Telegram only permits standard reaction emojis in setMessageReaction. All emojis in the selector above are standard-compatible.'}
                        </p>
                      </div>

                      <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-4 space-y-2">
                        <h4 className="font-bold text-purple-300">
                          {lang === 'bn' ? '৪. অটো রিট্রাই (BadRequest Safe)' : '4. Automatic Retry Protection'}
                        </h4>
                        <p className="text-slate-300 leading-relaxed">
                          {lang === 'bn'
                            ? 'নতুন পোস্টের ক্ষেত্রে মাঝেমধ্যে "message to react not found" এরর এলে বট ৬০০ms অপেক্ষা করে স্বয়ংক্রিয়ভাবে দ্বিতীয়বার চেষ্টা করে।'
                            : 'When a brand-new post has not finished registering on Telegram servers, the bot waits 600ms and automatically retries once.'}
                        </p>
                      </div>
                    </div>
                  </div>
                ) : (
                  <MathCheatSheet lang={lang} />
                )}
              </div>
            )}
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-900 bg-slate-950/90 py-6 text-center text-xs text-slate-500">
        <div className="max-w-7xl mx-auto px-4 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
            <span>Bot Builder • Telegram Calculator & Reaction Bot Studio</span>
          </div>
          <div>
            <span>Runs as long as this webpage is open • Live Telemetry • Zero Env Required</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
