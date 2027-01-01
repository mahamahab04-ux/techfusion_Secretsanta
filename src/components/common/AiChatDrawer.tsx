import React, { useEffect, useRef, useState } from 'react';
import { Bot, Send, Sparkles, User, X } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { hasGeminiKey, streamClaimsAssistant } from '../../services/gemini';
import type { ChatMessage } from '../../types';
import { uid } from '../../utils/format';

const QUICK_PROMPTS = [
  'Is my vehicle safe to drive?',
  'How do you detect spam & false plates?',
  'Should I claim or pay out-of-pocket?',
  'What documents are needed for PDF claim?',
];

export const AiChatDrawer: React.FC = () => {
  const { chatOpen, setChatOpen, activeVehicle, activeClaimForFlow, cartTotalInr } = useApp();
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      text: 'Hi! I’m your **AutoScan AI Safety & Claims Advisor**. Ask me whether your vehicle is safe to drive, how spam/plate verification works, NCB impact, or repair costs in ₹.',
      timestamp: new Date().toISOString(),
    },
  ]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [prevId, setPrevId] = useState<string | undefined>(undefined);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, chatOpen]);

  if (!chatOpen) return null;

  const sendMessage = async (textToSend?: string) => {
    const prompt = (textToSend ?? input).trim();
    if (!prompt || sending) return;
    setInput('');

    const userMsg: ChatMessage = {
      id: uid('msg'),
      role: 'user',
      text: prompt,
      timestamp: new Date().toISOString(),
    };
    const botId = uid('msg');
    setMessages((prev) => [
      ...prev,
      userMsg,
      { id: botId, role: 'assistant', text: '', timestamp: new Date().toISOString() },
    ]);
    setSending(true);

    try {
      const result = await streamClaimsAssistant({
        prompt,
        previousInteractionId: prevId,
        vehicle: activeVehicle,
        activeClaim: activeClaimForFlow,
        cartTotalInr,
        onDelta: (chunk) => {
          setMessages((prev) =>
            prev.map((m) => (m.id === botId ? { ...m, text: m.text + chunk } : m))
          );
        },
      });
      if (result.interactionId) setPrevId(result.interactionId);
    } catch (err) {
      setMessages((prev) =>
        prev.map((m) =>
          m.id === botId
            ? {
                ...m,
                text: `Unable to reach assistant (${err instanceof Error ? err.message : 'error'}).`,
              }
            : m
        )
      );
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="fixed inset-y-0 right-0 z-50 flex w-full max-w-md flex-col border-l border-[#EAE1CC] bg-white shadow-2xl dark:border-white/10 dark:bg-obsidian-900">
      <div className="flex items-center justify-between border-b border-[#EAE1CC] px-5 py-4 dark:border-white/10">
        <div className="flex items-center gap-3">
          <div className="cobalt-gradient flex h-9 w-9 items-center justify-center rounded-xl text-white">
            <Sparkles className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-onyx-900 dark:text-white">AutoScan AI Assistant</h3>
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              {hasGeminiKey() ? 'Live · gemini-helium' : 'Instant Smart Advisor'}
            </p>
          </div>
        </div>
        <button
          onClick={() => setChatOpen(false)}
          className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-white/10"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <div className="flex-1 space-y-4 overflow-y-auto bg-[#FCFAF5] p-5 dark:bg-obsidian-950/60">
        {messages.map((m) => (
          <div
            key={m.id}
            className={`flex gap-2.5 ${m.role === 'user' ? 'flex-row-reverse' : 'flex-row'}`}
          >
            <div
              className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${
                m.role === 'user'
                  ? 'bg-gold-100 text-gold-700 dark:bg-cobalt-500/20 dark:text-cobalt-400'
                  : 'bg-slate-200 text-slate-700 dark:bg-white/10 dark:text-slate-200'
              }`}
            >
              {m.role === 'user' ? <User className="h-3.5 w-3.5" /> : <Bot className="h-3.5 w-3.5" />}
            </div>
            <div
              className={`max-w-[82%] whitespace-pre-wrap rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed ${
                m.role === 'user'
                  ? 'cobalt-gradient text-white shadow-sm'
                  : 'border border-[#EAE1CC] bg-white text-slate-800 shadow-sm dark:border-white/10 dark:bg-obsidian-850 dark:text-slate-200'
              }`}
            >
              {m.text || (sending ? 'Analyzing...' : '')}
            </div>
          </div>
        ))}
        <div ref={bottomRef} />
      </div>

      <div className="border-t border-[#EAE1CC] bg-white p-4 dark:border-white/10 dark:bg-obsidian-900">
        <div className="mb-3 flex flex-wrap gap-1.5">
          {QUICK_PROMPTS.map((qp) => (
            <button
              key={qp}
              onClick={() => sendMessage(qp)}
              disabled={sending}
              className="rounded-full border border-[#EAE1CC] bg-[#FCF9F2] px-2.5 py-1 text-[11px] font-medium text-slate-700 transition hover:border-gold-400 hover:bg-gold-100 hover:text-gold-700 disabled:opacity-50 dark:border-white/10 dark:bg-white/5 dark:text-slate-300"
            >
              {qp}
            </button>
          ))}
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendMessage();
          }}
          className="flex gap-2"
        >
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask about safety, spam checks, costs…"
            className="app-input flex-1 rounded-xl px-3.5 py-2.5 text-sm"
          />
          <button
            type="submit"
            disabled={sending || !input.trim()}
            className="cobalt-gradient flex h-10 w-10 items-center justify-center rounded-xl text-white disabled:opacity-40"
          >
            <Send className="h-4 w-4" />
          </button>
        </form>
      </div>
    </div>
  );
};
