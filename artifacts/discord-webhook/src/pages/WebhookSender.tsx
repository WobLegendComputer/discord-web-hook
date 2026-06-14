import { useState, useEffect, useRef, useCallback } from "react";
import { toast } from "sonner";
import {
  Trash2, Plus, Send, Webhook, ImageIcon, UserCircle2,
  ChevronDown, ChevronUp, LayoutTemplate, GripVertical, X,
  Clock, CalendarClock, CheckCircle2, XCircle,
  BookMarked, BookmarkPlus, FolderOpen, Copy, Pencil, Check,
  Download, Upload,
  Zap, Radio, History, Eraser, RotateCcw,
  Activity, Loader2,
} from "lucide-react";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from "@/components/ui/dialog";

// ─── Types ─────────────────────────────────────────────────────────────────

interface SavedWebhook { id: string; name: string; url: string; }

interface EmbedField { id: string; name: string; value: string; inline: boolean; }

interface Template {
  id: string;
  name: string;
  createdAt: number;
  username: string;
  avatarUrl: string;
  message: string;
  embedEnabled: boolean;
  embedTitle: string;
  embedDescription: string;
  embedColor: string;
  embedUrl: string;
  embedAuthorName: string;
  embedAuthorIcon: string;
  embedThumbnail: string;
  embedImage: string;
  embedFooter: string;
  embedFields: EmbedField[];
}

interface ScheduledMessage {
  id: string;
  webhookUrl: string;
  webhookName: string;
  scheduledAt: number;
  payload: Record<string, unknown>;
  previewText: string;
  status: "pending" | "sent" | "failed";
  error?: string;
  firedAt?: number;
}

interface SentRecord {
  id: string;
  webhookName: string;
  webhookUrl: string;
  sentAt: number;
  previewText: string;
  payload: Record<string, unknown>;
  status: "success" | "failed";
  error?: string;
  scheduled?: boolean;
}

// ─── Storage ────────────────────────────────────────────────────────────────

const WEBHOOKS_KEY  = "discord_webhooks";
const SCHEDULE_KEY  = "discord_scheduled";

function loadWebhooks(): SavedWebhook[] {
  try { return JSON.parse(localStorage.getItem(WEBHOOKS_KEY) ?? "[]"); } catch { return []; }
}
function saveWebhooks(h: SavedWebhook[]) { localStorage.setItem(WEBHOOKS_KEY, JSON.stringify(h)); }

function loadScheduled(): ScheduledMessage[] {
  try { return JSON.parse(localStorage.getItem(SCHEDULE_KEY) ?? "[]"); } catch { return []; }
}
function saveScheduled(s: ScheduledMessage[]) { localStorage.setItem(SCHEDULE_KEY, JSON.stringify(s)); }

const TEMPLATES_KEY = "discord_templates";
function loadTemplates(): Template[] {
  try { return JSON.parse(localStorage.getItem(TEMPLATES_KEY) ?? "[]"); } catch { return []; }
}
function saveTemplates(t: Template[]) { localStorage.setItem(TEMPLATES_KEY, JSON.stringify(t)); }

const HISTORY_KEY = "discord_send_history";
const HISTORY_MAX = 100;
function loadHistory(): SentRecord[] {
  try { return JSON.parse(localStorage.getItem(HISTORY_KEY) ?? "[]"); } catch { return []; }
}
function saveHistory(h: SentRecord[]) { localStorage.setItem(HISTORY_KEY, JSON.stringify(h)); }

// ─── Helpers ────────────────────────────────────────────────────────────────

const PRESET_COLORS = [
  { label: "Discord Blurple", hex: "#5865F2" },
  { label: "Green",           hex: "#57F287" },
  { label: "Yellow",          hex: "#FEE75C" },
  { label: "Red",             hex: "#ED4245" },
  { label: "Fuchsia",         hex: "#EB459E" },
  { label: "White",           hex: "#FFFFFF" },
  { label: "Dark Gray",       hex: "#2B2D31" },
];

function hexToInt(hex: string) { return parseInt(hex.replace("#", ""), 16); }
function newField(): EmbedField { return { id: crypto.randomUUID(), name: "", value: "", inline: false }; }

function localDatetimeMin() {
  const d = new Date(Date.now() + 60_000);
  d.setSeconds(0, 0);
  return d.toISOString().slice(0, 16);
}

function fmtDatetime(ts: number) {
  return new Date(ts).toLocaleString(undefined, {
    month: "short", day: "numeric", hour: "2-digit", minute: "2-digit",
  });
}

function timeUntil(ts: number) {
  const diff = ts - Date.now();
  if (diff <= 0) return "now";
  const m = Math.floor(diff / 60_000);
  const h = Math.floor(m / 60);
  const d = Math.floor(h / 24);
  if (d > 0) return `in ${d}d ${h % 24}h`;
  if (h > 0) return `in ${h}h ${m % 60}m`;
  return `in ${m}m`;
}

const inputCls =
  "w-full h-10 px-3 rounded-md bg-muted border border-transparent text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition";
const labelCls =
  "block text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2";

// ─── Component ──────────────────────────────────────────────────────────────

