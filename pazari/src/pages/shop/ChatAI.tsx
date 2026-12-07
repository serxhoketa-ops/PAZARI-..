import React, { useEffect, useRef, useState } from 'react';
import type { ChatThread, ChatMessage } from '../../types';
import { useApp, getShop, saveThread, updateShop } from '../../store/store';
import { generateReply, generateReplySmart, checkAvailability, extractDates, findItem } from '../../lib/ai';
import { cx, uid, fmtDateTime } from '../../lib/format';
import { Card, Field, Input, TextArea, Badge } from '../../ui/kit';

const CHANNELS: Record<string, string> = { instagram: '📸 Instagram', whatsapp: '📲 WhatsApp', faqja: '🌐 Faqja' };

export default function ChatAI() {
  const db = useApp();
  const shop = getShop();
  const [activeId, setActiveId] = useState<string>('');
  const [text, setText] = useState('');
  const [simName, setSimName] = useState('');
  const [simText, setSimText] = useState('');
  const [aiKey, setAiKey] = useState(shop?.aiKey || '');
  const [thinking, setThinking] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  void db;

  useEffect(() => {
    if (!activeId && shop?.chats.length) setActiveId(shop.chats[0].id);
  }, [shop?.chats, activeId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  });

  if (!shop) return null;
  const thread = shop.chats.find((c) => c.id === activeId) || null;

  function pushMessage(t: ChatThread, msg: ChatMessage): ChatThread {
    const updated = { ...t, messages: [...t.messages, msg], unread: msg.from === 'klient' ? t.unread + 1 : 0 };
    saveThread(shop!.id, updated);
    return updated;
  }

  /** Mesazh klienti → përgjigje automatike AI nëse është aktiv */
  async function clientMessage(t: ChatThread, textIn: string) {
    let cur = pushMessage(t, { id: uid('m'), from: 'klient', text: textIn, at: new Date().toISOString() });
    if (cur.autoReply) {
      setThinking(true);
      const reply = await generateReplySmart(shop!, textIn);
      setThinking(false);
      cur = pushMessage(cur, { id: uid('m'), from: 'ai', text: reply, at: new Date().toISOString() });
    }
    return cur;
  }

  async function sendManual() {
    if (!thread || !text.trim()) return;
    pushMessage(thread, { id: uid('m'), from: 'dyqan', text: text.trim(), at: new Date().toISOString() });
    setText('');
  }

  function newThread() {
    const name = simName.trim() || 'Klient i ri';
    const t: ChatThread = {
      id: uid('chat'),
      name,
      phone: '',
      channel: 'faqja',
      avatar: name.slice(0, 1).toUpperCase(),
      unread: 0,
      autoReply: true,
      messages: [],
      createdAt: new Date().toISOString()
    };
    saveThread(shop!.id, t);
    setActiveId(t.id);
    setSimName('');
  }

  /** Demo: simulon një mesazh klienti që hyn nga Instagram/Faqja */
  async function simulate() {
    const textIn = simText.trim() || 'Përshëndetje! A është i lirë fustani F-001 për 15 nëntor?';
    let t = thread;
    if (!t) {
      const name = simName.trim() || 'Klient Demo';
      t = {
        id: uid('chat'),
        name,
        phone: '069 000 0000',
        channel: 'instagram',
        avatar: name.slice(0, 1).toUpperCase(),
        unread: 0,
        autoReply: true,
        messages: [],
        createdAt: new Date().toISOString()
      };
      saveThread(shop!.id, t);
      setActiveId(t.id);
      t = shop!.chats.find((c) => c.id === t!.id) || t;
    }
    await clientMessage(t, textIn);
    setSimText('');
    setSimName('');
  }

  // Demo i shpejtë i disponueshmërisë
  const demoItem = shop.items[0];
  const demoDates = extractDates('nesër');
  const demoAv = demoItem ? checkAvailability(demoItem, demoDates.from, demoDates.to, shop.reservations) : null;

  return (
    <div className="space-y-5 fade-up">
      {/* Paneli i AI */}
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="section-title">Chat AI — asistenti automatik</h2>
            <p className="text-zinc-500 text-sm mt-1">
              Shikon çdo mesazh, kontrollon në kohë reale a është i lirë artikulli dhe i kthen përgjigje klientit automatikisht.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              className={cx('btn', shop.aiEnabled ? 'bg-emerald-600 text-white' : 'btn-ghost')}
              onClick={() => updateShop(shop.id, { aiEnabled: !shop.aiEnabled })}
            >
              {shop.aiEnabled ? '🤖 AI: AKTIV' : '🤖 AI: ÇFARË'}
            </button>
          </div>
        </div>

        {/* Demo i disponueshmërisë — çfarë sheh AI */}
        {demoItem && demoAv && (
          <div className="mt-4 rounded-2xl border border-zinc-200 bg-zinc-50 p-4 text-sm">
            <div className="font-bold text-zinc-700 mb-1">🧭 Çfarë sheh AI-ja tani (të dhëna reale):</div>
            <div className="text-zinc-600">
              {demoItem.code} {demoItem.name} — {demoAv.free ? '✅ i lirë' : '❌ ' + demoAv.reason} për nesër. · {shop.items.filter((i) => i.status === 'lire').length} artikuj të lirë
              nga {shop.items.length} gjithsej.
            </div>
          </div>
        )}
      </Card>

      <div className="grid lg:grid-cols-[320px,1fr] gap-5">
        {/* Lista e bisedave */}
        <Card className="!p-0 overflow-hidden">
          <div className="p-4 border-b border-zinc-100">
            <div className="font-bold">Bisedat ({shop.chats.length})</div>
          </div>
          <div className="max-h-[520px] overflow-y-auto">
            {shop.chats.length === 0 && <div className="p-6 text-center text-zinc-400 text-sm">Asnjë bisedë akoma.</div>}
            {shop.chats.map((c) => (
              <button
                key={c.id}
                onClick={() => {
                  setActiveId(c.id);
                  if (c.unread > 0) saveThread(shop.id, { ...c, unread: 0 });
                }}
                className={cx('w-full text-left px-4 py-3 border-b border-zinc-50 hover:bg-zinc-50', activeId === c.id && 'bg-wine-50')}
              >
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-wine-600 text-white flex items-center justify-center font-bold">{c.avatar}</div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <div className="font-semibold text-sm truncate">{c.name}</div>
                      {c.unread > 0 && <span className="pill-wine">{c.unread}</span>}
                    </div>
                    <div className="text-xs text-zinc-400 truncate">{c.messages[c.messages.length - 1]?.text || '—'}</div>
                  </div>
                </div>
                <div className="text-[10px] text-zinc-400 mt-1">{CHANNELS[c.channel]}</div>
              </button>
            ))}
          </div>
        </Card>

        {/* Biseda aktive */}
        <Card className="flex flex-col min-h-[560px]">
          {!thread ? (
            <div className="flex-1 flex items-center justify-center text-zinc-400">Zgjidhni një bisedë ose simuloni një mesazh.</div>
          ) : (
            <>
              <div className="flex items-center justify-between gap-3 pb-4 border-b border-zinc-100">
                <div>
                  <div className="font-bold">{thread.name}</div>
                  <div className="text-xs text-zinc-500">
                    {CHANNELS[thread.channel]} {thread.phone && `· ${thread.phone}`}
                  </div>
                </div>
                <button
                  className={cx('btn text-xs', thread.autoReply ? 'bg-emerald-600 text-white' : 'btn-ghost')}
                  onClick={() => saveThread(shop.id, { ...thread, autoReply: !thread.autoReply })}
                >
                  {thread.autoReply ? 'Përgjigje automatike: PO' : 'Përgjigje automatike: JO'}
                </button>
              </div>

              <div className="flex-1 overflow-y-auto space-y-3 py-4 max-h-[380px]">
                {thread.messages.map((m) => (
                  <div key={m.id} className={cx('flex', m.from === 'klient' ? 'justify-start' : 'justify-end')}>
                    <div
                      className={cx(
                        'max-w-[80%] rounded-2xl px-4 py-2.5 text-sm whitespace-pre-wrap',
                        m.from === 'klient'
                          ? 'bg-zinc-100 text-zinc-800'
                          : m.from === 'ai'
                          ? 'bg-wine-600 text-white'
                          : 'bg-emerald-600 text-white'
                      )}
                    >
                      {m.from === 'ai' && <div className="text-[10px] opacity-70 font-semibold mb-0.5">🤖 AUTOMATIKE</div>}
                      {m.text}
                      <div className={cx('text-[10px] mt-1', m.from === 'klient' ? 'text-zinc-400' : 'opacity-70')}>{fmtDateTime(m.at)}</div>
                    </div>
                  </div>
                ))}
                {thinking && (
                  <div className="flex justify-end">
                    <div className="bg-wine-100 text-wine-700 rounded-2xl px-4 py-2.5 text-sm">🤖 Duke menduar…</div>
                  </div>
                )}
                <div ref={bottomRef} />
              </div>

              <div className="flex gap-2 pt-3 border-t border-zinc-100">
                <Input
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  placeholder="Shkruani përgjigjen tuaj…"
                  onKeyDown={(e) => e.key === 'Enter' && void sendManual()}
                />
                <button className="btn-primary" onClick={sendManual}>
                  Dërgo
                </button>
              </div>
            </>
          )}
        </Card>
      </div>

      {/* Simulimi / konfigurimi */}
      <div className="grid lg:grid-cols-2 gap-5">
        <Card>
          <h3 className="font-bold mb-1">Simulo një mesazh klienti</h3>
          <p className="text-zinc-500 text-sm mb-4">
            Provoni si reagon AI: shkruani diçka si <i>"A është i lirë F-001 më 15 nëntor?"</i> — AI kontrollon kalendarin real.
          </p>
          <div className="space-y-3">
            <Field label="Emri i klientit">
              <Input value={simName} onChange={(e) => setSimName(e.target.value)} placeholder="p.sh. Elira" />
            </Field>
            <Field label="Mesazhi">
              <TextArea value={simText} onChange={(e) => setSimText(e.target.value)} placeholder="A është i lirë fustani F-002 për nesër?" />
            </Field>
            <button className="btn-primary" onClick={simulate}>
              🤖 Dërgo dhe lejo AI-në të përgjigjet
            </button>
          </div>
        </Card>

        <Card>
          <h3 className="font-bold mb-1">Konfigurimi i AI</h3>
          <p className="text-zinc-500 text-sm mb-4">
            Pa çelës, përgjigjet gjenerohen nga motori i brendshëm (kontroll real i disponueshmërisë, falas). Me një çelës OpenAI,
            përgjigjet bëhen edhe më natyrale.
          </p>
          <Field label="OpenAI API Key (opsional)">
            <Input value={aiKey} onChange={(e) => setAiKey(e.target.value)} type="password" placeholder="sk-…" />
          </Field>
          <button className="btn-primary mt-3" onClick={() => updateShop(shop.id, { aiKey })}>
            Ruaj
          </button>
          <div className="mt-4 rounded-xl bg-zinc-50 border border-zinc-200 p-4 text-xs text-zinc-600 space-y-1">
            <div>✅ Kontroll i disponueshmërisë sipas datave (rezervimet reale)</div>
            <div>✅ Përgjigje për çmime, orare, adresë, rezervime</div>
            <div>✅ Gjuhë shqipe, me emrin dhe kontaktin e dyqanit</div>
            <div>✅ Punon me Instagram, WhatsApp dhe faqen publike</div>
          </div>
        </Card>
      </div>
    </div>
  );
}