export default function WebhookSender() {
  // webhooks
  const [webhooks, setWebhooks]         = useState<SavedWebhook[]>(loadWebhooks);
  const [selectedId, setSelectedId]     = useState<string>("");
  const [broadcastMode, setBroadcastMode] = useState(false);
  const [selectedIds, setSelectedIds]   = useState<Set<string>>(new Set());
  const [addOpen, setAddOpen]           = useState(false);
  const [newName, setNewName]           = useState("");
  const [newUrl, setNewUrl]             = useState("");
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null);

  // webhook health status
  const [webhookStatus, setWebhookStatus] = useState<Record<string, "checking" | "ok" | "error">>({});

  // sender fields
  const [username, setUsername]     = useState("");
  const [avatarUrl, setAvatarUrl]   = useState("");
  const [avatarErr, setAvatarErr]   = useState(false);
  const [message, setMessage]       = useState("");
  const [sending, setSending]       = useState(false);

  // embed
  const [embedEnabled, setEmbedEnabled]         = useState(false);
  const [embedOpen, setEmbedOpen]               = useState(true);
  const [embedTitle, setEmbedTitle]             = useState("");
  const [embedDescription, setEmbedDescription] = useState("");
  const [embedColor, setEmbedColor]             = useState("#5865F2");
  const [embedColorHex, setEmbedColorHex]       = useState("#5865F2");
  const [embedUrl, setEmbedUrl]                 = useState("");
  const [embedAuthorName, setEmbedAuthorName]   = useState("");
  const [embedAuthorIcon, setEmbedAuthorIcon]   = useState("");
  const [embedThumbnail, setEmbedThumbnail]     = useState("");
  const [embedImage, setEmbedImage]             = useState("");
  const [embedFooter, setEmbedFooter]           = useState("");
  const [embedFields, setEmbedFields]           = useState<EmbedField[]>([]);

  // templates
  const [templates, setTemplates]           = useState<Template[]>(loadTemplates);
  const [templatesOpen, setTemplatesOpen]   = useState(true);
  const [saveTemplateOpen, setSaveTemplateOpen] = useState(false);
  const [templateName, setTemplateName]     = useState("");
  const [renamingId, setRenamingId]         = useState<string | null>(null);
  const [renameValue, setRenameValue]       = useState("");

  // scheduling
  const [scheduleEnabled, setScheduleEnabled] = useState(false);
  const [scheduleDatetime, setScheduleDatetime] = useState(localDatetimeMin);
  const [scheduled, setScheduled] = useState<ScheduledMessage[]>(loadScheduled);
  const [scheduleOpen, setScheduleOpen] = useState(true);
  const [ticker, setTicker] = useState(0);
  const timerRef   = useRef<ReturnType<typeof setInterval> | null>(null);
  const importRef  = useRef<HTMLInputElement | null>(null);

  // send history
  const [sentHistory, setSentHistory] = useState<SentRecord[]>(loadHistory);
  const [historyOpen, setHistoryOpen] = useState(true);

  // ── persist webhooks ──
  useEffect(() => {
    saveWebhooks(webhooks);
    if (selectedId && !webhooks.find((w) => w.id === selectedId)) {
      setSelectedId(webhooks[0]?.id ?? "");
    }
  }, [webhooks]);

  // ── persist scheduled ──
  useEffect(() => { saveScheduled(scheduled); }, [scheduled]);

  // ── persist templates ──
  useEffect(() => { saveTemplates(templates); }, [templates]);

  // ── persist history ──
  useEffect(() => { saveHistory(sentHistory); }, [sentHistory]);

  // ── polling loop (every 10s) ──
  useEffect(() => {
    timerRef.current = setInterval(() => setTicker((t) => t + 1), 10_000);
    return () => { if (timerRef.current) clearInterval(timerRef.current); };
  }, []);

  // ── fire due messages on each tick ──
  useEffect(() => {
    const now = Date.now();
    const due = scheduled.filter((s) => s.status === "pending" && s.scheduledAt <= now);
    if (due.length === 0) return;

    due.forEach(async (msg) => {
      try {
        const res = await fetch(msg.webhookUrl, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(msg.payload),
        });
        const ok = res.ok || res.status === 204;
        const firedAt = Date.now();
        setScheduled((prev) =>
          prev.map((s) =>
            s.id === msg.id
              ? { ...s, status: ok ? "sent" : "failed", firedAt,
                  error: ok ? undefined : `HTTP ${res.status}` }
              : s
          )
        );
        setSentHistory((prev) => [{
          id: crypto.randomUUID(),
          webhookName: msg.webhookName,
          webhookUrl: msg.webhookUrl,
          sentAt: firedAt,
          previewText: msg.previewText,
          payload: msg.payload,
          status: ok ? "success" : "failed",
          error: ok ? undefined : `HTTP ${res.status}`,
          scheduled: true,
        }, ...prev].slice(0, HISTORY_MAX));
        if (ok) toast.success(`Scheduled message sent to ${msg.webhookName}!`);
        else toast.error(`Scheduled send failed for ${msg.webhookName}`);
      } catch {
        const firedAt = Date.now();
        setScheduled((prev) =>
          prev.map((s) =>
            s.id === msg.id ? { ...s, status: "failed", firedAt, error: "Network error" } : s
          )
        );
        setSentHistory((prev) => [{
          id: crypto.randomUUID(),
          webhookName: msg.webhookName,
          webhookUrl: msg.webhookUrl,
          sentAt: firedAt,
          previewText: msg.previewText,
          payload: msg.payload,
          status: "failed",
          error: "Network error",
          scheduled: true,
        }, ...prev].slice(0, HISTORY_MAX));
        toast.error(`Network error sending to ${msg.webhookName}`);
      }
    });
  }, [ticker]);

  const selectedWebhook = webhooks.find((w) => w.id === selectedId);
  const activeWebhooks  = broadcastMode
    ? webhooks.filter((w) => selectedIds.has(w.id))
    : selectedWebhook ? [selectedWebhook] : [];

  const toggleBroadcastId = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };

  const toggleSelectAll = () => {
    if (selectedIds.size === webhooks.length) setSelectedIds(new Set());
    else setSelectedIds(new Set(webhooks.map((w) => w.id)));
  };

  // ── build payload from current form state ──
  const buildPayload = (forEmbed = true): Record<string, unknown> => {
    const hasMessage = message.trim().length > 0;
    const hasEmbed   = embedEnabled && forEmbed &&
      (embedTitle.trim() || embedDescription.trim() || embedFields.length > 0);

    const payload: Record<string, unknown> = {};
    if (hasMessage) payload.content = message.trim();
    if (username.trim()) payload.username = username.trim();
    if (avatarUrl.trim()) payload.avatar_url = avatarUrl.trim();

    if (hasEmbed) {
      const embed: Record<string, unknown> = {};
      if (embedTitle.trim()) embed.title = embedTitle.trim();
      if (embedDescription.trim()) embed.description = embedDescription.trim();
      if (embedUrl.trim()) embed.url = embedUrl.trim();
      embed.color = hexToInt(embedColor);
      if (embedAuthorName.trim()) {
        embed.author = { name: embedAuthorName.trim(),
          ...(embedAuthorIcon.trim() ? { icon_url: embedAuthorIcon.trim() } : {}) };
      }
      if (embedThumbnail.trim()) embed.thumbnail = { url: embedThumbnail.trim() };
      if (embedImage.trim())     embed.image     = { url: embedImage.trim() };
      if (embedFooter.trim())    embed.footer    = { text: embedFooter.trim() };
      embed.timestamp = new Date().toISOString();
      const vf = embedFields.filter((f) => f.name.trim() && f.value.trim());
      if (vf.length > 0) embed.fields = vf.map((f) => ({ name: f.name.trim(), value: f.value.trim(), inline: f.inline }));
      payload.embeds = [embed];
    }
    return payload;
  };

  const hasContent =
    message.trim().length > 0 ||
    (embedEnabled && (embedTitle.trim() || embedDescription.trim() || embedFields.length > 0));

  const canSend = activeWebhooks.length > 0 && !sending && hasContent && message.length <= 2000;

  // ── add / delete webhooks ──
  const handleAddWebhook = () => {
    const trimName = newName.trim();
    const trimUrl  = newUrl.trim();
    if (!trimName || !trimUrl) { toast.error("Fill in both name and URL."); return; }
    if (!trimUrl.startsWith("https://discord.com/api/webhooks/") &&
        !trimUrl.startsWith("https://discordapp.com/api/webhooks/")) {
      toast.error("That doesn't look like a valid Discord webhook URL.");
      return;
    }
    const hook: SavedWebhook = { id: crypto.randomUUID(), name: trimName, url: trimUrl };
    setWebhooks((prev) => [...prev, hook]);
    setSelectedId(hook.id);
    setNewName(""); setNewUrl(""); setAddOpen(false);
    toast.success(`Webhook "${trimName}" saved.`);
  };

  const handleDelete = (id: string) => {
    const hook = webhooks.find((w) => w.id === id);
    setWebhooks((prev) => prev.filter((w) => w.id !== id));
    setDeleteTarget(null);
    toast.success(`Webhook "${hook?.name}" removed.`);
  };

  // ── templates ──
  const handleSaveTemplate = () => {
    const trimName = templateName.trim();
    if (!trimName) { toast.error("Give the template a name."); return; }
    const tpl: Template = {
      id: crypto.randomUUID(),
      name: trimName,
      createdAt: Date.now(),
      username, avatarUrl, message,
      embedEnabled, embedTitle, embedDescription, embedColor,
      embedUrl, embedAuthorName, embedAuthorIcon,
      embedThumbnail, embedImage, embedFooter,
      embedFields: embedFields.map((f) => ({ ...f, id: crypto.randomUUID() })),
    };
    setTemplates((prev) => [...prev, tpl]);
    setTemplateName("");
    setSaveTemplateOpen(false);
    toast.success(`Template "${trimName}" saved.`);
  };

  const handleLoadTemplate = (tpl: Template) => {
    setUsername(tpl.username);
    setAvatarUrl(tpl.avatarUrl); setAvatarErr(false);
    setMessage(tpl.message);
    setEmbedEnabled(tpl.embedEnabled);
    setEmbedOpen(true);
    setEmbedTitle(tpl.embedTitle);
    setEmbedDescription(tpl.embedDescription);
    setEmbedColor(tpl.embedColor); setEmbedColorHex(tpl.embedColor);
    setEmbedUrl(tpl.embedUrl);
    setEmbedAuthorName(tpl.embedAuthorName);
    setEmbedAuthorIcon(tpl.embedAuthorIcon);
    setEmbedThumbnail(tpl.embedThumbnail);
    setEmbedImage(tpl.embedImage);
    setEmbedFooter(tpl.embedFooter);
    setEmbedFields(tpl.embedFields.map((f) => ({ ...f, id: crypto.randomUUID() })));
    toast.success(`Template "${tpl.name}" loaded.`);
  };

  const handleDeleteTemplate = (id: string) => {
    const tpl = templates.find((t) => t.id === id);
    setTemplates((prev) => prev.filter((t) => t.id !== id));
    toast.success(`Template "${tpl?.name}" deleted.`);
  };

  const handleDuplicateTemplate = (tpl: Template) => {
    const copy: Template = {
      ...tpl,
      id: crypto.randomUUID(),
      name: `${tpl.name} (copy)`,
      createdAt: Date.now(),
      embedFields: tpl.embedFields.map((f) => ({ ...f, id: crypto.randomUUID() })),
    };
    setTemplates((prev) => [...prev, copy]);
    toast.success(`Duplicated "${tpl.name}".`);
  };

  const startRename = (tpl: Template) => {
    setRenamingId(tpl.id);
    setRenameValue(tpl.name);
  };

  const commitRename = (id: string) => {
    const trimmed = renameValue.trim();
    if (!trimmed) { toast.error("Name can't be empty."); return; }
    setTemplates((prev) => prev.map((t) => t.id === id ? { ...t, name: trimmed } : t));
    setRenamingId(null);
    toast.success("Template renamed.");
  };

  const cancelRename = () => { setRenamingId(null); setRenameValue(""); };

  // ── template export / import ──
  const handleExportTemplates = useCallback(() => {
    const json = JSON.stringify(templates, null, 2);
    const blob = new Blob([json], { type: "application/json" });
    const url  = URL.createObjectURL(blob);
    const a    = document.createElement("a");
    a.href     = url;
    a.download = `discord-templates-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success(`Exported ${templates.length} template${templates.length === 1 ? "" : "s"}.`);
  }, [templates]);

  const handleImportTemplates = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(reader.result as string);
        if (!Array.isArray(parsed)) { toast.error("Invalid file — expected a JSON array."); return; }
        const valid = parsed.filter(
          (t): t is Template =>
            typeof t === "object" && t !== null &&
            typeof t.name === "string" &&
            typeof t.message === "string"
        );
        if (valid.length === 0) { toast.error("No valid templates found in file."); return; }
        const imported = valid.map((t) => ({
          ...t,
          id: crypto.randomUUID(),
          createdAt: Date.now(),
          embedFields: Array.isArray(t.embedFields)
            ? t.embedFields.map((f) => ({ ...f, id: crypto.randomUUID() }))
            : [],
          embedEnabled:    t.embedEnabled    ?? false,
          embedTitle:      t.embedTitle      ?? "",
          embedDescription:t.embedDescription?? "",
          embedColor:      t.embedColor      ?? "#5865F2",
          embedUrl:        t.embedUrl        ?? "",
          embedAuthorName: t.embedAuthorName ?? "",
          embedAuthorIcon: t.embedAuthorIcon ?? "",
          embedThumbnail:  t.embedThumbnail  ?? "",
          embedImage:      t.embedImage      ?? "",
          embedFooter:     t.embedFooter     ?? "",
          avatarUrl:       t.avatarUrl       ?? "",
          username:        t.username        ?? "",
        }));
        setTemplates((prev) => [...prev, ...imported]);
        toast.success(`Imported ${imported.length} template${imported.length === 1 ? "" : "s"}.`);
      } catch { toast.error("Could not parse file — make sure it's valid JSON."); }
      finally   { if (importRef.current) importRef.current.value = ""; }
    };
    reader.readAsText(file);
  }, []);

  // ── send now ──
  const handleSend = async () => {
    if (activeWebhooks.length === 0) { toast.error("Select at least one webhook."); return; }
    if (!hasContent) { toast.error("Add a message or enable an embed with content."); return; }
    if (message.length > 2000) { toast.error("Message exceeds 2000 characters."); return; }

    setSending(true);
    try {
      const payload = buildPayload();
      const body = JSON.stringify(payload);
      const headers = { "Content-Type": "application/json" };

      const previewText = ((payload.content as string | undefined) ??
        (embedEnabled ? (embedTitle || embedDescription || "Embed") : "—")).slice(0, 80);
      const nowTs = Date.now();

      if (broadcastMode && activeWebhooks.length > 1) {
        const results = await Promise.allSettled(
          activeWebhooks.map((w) => fetch(w.url, { method: "POST", headers, body }))
        );
        const records: SentRecord[] = await Promise.all(
          activeWebhooks.map(async (w, i) => {
            const r = results[i];
            if (r.status === "fulfilled" && (r.value.ok || r.value.status === 204)) {
              return { id: crypto.randomUUID(), webhookName: w.name, webhookUrl: w.url, sentAt: nowTs, previewText, payload, status: "success" as const };
            }
            const errMsg = r.status === "rejected"
              ? "Network error"
              : `HTTP ${r.value.status}`;
            return { id: crypto.randomUUID(), webhookName: w.name, webhookUrl: w.url, sentAt: nowTs, previewText, payload, status: "failed" as const, error: errMsg };
          })
        );
        setSentHistory((prev) => [...records, ...prev].slice(0, HISTORY_MAX));
        const okCount = records.filter((r) => r.status === "success").length;
        const failCount = records.length - okCount;
        if (failCount === 0) {
          toast.success(`Sent to all ${okCount} channels!`);
          setMessage("");
        } else {
          toast.error(`${okCount}/${activeWebhooks.length} sent — ${failCount} failed`);
        }
      } else {
        const w = activeWebhooks[0];
        const res = await fetch(w.url, { method: "POST", headers, body });
        if (res.ok || res.status === 204) {
          setSentHistory((prev) => [
            { id: crypto.randomUUID(), webhookName: w.name, webhookUrl: w.url, sentAt: nowTs, previewText, payload, status: "success" },
            ...prev,
          ].slice(0, HISTORY_MAX));
          toast.success(`Message sent to ${w.name}!`);
          setMessage("");
        } else {
          const err = await res.json().catch(() => ({}));
          const errMsg = `HTTP ${res.status}: ${err.message ?? res.statusText}`;
          setSentHistory((prev) => [
            { id: crypto.randomUUID(), webhookName: w.name, webhookUrl: w.url, sentAt: nowTs, previewText, payload, status: "failed", error: errMsg },
            ...prev,
          ].slice(0, HISTORY_MAX));
          toast.error(`Discord error ${res.status}: ${err.message ?? res.statusText}`);
        }
      }
    } catch { toast.error("Network error — could not reach Discord."); }
    finally { setSending(false); }
  };

  // ── schedule ──
  const handleSchedule = () => {
    if (activeWebhooks.length === 0) { toast.error("Select at least one webhook."); return; }
    if (!hasContent) { toast.error("Add a message or enable an embed with content."); return; }
    if (message.length > 2000) { toast.error("Message exceeds 2000 characters."); return; }

    const ts = new Date(scheduleDatetime).getTime();
    if (isNaN(ts) || ts <= Date.now()) { toast.error("Pick a time in the future."); return; }

    const payload = buildPayload();
    const preview = (payload.content as string | undefined) ??
      (embedEnabled ? (embedTitle || embedDescription || "Embed") : "") ?? "—";

    // create one entry per target webhook
    const entries: ScheduledMessage[] = activeWebhooks.map((w) => ({
      id: crypto.randomUUID(),
      webhookUrl: w.url,
      webhookName: w.name,
      scheduledAt: ts,
      payload,
      previewText: preview.slice(0, 80),
      status: "pending" as const,
    }));

    setScheduled((prev) => [...prev, ...entries]);
    setScheduleDatetime(localDatetimeMin());
    setScheduleEnabled(false);
    const label = entries.length > 1
      ? `${entries.length} messages scheduled for ${fmtDatetime(ts)}`
      : `Scheduled for ${fmtDatetime(ts)}`;
    toast.success(label);
  };

  const cancelScheduled = (id: string) => {
    setScheduled((prev) => prev.filter((s) => s.id !== id));
    toast.success("Scheduled message cancelled.");
  };

  const clearHistory = () => {
    setScheduled((prev) => prev.filter((s) => s.status === "pending"));
  };

  // ── retry a failed send ──
  const handleRetry = async (record: SentRecord) => {
    const nowTs = Date.now();
    try {
      const res = await fetch(record.webhookUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(record.payload),
      });
      const ok = res.ok || res.status === 204;
      const newRecord: SentRecord = {
        ...record,
        id: crypto.randomUUID(),
        sentAt: nowTs,
        status: ok ? "success" : "failed",
        error: ok ? undefined : `HTTP ${res.status}`,
        scheduled: false,
      };
      setSentHistory((prev) => [newRecord, ...prev].slice(0, HISTORY_MAX));
      if (ok) toast.success(`Retry succeeded — sent to ${record.webhookName}!`);
      else toast.error(`Retry failed for ${record.webhookName}: HTTP ${res.status}`);
    } catch {
      const newRecord: SentRecord = {
        ...record,
        id: crypto.randomUUID(),
        sentAt: nowTs,
        status: "failed",
        error: "Network error",
        scheduled: false,
      };
      setSentHistory((prev) => [newRecord, ...prev].slice(0, HISTORY_MAX));
      toast.error("Network error on retry.");
    }
  };

  // ── embed helpers ──
  const addField = () => {
    if (embedFields.length >= 25) { toast.error("Discord allows max 25 embed fields."); return; }
    setEmbedFields((p) => [...p, newField()]);
  };
  const updateField = (id: string, key: keyof EmbedField, val: string | boolean) =>
    setEmbedFields((p) => p.map((f) => f.id === id ? { ...f, [key]: val } : f));
  const removeField = (id: string) =>
    setEmbedFields((p) => p.filter((f) => f.id !== id));
  const handleColorHexInput = (val: string) => {
    setEmbedColorHex(val);
    if (/^#[0-9A-Fa-f]{6}$/.test(val)) setEmbedColor(val);
  };

  // ── webhook health check ──
  const checkWebhook = async (id: string) => {
    const hook = webhooks.find((w) => w.id === id);
    if (!hook) return;
    setWebhookStatus((prev) => ({ ...prev, [id]: "checking" }));
    try {
      const res = await fetch(hook.url, { method: "GET" });
      setWebhookStatus((prev) => ({ ...prev, [id]: res.ok ? "ok" : "error" }));
    } catch {
      setWebhookStatus((prev) => ({ ...prev, [id]: "error" }));
    }
  };

  const checkAllWebhooks = () => {
    webhooks.forEach((w) => checkWebhook(w.id));
  };

  const pendingCount = scheduled.filter((s) => s.status === "pending").length;

  // ────────────────────────────────────────────────────────────────────────────
  return (
    <div className="min-h-screen bg-background flex flex-col items-center px-4 py-10">

      {/* Header */}
      <div className="flex items-center gap-3 mb-8">
        <div className="w-10 h-10 rounded-xl bg-primary/20 flex items-center justify-center">
          <Webhook className="w-5 h-5 text-primary" />
        </div>
        <div>
          <h1 className="text-xl font-bold text-foreground leading-none">Discord Webhook Sender</h1>
          <p className="text-xs text-muted-foreground mt-0.5">Send messages to any Discord channel</p>
        </div>
      </div>

      <div className="w-full max-w-lg space-y-3">

        {/* ── Main card ─────────────────────────────────────────────────── */}
        <div className="bg-card border border-border rounded-2xl shadow-lg overflow-hidden">

          {/* Webhook selector */}
          <div className="px-5 pt-5 pb-4 border-b border-border">
            <div className="flex items-center justify-between mb-2">
              <label className={`${labelCls} mb-0`}>
                {broadcastMode ? "Channels to blast" : "Webhook"}
              </label>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => { setBroadcastMode((v) => !v); setSelectedIds(new Set()); }}
                  className={`flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-full border transition-colors ${
                    broadcastMode
                      ? "border-yellow-500/50 bg-yellow-500/10 text-yellow-400"
                      : "border-border text-muted-foreground hover:text-foreground hover:border-foreground/30"
                  }`}
                  title="Toggle broadcast mode"
                >
                  <Zap className="w-3 h-3" />
                  {broadcastMode ? "Broadcast on" : "Broadcast"}
                </button>
                <button onClick={() => setAddOpen(true)}
                  className="flex items-center gap-1.5 px-2.5 py-1 h-7 rounded-md bg-primary text-primary-foreground text-xs font-medium hover:opacity-90 transition-opacity">
                  <Plus className="w-3 h-3" /> Add
                </button>
              </div>
            </div>

            {/* Single-select dropdown */}
            {!broadcastMode && (
              <div className="flex gap-2">
                <Select value={selectedId} onValueChange={setSelectedId}>
                  <SelectTrigger className="flex-1 bg-muted border-0 h-10 text-sm focus:ring-primary">
                    <SelectValue placeholder="Select a webhook…" />
                  </SelectTrigger>
                  <SelectContent>
                    {webhooks.length === 0 && (
                      <div className="px-3 py-4 text-center text-sm text-muted-foreground">No webhooks saved yet</div>
                    )}
                    {webhooks.map((w) => <SelectItem key={w.id} value={w.id}>{w.name}</SelectItem>)}
                  </SelectContent>
                </Select>
                {selectedWebhook && (
                  <>
                    <button
                      onClick={() => checkWebhook(selectedId)}
                      disabled={webhookStatus[selectedId] === "checking"}
                      title="Check if this webhook is still valid"
                      className="w-10 h-10 flex items-center justify-center rounded-md text-muted-foreground hover:text-primary hover:bg-primary/10 transition-colors disabled:opacity-50"
                    >
                      {webhookStatus[selectedId] === "checking"
                        ? <Loader2 className="w-4 h-4 animate-spin" />
                        : <Activity className="w-4 h-4" />}
                    </button>
                    <button onClick={() => setDeleteTarget(selectedId)}
                      className="w-10 h-10 flex items-center justify-center rounded-md text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </>
                )}
              </div>
            )}
            {!broadcastMode && selectedWebhook && (
              <div className="mt-2 flex items-center gap-2">
                <p className="text-xs text-muted-foreground font-mono truncate flex-1">{selectedWebhook.url}</p>
                {webhookStatus[selectedId] === "ok" && (
                  <span className="flex items-center gap-1 text-[10px] text-green-400 shrink-0">
                    <CheckCircle2 className="w-3 h-3" /> Valid
                  </span>
                )}
                {webhookStatus[selectedId] === "error" && (
                  <span className="flex items-center gap-1 text-[10px] text-red-400 shrink-0">
                    <XCircle className="w-3 h-3" /> Invalid / deleted
                  </span>
                )}
              </div>
            )}

            {/* Broadcast checklist */}
            {broadcastMode && (
              <div className="space-y-1">
                {webhooks.length === 0 && (
                  <p className="text-sm text-muted-foreground/60 py-2 text-center">No webhooks saved yet — click Add above.</p>
                )}
                {webhooks.length > 0 && (
                  <div className="flex items-center justify-between mb-1.5">
                    {webhooks.length > 1 && (
                      <button onClick={toggleSelectAll}
                        className="text-xs text-primary hover:underline">
                        {selectedIds.size === webhooks.length ? "Deselect all" : "Select all"}
                      </button>
                    )}
                    <button
                      onClick={checkAllWebhooks}
                      className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground transition-colors ml-auto"
                      title="Ping all webhooks to check validity"
                    >
                      <Activity className="w-3 h-3" /> Check all
                    </button>
                  </div>
                )}
                {webhooks.map((w) => {
                  const checked  = selectedIds.has(w.id);
                  const status   = webhookStatus[w.id];
                  return (
                    <label key={w.id}
                      className={`flex items-center gap-3 px-3 py-2.5 rounded-lg cursor-pointer border transition-colors ${
                        checked ? "border-primary/40 bg-primary/5" : "border-border bg-muted/30 hover:bg-muted/60"
                      }`}>
                      <input type="checkbox" checked={checked} onChange={() => toggleBroadcastId(w.id)}
                        className="w-4 h-4 accent-primary rounded shrink-0" />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5">
                          <p className={`text-sm font-medium truncate ${checked ? "text-foreground" : "text-muted-foreground"}`}>{w.name}</p>
                          {status === "checking" && <Loader2 className="w-3 h-3 text-muted-foreground animate-spin shrink-0" />}
                          {status === "ok"       && <CheckCircle2 className="w-3 h-3 text-green-400 shrink-0" />}
                          {status === "error"    && <XCircle      className="w-3 h-3 text-red-400   shrink-0" />}
                        </div>
                        <p className="text-[10px] text-muted-foreground/50 font-mono truncate">{w.url}</p>
                      </div>
                      <button onClick={(e) => { e.preventDefault(); setDeleteTarget(w.id); }}
                        className="text-muted-foreground/30 hover:text-destructive transition-colors shrink-0">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </label>
                  );
                })}
                {selectedIds.size > 0 && (
                  <p className="text-xs text-yellow-400/80 pt-1">
                    ⚡ {selectedIds.size} channel{selectedIds.size > 1 ? "s" : ""} selected — message fires in parallel
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Form body */}
          <div className="px-5 py-5 space-y-4">

            {/* Username */}
            <div>
              <label className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">
                <UserCircle2 className="w-3.5 h-3.5" /> Username override
                <span className="normal-case font-normal text-muted-foreground/60">(optional)</span>
              </label>
              <input type="text" value={username} onChange={(e) => setUsername(e.target.value)}
                placeholder="e.g. AlertBot" className={inputCls} />
            </div>

            {/* Avatar URL */}
            <div>
              <label className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">
                <ImageIcon className="w-3.5 h-3.5" /> Avatar URL
                <span className="normal-case font-normal text-muted-foreground/60">(optional)</span>
              </label>
              <div className="flex gap-2 items-center">
                {avatarUrl && !avatarErr ? (
                  <img src={avatarUrl} alt="avatar" onError={() => setAvatarErr(true)}
                    className="w-9 h-9 rounded-full object-cover border border-border shrink-0" />
                ) : (
                  <div className="w-9 h-9 rounded-full bg-muted border border-border shrink-0 flex items-center justify-center">
                    <UserCircle2 className="w-5 h-5 text-muted-foreground/40" />
                  </div>
                )}
                <input type="url" value={avatarUrl}
                  onChange={(e) => { setAvatarUrl(e.target.value); setAvatarErr(false); }}
                  placeholder="https://i.imgur.com/…" className={`${inputCls} flex-1`} />
              </div>
            </div>

            {/* Message */}
            <div>
              <label className={labelCls}>
                Message
                {embedEnabled && <span className="normal-case font-normal text-muted-foreground/60 ml-1">(optional when embed is set)</span>}
              </label>
              <textarea value={message} onChange={(e) => setMessage(e.target.value)}
                placeholder="Write your message here…" rows={4}
                className="w-full px-3 py-2.5 rounded-md bg-muted border border-transparent text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary resize-y transition scrollbar-thin"
                onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey) && !scheduleEnabled) handleSend(); }} />
              <div className="flex justify-between mt-1">
                <span className={`text-xs ${message.length > 2000 ? "text-destructive" : "text-muted-foreground/50"}`}>
                  {message.length} / 2000
                </span>
                {!scheduleEnabled && <span className="text-xs text-muted-foreground/50">Ctrl+Enter to send</span>}
              </div>
            </div>
          </div>

          {/* Save as Template + Schedule row */}
          <div className="px-5 pb-3 flex items-center gap-2">
            <button
              onClick={() => { setSaveTemplateOpen(true); setTemplateName(""); }}
              className="flex items-center gap-2 text-xs px-3 py-1.5 rounded-full border border-border text-muted-foreground hover:text-foreground hover:border-foreground/30 transition-colors"
            >
              <BookmarkPlus className="w-3.5 h-3.5" />
              Save as template
            </button>
            <button
              onClick={() => setScheduleEnabled((v) => !v)}
              className={`flex items-center gap-2 text-xs px-3 py-1.5 rounded-full border transition-colors ${
                scheduleEnabled
                  ? "border-primary/50 bg-primary/10 text-primary"
                  : "border-border text-muted-foreground hover:text-foreground hover:border-foreground/30"
              }`}
            >
              <Clock className="w-3.5 h-3.5" />
              {scheduleEnabled ? "Scheduling on" : "Schedule for later"}
            </button>
          </div>

          {/* Datetime picker (shown when schedule mode active) */}
          {scheduleEnabled && (
            <div className="px-5 pb-4">
              <div className="flex gap-2 items-center bg-muted/50 rounded-xl p-3 border border-primary/20">
                <CalendarClock className="w-4 h-4 text-primary shrink-0" />
                <div className="flex-1">
                  <p className="text-xs text-muted-foreground mb-1.5">Send at</p>
                  <input
                    type="datetime-local"
                    value={scheduleDatetime}
                    min={localDatetimeMin()}
                    onChange={(e) => setScheduleDatetime(e.target.value)}
                    className="w-full h-9 px-3 rounded-md bg-muted border border-transparent text-sm text-foreground focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition [color-scheme:dark]"
                  />
                </div>
                <p className="text-xs text-muted-foreground/70 shrink-0">
                  {scheduleDatetime ? timeUntil(new Date(scheduleDatetime).getTime()) : ""}
                </p>
              </div>
              <p className="text-xs text-muted-foreground/50 mt-1.5 px-1">
                ⚠ Tab must stay open for the message to fire on time.
              </p>
            </div>
          )}

          {/* Send / Schedule button */}
          <div className="px-5 pb-5">
            {scheduleEnabled ? (
              <button onClick={handleSchedule} disabled={!canSend}
                className="w-full h-11 flex items-center justify-center gap-2 rounded-md bg-primary text-primary-foreground font-semibold text-sm hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed transition-all">
                <CalendarClock className="w-4 h-4" /> Schedule Message
              </button>
            ) : (
              <button onClick={handleSend} disabled={!canSend}
                className="w-full h-11 flex items-center justify-center gap-2 rounded-md bg-primary text-primary-foreground font-semibold text-sm hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed transition-all">
                {sending
                  ? <><span className="w-4 h-4 border-2 border-primary-foreground/40 border-t-primary-foreground rounded-full animate-spin" /> Sending…</>
                  : <><Send className="w-4 h-4" /> Send to Discord</>}
              </button>
            )}
          </div>
        </div>

        {/* ── Embed card ────────────────────────────────────────────────── */}
        <div className="bg-card border border-border rounded-2xl shadow-lg overflow-hidden">
          <button
            onClick={() => { if (!embedEnabled) { setEmbedEnabled(true); setEmbedOpen(true); } else setEmbedOpen((o) => !o); }}
            className="w-full flex items-center justify-between px-5 py-4 hover:bg-muted/40 transition-colors"
          >
            <div className="flex items-center gap-2.5">
              <div className={`w-8 h-8 rounded-lg flex items-center justify-center transition-colors ${embedEnabled ? "bg-primary/20" : "bg-muted"}`}>
                <LayoutTemplate className={`w-4 h-4 ${embedEnabled ? "text-primary" : "text-muted-foreground"}`} />
              </div>
              <div className="text-left">
                <p className="text-sm font-semibold text-foreground">Embed</p>
                <p className="text-xs text-muted-foreground">{embedEnabled ? "Rich embed attached" : "Click to add a rich embed"}</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              {embedEnabled && (
                <button onClick={(e) => { e.stopPropagation(); setEmbedEnabled(false); setEmbedOpen(false); }}
                  className="text-xs text-muted-foreground hover:text-destructive px-2 py-1 rounded hover:bg-destructive/10 transition-colors">
                  Remove
                </button>
              )}
              {embedEnabled && (embedOpen ? <ChevronUp className="w-4 h-4 text-muted-foreground" /> : <ChevronDown className="w-4 h-4 text-muted-foreground" />)}
            </div>
          </button>

          {embedEnabled && embedOpen && (
            <div className="border-t border-border">
              <div className="h-1 w-full" style={{ backgroundColor: embedColor }} />
              <div className="px-5 py-5 space-y-4">

                {/* Color */}
                <div>
                  <label className={labelCls}>Embed Color</label>
                  <div className="flex flex-wrap gap-2 mb-2">
                    {PRESET_COLORS.map((c) => (
                      <button key={c.hex} title={c.label}
                        onClick={() => { setEmbedColor(c.hex); setEmbedColorHex(c.hex); }}
                        className="w-7 h-7 rounded-full border-2 transition-transform hover:scale-110"
                        style={{ backgroundColor: c.hex, borderColor: embedColor === c.hex ? "hsl(var(--foreground))" : "transparent" }} />
                    ))}
                    <div className="relative">
                      <input type="color" value={embedColor}
                        onChange={(e) => { setEmbedColor(e.target.value); setEmbedColorHex(e.target.value); }}
                        className="absolute inset-0 opacity-0 cursor-pointer w-7 h-7" title="Custom color" />
                      <div className="w-7 h-7 rounded-full border-2 border-dashed border-border flex items-center justify-center text-muted-foreground/60 text-xs cursor-pointer"
                        style={{ backgroundColor: PRESET_COLORS.some(c => c.hex === embedColor) ? "transparent" : embedColor }}>
                        {PRESET_COLORS.some(c => c.hex === embedColor) ? "+" : ""}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="w-8 h-8 rounded border border-border shrink-0" style={{ backgroundColor: embedColor }} />
                    <input type="text" value={embedColorHex} onChange={(e) => handleColorHexInput(e.target.value)}
                      placeholder="#5865F2"
                      className="w-32 h-8 px-2 rounded-md bg-muted border border-transparent text-sm font-mono text-foreground focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition" />
                  </div>
                </div>

                {/* Author */}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className={labelCls}>Author Name</label>
                    <input type="text" value={embedAuthorName} onChange={(e) => setEmbedAuthorName(e.target.value)} placeholder="Author" className={inputCls} />
                  </div>
                  <div>
                    <label className={labelCls}>Author Icon URL</label>
                    <input type="url" value={embedAuthorIcon} onChange={(e) => setEmbedAuthorIcon(e.target.value)} placeholder="https://…" className={inputCls} />
                  </div>
                </div>

                {/* Title */}
                <div>
                  <label className={labelCls}>Title</label>
                  <input type="text" value={embedTitle} onChange={(e) => setEmbedTitle(e.target.value)} placeholder="Embed title" className={inputCls} />
                </div>

                {/* Title URL */}
                <div>
                  <label className={labelCls}>Title URL <span className="normal-case font-normal text-muted-foreground/60">(optional link)</span></label>
                  <input type="url" value={embedUrl} onChange={(e) => setEmbedUrl(e.target.value)} placeholder="https://…" className={inputCls} />
                </div>

                {/* Description */}
                <div>
                  <label className={labelCls}>Description</label>
                  <textarea value={embedDescription} onChange={(e) => setEmbedDescription(e.target.value)}
                    placeholder="Embed body text… supports **markdown**" rows={3}
                    className="w-full px-3 py-2.5 rounded-md bg-muted border border-transparent text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary resize-y transition scrollbar-thin" />
                </div>

                {/* Thumbnail & Image */}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className={labelCls}>Thumbnail URL</label>
                    <input type="url" value={embedThumbnail} onChange={(e) => setEmbedThumbnail(e.target.value)} placeholder="https://… (small, top-right)" className={inputCls} />
                  </div>
                  <div>
                    <label className={labelCls}>Image URL</label>
                    <input type="url" value={embedImage} onChange={(e) => setEmbedImage(e.target.value)} placeholder="https://… (large, bottom)" className={inputCls} />
                  </div>
                </div>

                {/* Fields */}
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <label className={`${labelCls} mb-0`}>Fields <span className="normal-case font-normal text-muted-foreground/60">({embedFields.length}/25)</span></label>
                    <button onClick={addField} className="flex items-center gap-1 text-xs text-primary hover:underline">
                      <Plus className="w-3.5 h-3.5" /> Add field
                    </button>
                  </div>
                  {embedFields.length === 0 && (
                    <p className="text-xs text-muted-foreground/50 italic">No fields yet. Fields appear as key-value rows inside the embed.</p>
                  )}
                  <div className="space-y-2">
                    {embedFields.map((field, idx) => (
                      <div key={field.id} className="flex gap-2 items-start bg-muted/50 rounded-lg p-3">
                        <GripVertical className="w-4 h-4 text-muted-foreground/30 mt-2.5 shrink-0" />
                        <div className="flex-1 space-y-2">
                          <input type="text" value={field.name} onChange={(e) => updateField(field.id, "name", e.target.value)}
                            placeholder={`Field ${idx + 1} name`}
                            className="w-full h-8 px-2.5 rounded bg-muted border border-transparent text-sm text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition" />
                          <textarea value={field.value} onChange={(e) => updateField(field.id, "value", e.target.value)}
                            placeholder="Field value" rows={2}
                            className="w-full px-2.5 py-1.5 rounded bg-muted border border-transparent text-sm text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary resize-none transition" />
                          <label className="flex items-center gap-2 cursor-pointer select-none">
                            <input type="checkbox" checked={field.inline} onChange={(e) => updateField(field.id, "inline", e.target.checked)} className="w-3.5 h-3.5 accent-primary rounded" />
                            <span className="text-xs text-muted-foreground">Inline</span>
                          </label>
                        </div>
                        <button onClick={() => removeField(field.id)} className="mt-1 text-muted-foreground/50 hover:text-destructive transition-colors">
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Footer */}
                <div>
                  <label className={labelCls}>Footer Text</label>
                  <input type="text" value={embedFooter} onChange={(e) => setEmbedFooter(e.target.value)}
                    placeholder="Footer text (timestamp is added automatically)" className={inputCls} />
                </div>
              </div>

              {/* Preview strip */}
              <div className="px-5 pb-5">
                <div className="rounded-lg overflow-hidden border border-border bg-[#1e1f22]">
                  <div className="flex gap-3 p-3">
                    <div className="w-1 rounded shrink-0" style={{ backgroundColor: embedColor }} />
                    <div className="flex-1 min-w-0">
                      {embedAuthorName && <p className="text-xs text-[#b5bac1] mb-1 font-medium">{embedAuthorName}</p>}
                      {embedTitle
                        ? <p className="text-sm font-semibold text-[#00a8fc] truncate">{embedTitle}</p>
                        : <p className="text-sm text-[#4e5058] italic">Embed title</p>}
                      {embedDescription
                        ? <p className="text-xs text-[#dbdee1] mt-1 line-clamp-2">{embedDescription}</p>
                        : <p className="text-xs text-[#4e5058] mt-1 italic">Description…</p>}
                      {embedFields.filter(f => f.name || f.value).length > 0 && (
                        <div className="flex flex-wrap gap-2 mt-2">
                          {embedFields.filter(f => f.name || f.value).slice(0, 3).map((f) => (
                            <div key={f.id} className="bg-[#2b2d31] rounded px-2 py-1">
                              <p className="text-[10px] font-semibold text-[#dbdee1]">{f.name || "Field"}</p>
                              <p className="text-[10px] text-[#b5bac1] line-clamp-1">{f.value || "Value"}</p>
                            </div>
                          ))}
                          {embedFields.length > 3 && (
                            <div className="bg-[#2b2d31] rounded px-2 py-1 flex items-center">
                              <p className="text-[10px] text-[#4e5058]">+{embedFields.length - 3} more</p>
                            </div>
                          )}
                        </div>
                      )}
                      {embedFooter && <p className="text-[10px] text-[#4e5058] mt-2">{embedFooter}</p>}
                    </div>
                    {embedThumbnail && (
                      <img src={embedThumbnail} alt="thumbnail" className="w-16 h-16 rounded object-cover shrink-0"
                        onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }} />
                    )}
                  </div>
                  {embedImage && (
                    <img src={embedImage} alt="embed image" className="w-full max-h-32 object-cover"
                      onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }} />
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* ── Scheduled Messages card ───────────────────────────────────── */}
        <div className="bg-card border border-border rounded-2xl shadow-lg overflow-hidden">
          <button
            onClick={() => setScheduleOpen((o) => !o)}
            className="w-full flex items-center justify-between px-5 py-4 hover:bg-muted/40 transition-colors"
          >
            <div className="flex items-center gap-2.5">
              <div className={`w-8 h-8 rounded-lg flex items-center justify-center transition-colors ${pendingCount > 0 ? "bg-yellow-500/20" : "bg-muted"}`}>
                <CalendarClock className={`w-4 h-4 ${pendingCount > 0 ? "text-yellow-400" : "text-muted-foreground"}`} />
              </div>
              <div className="text-left">
                <p className="text-sm font-semibold text-foreground">Scheduled Messages</p>
                <p className="text-xs text-muted-foreground">
                  {scheduled.length === 0
                    ? "No scheduled messages"
                    : `${pendingCount} pending · ${scheduled.filter(s => s.status !== "pending").length} history`}
                </p>
              </div>
            </div>
            {scheduleOpen ? <ChevronUp className="w-4 h-4 text-muted-foreground" /> : <ChevronDown className="w-4 h-4 text-muted-foreground" />}
          </button>

          {scheduleOpen && (
            <div className="border-t border-border">
              {scheduled.length === 0 ? (
                <div className="px-5 py-8 text-center">
                  <CalendarClock className="w-8 h-8 text-muted-foreground/30 mx-auto mb-2" />
                  <p className="text-sm text-muted-foreground/60">No scheduled messages yet.</p>
                  <p className="text-xs text-muted-foreground/40 mt-1">Use "Schedule for later" to queue a message.</p>
                </div>
              ) : (
                <div className="divide-y divide-border">
                  {[...scheduled].sort((a, b) => a.scheduledAt - b.scheduledAt).map((msg) => (
                    <div key={msg.id} className="px-5 py-3 flex items-start gap-3">
                      <div className="mt-0.5 shrink-0">
                        {msg.status === "pending" && <Clock className="w-4 h-4 text-yellow-400" />}
                        {msg.status === "sent"    && <CheckCircle2 className="w-4 h-4 text-green-400" />}
                        {msg.status === "failed"  && <XCircle className="w-4 h-4 text-destructive" />}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-xs font-semibold text-foreground truncate max-w-[140px]">{msg.webhookName}</span>
                          <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-medium ${
                            msg.status === "pending" ? "bg-yellow-500/15 text-yellow-400" :
                            msg.status === "sent"    ? "bg-green-500/15 text-green-400" :
                                                       "bg-destructive/15 text-destructive"
                          }`}>
                            {msg.status}
                          </span>
                        </div>
                        <p className="text-xs text-muted-foreground truncate mt-0.5">{msg.previewText || "(embed only)"}</p>
                        <p className="text-[10px] text-muted-foreground/50 mt-0.5">
                          {msg.status === "pending"
                            ? <>🕐 {fmtDatetime(msg.scheduledAt)} · {timeUntil(msg.scheduledAt)}</>
                            : msg.status === "sent"
                              ? <>✓ Sent {msg.firedAt ? fmtDatetime(msg.firedAt) : ""}</>
                              : <>{msg.error} · scheduled {fmtDatetime(msg.scheduledAt)}</>
                          }
                        </p>
                      </div>
                      {msg.status === "pending" && (
                        <button onClick={() => cancelScheduled(msg.id)}
                          className="shrink-0 text-muted-foreground/50 hover:text-destructive transition-colors"
                          title="Cancel">
                          <X className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  ))}

                  {scheduled.some((s) => s.status !== "pending") && (
                    <div className="px-5 py-3">
                      <button onClick={clearHistory}
                        className="text-xs text-muted-foreground hover:text-destructive transition-colors">
                        Clear sent / failed history
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* ── Templates card ───────────────────────────────────────────── */}
        <div className="bg-card border border-border rounded-2xl shadow-lg overflow-hidden">
          <div
            onClick={() => setTemplatesOpen((o) => !o)}
            className="w-full flex items-center justify-between px-5 py-4 hover:bg-muted/40 transition-colors cursor-pointer select-none"
          >
            <div className="flex items-center gap-2.5">
              <div className={`w-8 h-8 rounded-lg flex items-center justify-center transition-colors ${templates.length > 0 ? "bg-primary/20" : "bg-muted"}`}>
                <BookMarked className={`w-4 h-4 ${templates.length > 0 ? "text-primary" : "text-muted-foreground"}`} />
              </div>
              <div className="text-left">
                <p className="text-sm font-semibold text-foreground">Templates</p>
                <p className="text-xs text-muted-foreground">
                  {templates.length === 0 ? "No saved templates" : `${templates.length} saved template${templates.length === 1 ? "" : "s"}`}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              {templates.length > 0 && (
                <button
                  onClick={(e) => { e.stopPropagation(); handleExportTemplates(); }}
                  title="Export templates as JSON"
                  className="flex items-center gap-1 text-xs px-2 py-1 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                >
                  <Download className="w-3.5 h-3.5" /> Export
                </button>
              )}
              <label
                onClick={(e) => e.stopPropagation()}
                title="Import templates from JSON"
                className="flex items-center gap-1 text-xs px-2 py-1 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" /> Import
                <input
                  ref={importRef}
                  type="file"
                  accept=".json,application/json"
                  className="hidden"
                  onChange={handleImportTemplates}
                />
              </label>
              {templatesOpen ? <ChevronUp className="w-4 h-4 text-muted-foreground ml-1" /> : <ChevronDown className="w-4 h-4 text-muted-foreground ml-1" />}
            </div>
          </div>

          {templatesOpen && (
            <div className="border-t border-border">
              {templates.length === 0 ? (
                <div className="px-5 py-8 text-center">
                  <BookMarked className="w-8 h-8 text-muted-foreground/30 mx-auto mb-2" />
                  <p className="text-sm text-muted-foreground/60">No templates saved yet.</p>
                  <p className="text-xs text-muted-foreground/40 mt-1">Click <strong className="text-muted-foreground/60">Save as template</strong> to snapshot the current form.</p>
                </div>
              ) : (
                <div className="divide-y divide-border">
                  {templates.map((tpl) => (
                    <div key={tpl.id} className="px-5 py-3 flex items-start gap-3 group hover:bg-muted/20 transition-colors">
                      <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center shrink-0 mt-0.5">
                        <BookMarked className="w-4 h-4 text-primary" />
                      </div>
                      <div className="flex-1 min-w-0">
                        {renamingId === tpl.id ? (
                          <div className="flex items-center gap-1.5">
                            <input
                              autoFocus
                              value={renameValue}
                              onChange={(e) => setRenameValue(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") commitRename(tpl.id);
                                if (e.key === "Escape") cancelRename();
                              }}
                              className="flex-1 h-7 px-2 text-sm rounded-md bg-muted border border-primary focus:outline-none focus:ring-1 focus:ring-primary text-foreground"
                            />
                            <button onClick={() => commitRename(tpl.id)} title="Confirm rename"
                              className="w-7 h-7 flex items-center justify-center rounded-md text-green-400 hover:bg-green-400/10 transition-colors">
                              <Check className="w-3.5 h-3.5" />
                            </button>
                            <button onClick={cancelRename} title="Cancel rename"
                              className="w-7 h-7 flex items-center justify-center rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors">
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <div className="flex items-center gap-1.5 group/name">
                            <p className="text-sm font-semibold text-foreground truncate">{tpl.name}</p>
                            <button onClick={() => startRename(tpl)} title="Rename template"
                              className="opacity-0 group-hover/name:opacity-100 transition-opacity text-muted-foreground/40 hover:text-foreground shrink-0">
                              <Pencil className="w-3 h-3" />
                            </button>
                          </div>
                        )}
                        {renamingId !== tpl.id && (
                          <>
                            <div className="flex flex-wrap gap-1.5 mt-1">
                              {tpl.message && (
                                <span className="text-[10px] bg-muted px-1.5 py-0.5 rounded text-muted-foreground truncate max-w-[180px]">
                                  💬 {tpl.message.slice(0, 40)}{tpl.message.length > 40 ? "…" : ""}
                                </span>
                              )}
                              {tpl.embedEnabled && (
                                <span className="text-[10px] bg-primary/10 text-primary px-1.5 py-0.5 rounded">
                                  📋 {tpl.embedTitle || "Embed"}
                                </span>
                              )}
                              {tpl.username && (
                                <span className="text-[10px] bg-muted px-1.5 py-0.5 rounded text-muted-foreground">
                                  👤 {tpl.username}
                                </span>
                              )}
                            </div>
                            <p className="text-[10px] text-muted-foreground/40 mt-1">
                              Saved {new Date(tpl.createdAt).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}
                            </p>
                          </>
                        )}
                      </div>
                      {renamingId !== tpl.id && (
                      <div className="flex gap-1 shrink-0">
                        <button
                          onClick={() => handleLoadTemplate(tpl)}
                          title="Load template"
                          className="flex items-center gap-1 px-2.5 h-8 rounded-md text-xs bg-primary/10 text-primary hover:bg-primary/20 transition-colors font-medium"
                        >
                          <FolderOpen className="w-3.5 h-3.5" />
                          Load
                        </button>
                        <button
                          onClick={() => handleDuplicateTemplate(tpl)}
                          title="Duplicate template"
                          className="w-8 h-8 flex items-center justify-center rounded-md text-muted-foreground/40 hover:text-foreground hover:bg-muted transition-colors"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => startRename(tpl)}
                          title="Rename template"
                          className="w-8 h-8 flex items-center justify-center rounded-md text-muted-foreground/40 hover:text-foreground hover:bg-muted transition-colors"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => handleDeleteTemplate(tpl.id)}
                          title="Delete template"
                          className="w-8 h-8 flex items-center justify-center rounded-md text-muted-foreground/40 hover:text-destructive hover:bg-destructive/10 transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* ── Send History card ──────────────────────────────────────────── */}
        <div className="bg-card border border-border rounded-2xl shadow-lg overflow-hidden">
          <button
            onClick={() => setHistoryOpen((v) => !v)}
            className="w-full flex items-center justify-between px-5 py-4 hover:bg-muted/30 transition-colors"
          >
            <div className="flex items-center gap-2">
              <History className="w-4 h-4 text-muted-foreground" />
              <span className="text-sm font-semibold text-foreground">Send History</span>
              {sentHistory.length > 0 && (
                <span className="text-xs px-1.5 py-0.5 rounded-full bg-muted text-muted-foreground">
                  {sentHistory.length}
                </span>
              )}
            </div>
            {historyOpen ? <ChevronUp className="w-4 h-4 text-muted-foreground" /> : <ChevronDown className="w-4 h-4 text-muted-foreground" />}
          </button>

          {historyOpen && (
            <div className="px-5 pb-5 space-y-2 border-t border-border pt-4">
              {sentHistory.length === 0 ? (
                <p className="text-sm text-muted-foreground/60 text-center py-4">
                  No messages sent yet — history will appear here.
                </p>
              ) : (
                <>
                  <div className="flex justify-end mb-1">
                    <button
                      onClick={() => setSentHistory([])}
                      className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-destructive transition-colors"
                    >
                      <Eraser className="w-3 h-3" /> Clear history
                    </button>
                  </div>
                  <div className="space-y-1.5 max-h-72 overflow-y-auto pr-1">
                    {sentHistory.map((r) => (
                      <div key={r.id}
                        className={`flex items-start gap-3 px-3 py-2.5 rounded-lg border text-xs ${
                          r.status === "success"
                            ? "border-green-500/20 bg-green-500/5"
                            : "border-red-500/20 bg-red-500/5"
                        }`}
                      >
                        {r.status === "success"
                          ? <CheckCircle2 className="w-3.5 h-3.5 text-green-400 shrink-0 mt-0.5" />
                          : <XCircle    className="w-3.5 h-3.5 text-red-400   shrink-0 mt-0.5" />}
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-medium text-foreground truncate">{r.webhookName}</span>
                            {r.scheduled && (
                              <span className="flex items-center gap-0.5 text-[10px] text-yellow-400/80">
                                <CalendarClock className="w-2.5 h-2.5" /> scheduled
                              </span>
                            )}
                          </div>
                          <p className="text-muted-foreground truncate mt-0.5">{r.previewText}</p>
                          {r.error && <p className="text-red-400/80 mt-0.5">{r.error}</p>}
                        </div>
                        <div className="flex flex-col items-end gap-1.5 shrink-0">
                          <span className="text-muted-foreground/50 whitespace-nowrap text-[10px]">
                            {new Date(r.sentAt).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })}
                          </span>
                          {r.status === "failed" && (
                            <button
                              onClick={() => handleRetry(r)}
                              title="Retry this message"
                              className="flex items-center gap-1 text-[10px] px-2 py-0.5 rounded border border-red-400/30 text-red-400/80 hover:text-red-300 hover:border-red-300/50 hover:bg-red-400/5 transition-colors"
                            >
                              <RotateCcw className="w-2.5 h-2.5" /> Retry
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>
          )}
        </div>

      </div>

      {/* ── Add Webhook dialog ─────────────────────────────────────────── */}
      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent className="sm:max-w-md bg-card border-border">
          <DialogHeader><DialogTitle className="text-foreground">Add Webhook</DialogTitle></DialogHeader>
          <div className="space-y-4 py-2">
            <div>
              <label className={labelCls}>Name</label>
              <input type="text" value={newName} onChange={(e) => setNewName(e.target.value)}
                placeholder="e.g. #general, Alerts" className={inputCls}
                onKeyDown={(e) => e.key === "Enter" && handleAddWebhook()} autoFocus />
            </div>
            <div>
              <label className={labelCls}>Webhook URL</label>
              <input type="url" value={newUrl} onChange={(e) => setNewUrl(e.target.value)}
                placeholder="https://discord.com/api/webhooks/…"
                className={`${inputCls} font-mono`}
                onKeyDown={(e) => e.key === "Enter" && handleAddWebhook()} />
            </div>
          </div>
          <DialogFooter className="gap-2">
            <button onClick={() => { setAddOpen(false); setNewName(""); setNewUrl(""); }}
              className="px-4 h-9 rounded-md text-sm text-muted-foreground hover:text-foreground hover:bg-muted transition-colors">
              Cancel
            </button>
            <button onClick={handleAddWebhook}
              className="px-4 h-9 rounded-md bg-primary text-primary-foreground text-sm font-medium hover:opacity-90 transition-opacity">
              Save Webhook
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Save Template dialog ───────────────────────────────────────── */}
      <Dialog open={saveTemplateOpen} onOpenChange={(open) => { setSaveTemplateOpen(open); if (!open) setTemplateName(""); }}>
        <DialogContent className="sm:max-w-sm bg-card border-border">
          <DialogHeader><DialogTitle className="text-foreground">Save as Template</DialogTitle></DialogHeader>
          <p className="text-xs text-muted-foreground -mt-1 pb-1">
            Snapshots the current message, embed, username, and avatar so you can reload them in one click.
          </p>
          <div className="py-2">
            <label className={labelCls}>Template Name</label>
            <input type="text" value={templateName} onChange={(e) => setTemplateName(e.target.value)}
              placeholder="e.g. Weekly Update, Announcement…"
              className={inputCls}
              onKeyDown={(e) => e.key === "Enter" && handleSaveTemplate()}
              autoFocus />
          </div>
          <DialogFooter className="gap-2">
            <button onClick={() => { setSaveTemplateOpen(false); setTemplateName(""); }}
              className="px-4 h-9 rounded-md text-sm text-muted-foreground hover:text-foreground hover:bg-muted transition-colors">
              Cancel
            </button>
            <button onClick={handleSaveTemplate}
              className="px-4 h-9 rounded-md bg-primary text-primary-foreground text-sm font-medium hover:opacity-90 transition-opacity">
              Save Template
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Delete confirm dialog ──────────────────────────────────────── */}
      <Dialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <DialogContent className="sm:max-w-sm bg-card border-border">
          <DialogHeader><DialogTitle className="text-foreground">Remove Webhook</DialogTitle></DialogHeader>
          <p className="text-sm text-muted-foreground py-1">
            Remove <strong className="text-foreground">{webhooks.find((w) => w.id === deleteTarget)?.name}</strong>? This can't be undone.
          </p>
          <DialogFooter className="gap-2">
            <button onClick={() => setDeleteTarget(null)}
              className="px-4 h-9 rounded-md text-sm text-muted-foreground hover:text-foreground hover:bg-muted transition-colors">
              Cancel
            </button>
            <button onClick={() => deleteTarget && handleDelete(deleteTarget)}
              className="px-4 h-9 rounded-md bg-destructive text-destructive-foreground text-sm font-medium hover:opacity-90 transition-opacity">
              Remove
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

    </div>
  );
}
