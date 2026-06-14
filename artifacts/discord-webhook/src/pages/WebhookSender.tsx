import { useState, useEffect } from "react";
import { toast } from "sonner";
import {
  Trash2, Plus, Send, Webhook, ImageIcon, UserCircle2,
  ChevronDown, ChevronUp, LayoutTemplate, GripVertical, X
} from "lucide-react";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from "@/components/ui/dialog";

interface SavedWebhook {
  id: string;
  name: string;
  url: string;
}

interface EmbedField {
  id: string;
  name: string;
  value: string;
  inline: boolean;
}

const STORAGE_KEY = "discord_webhooks";

const PRESET_COLORS = [
  { label: "Discord Blurple", hex: "#5865F2" },
  { label: "Green",           hex: "#57F287" },
  { label: "Yellow",          hex: "#FEE75C" },
  { label: "Red",             hex: "#ED4245" },
  { label: "Fuchsia",         hex: "#EB459E" },
  { label: "White",           hex: "#FFFFFF" },
  { label: "Dark Gray",       hex: "#2B2D31" },
];

function hexToInt(hex: string): number {
  return parseInt(hex.replace("#", ""), 16);
}

function loadWebhooks(): SavedWebhook[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch { return []; }
}
function saveWebhooks(hooks: SavedWebhook[]) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(hooks));
}

function newField(): EmbedField {
  return { id: crypto.randomUUID(), name: "", value: "", inline: false };
}

const inputCls =
  "w-full h-10 px-3 rounded-md bg-muted border border-transparent text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition";
const labelCls =
  "block text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2";

export default function WebhookSender() {
  const [webhooks, setWebhooks] = useState<SavedWebhook[]>(loadWebhooks);
  const [selectedId, setSelectedId] = useState<string>("");
  const [username, setUsername] = useState("");
  const [avatarUrl, setAvatarUrl] = useState("");
  const [avatarErr, setAvatarErr] = useState(false);
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);

  const [addOpen, setAddOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [newUrl, setNewUrl] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null);

  const [embedEnabled, setEmbedEnabled] = useState(false);
  const [embedOpen, setEmbedOpen] = useState(true);
  const [embedTitle, setEmbedTitle] = useState("");
  const [embedDescription, setEmbedDescription] = useState("");
  const [embedColor, setEmbedColor] = useState("#5865F2");
  const [embedColorHex, setEmbedColorHex] = useState("#5865F2");
  const [embedUrl, setEmbedUrl] = useState("");
  const [embedAuthorName, setEmbedAuthorName] = useState("");
  const [embedAuthorIcon, setEmbedAuthorIcon] = useState("");
  const [embedThumbnail, setEmbedThumbnail] = useState("");
  const [embedImage, setEmbedImage] = useState("");
  const [embedFooter, setEmbedFooter] = useState("");
  const [embedFields, setEmbedFields] = useState<EmbedField[]>([]);

  useEffect(() => {
    saveWebhooks(webhooks);
    if (selectedId && !webhooks.find((w) => w.id === selectedId)) {
      setSelectedId(webhooks[0]?.id ?? "");
    }
  }, [webhooks]);

  const selectedWebhook = webhooks.find((w) => w.id === selectedId);

  const handleAddWebhook = () => {
    const trimName = newName.trim();
    const trimUrl = newUrl.trim();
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

  const addField = () => {
    if (embedFields.length >= 25) { toast.error("Discord allows max 25 embed fields."); return; }
    setEmbedFields((prev) => [...prev, newField()]);
  };

  const updateField = (id: string, key: keyof EmbedField, val: string | boolean) => {
    setEmbedFields((prev) => prev.map((f) => f.id === id ? { ...f, [key]: val } : f));
  };

  const removeField = (id: string) => {
    setEmbedFields((prev) => prev.filter((f) => f.id !== id));
  };

  const handleColorHexInput = (val: string) => {
    setEmbedColorHex(val);
    if (/^#[0-9A-Fa-f]{6}$/.test(val)) setEmbedColor(val);
  };

  const handleSend = async () => {
    if (!selectedWebhook) { toast.error("Select a webhook first."); return; }
    const hasMessage = message.trim().length > 0;
    const hasEmbed = embedEnabled && (embedTitle.trim() || embedDescription.trim() || embedFields.length > 0);
    if (!hasMessage && !hasEmbed) {
      toast.error("Add a message or enable an embed with content.");
      return;
    }
    if (message.length > 2000) { toast.error("Message exceeds 2000 characters."); return; }

    setSending(true);
    try {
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
          embed.author = {
            name: embedAuthorName.trim(),
            ...(embedAuthorIcon.trim() ? { icon_url: embedAuthorIcon.trim() } : {}),
          };
        }
        if (embedThumbnail.trim()) embed.thumbnail = { url: embedThumbnail.trim() };
        if (embedImage.trim()) embed.image = { url: embedImage.trim() };
        if (embedFooter.trim()) embed.footer = { text: embedFooter.trim() };
        embed.timestamp = new Date().toISOString();

        const validFields = embedFields.filter((f) => f.name.trim() && f.value.trim());
        if (validFields.length > 0) {
          embed.fields = validFields.map((f) => ({
            name: f.name.trim(),
            value: f.value.trim(),
            inline: f.inline,
          }));
        }
        payload.embeds = [embed];
      }

      const res = await fetch(selectedWebhook.url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (res.ok || res.status === 204) {
        toast.success("Message sent to Discord!");
        setMessage("");
      } else {
        const body = await res.json().catch(() => ({}));
        toast.error(`Discord error ${res.status}: ${body.message ?? res.statusText}`);
      }
    } catch {
      toast.error("Network error — could not reach Discord.");
    } finally {
      setSending(false);
    }
  };

  const canSend =
    !!selectedWebhook &&
    !sending &&
    (message.trim().length > 0 || (embedEnabled && (embedTitle.trim() || embedDescription.trim() || embedFields.length > 0))) &&
    message.length <= 2000;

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
        {/* ── Main card ── */}
        <div className="bg-card border border-border rounded-2xl shadow-lg overflow-hidden">
          {/* Webhook selector */}
          <div className="px-5 pt-5 pb-4 border-b border-border">
            <label className={labelCls}>Webhook</label>
            <div className="flex gap-2">
              <Select value={selectedId} onValueChange={setSelectedId}>
                <SelectTrigger className="flex-1 bg-muted border-0 h-10 text-sm focus:ring-primary">
                  <SelectValue placeholder="Select a webhook…" />
                </SelectTrigger>
                <SelectContent>
                  {webhooks.length === 0 && (
                    <div className="px-3 py-4 text-center text-sm text-muted-foreground">No webhooks saved yet</div>
                  )}
                  {webhooks.map((w) => (
                    <SelectItem key={w.id} value={w.id}>{w.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <button onClick={() => setAddOpen(true)}
                className="flex items-center gap-1.5 px-3 h-10 rounded-md bg-primary text-primary-foreground text-sm font-medium hover:opacity-90 transition-opacity">
                <Plus className="w-4 h-4" /> Add
              </button>
              {selectedWebhook && (
                <button onClick={() => setDeleteTarget(selectedId)}
                  className="w-10 h-10 flex items-center justify-center rounded-md text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors">
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>
            {selectedWebhook && (
              <p className="mt-2 text-xs text-muted-foreground font-mono truncate">{selectedWebhook.url}</p>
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
                onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) handleSend(); }} />
              <div className="flex justify-between mt-1">
                <span className={`text-xs ${message.length > 2000 ? "text-destructive" : "text-muted-foreground/50"}`}>
                  {message.length} / 2000
                </span>
                <span className="text-xs text-muted-foreground/50">Ctrl+Enter to send</span>
              </div>
            </div>
          </div>

          {/* Send */}
          <div className="px-5 pb-5">
            <button onClick={handleSend} disabled={!canSend}
              className="w-full h-11 flex items-center justify-center gap-2 rounded-md bg-primary text-primary-foreground font-semibold text-sm hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed transition-all">
              {sending ? (
                <><span className="w-4 h-4 border-2 border-primary-foreground/40 border-t-primary-foreground rounded-full animate-spin" /> Sending…</>
              ) : (
                <><Send className="w-4 h-4" /> Send to Discord</>
              )}
            </button>
          </div>
        </div>

        {/* ── Embed card ── */}
        <div className="bg-card border border-border rounded-2xl shadow-lg overflow-hidden">
          {/* Embed header / toggle */}
          <button
            onClick={() => {
              if (!embedEnabled) { setEmbedEnabled(true); setEmbedOpen(true); }
              else setEmbedOpen((o) => !o);
            }}
            className="w-full flex items-center justify-between px-5 py-4 hover:bg-muted/40 transition-colors"
          >
            <div className="flex items-center gap-2.5">
              <div className={`w-8 h-8 rounded-lg flex items-center justify-center transition-colors ${embedEnabled ? "bg-primary/20" : "bg-muted"}`}>
                <LayoutTemplate className={`w-4 h-4 ${embedEnabled ? "text-primary" : "text-muted-foreground"}`} />
              </div>
              <div className="text-left">
                <p className="text-sm font-semibold text-foreground">Embed</p>
                <p className="text-xs text-muted-foreground">
                  {embedEnabled ? "Rich embed attached" : "Click to add a rich embed"}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              {embedEnabled && (
                <button
                  onClick={(e) => { e.stopPropagation(); setEmbedEnabled(false); setEmbedOpen(false); }}
                  className="text-xs text-muted-foreground hover:text-destructive px-2 py-1 rounded hover:bg-destructive/10 transition-colors"
                >
                  Remove
                </button>
              )}
              {embedEnabled && (
                embedOpen
                  ? <ChevronUp className="w-4 h-4 text-muted-foreground" />
                  : <ChevronDown className="w-4 h-4 text-muted-foreground" />
              )}
            </div>
          </button>

          {embedEnabled && embedOpen && (
            <div className="border-t border-border">
              {/* Color bar preview */}
              <div className="h-1 w-full" style={{ backgroundColor: embedColor }} />

              <div className="px-5 py-5 space-y-4">
                {/* Color */}
                <div>
                  <label className={labelCls}>Embed Color</label>
                  <div className="flex flex-wrap gap-2 mb-2">
                    {PRESET_COLORS.map((c) => (
                      <button key={c.hex} title={c.label} onClick={() => { setEmbedColor(c.hex); setEmbedColorHex(c.hex); }}
                        className="w-7 h-7 rounded-full border-2 transition-transform hover:scale-110"
                        style={{
                          backgroundColor: c.hex,
                          borderColor: embedColor === c.hex ? "hsl(var(--foreground))" : "transparent",
                        }} />
                    ))}
                    {/* Custom color swatch */}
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
                    <input type="text" value={embedColorHex}
                      onChange={(e) => handleColorHexInput(e.target.value)}
                      placeholder="#5865F2"
                      className="w-32 h-8 px-2 rounded-md bg-muted border border-transparent text-sm font-mono text-foreground focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition" />
                  </div>
                </div>

                {/* Author */}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className={labelCls}>Author Name</label>
                    <input type="text" value={embedAuthorName} onChange={(e) => setEmbedAuthorName(e.target.value)}
                      placeholder="Author" className={inputCls} />
                  </div>
                  <div>
                    <label className={labelCls}>Author Icon URL</label>
                    <input type="url" value={embedAuthorIcon} onChange={(e) => setEmbedAuthorIcon(e.target.value)}
                      placeholder="https://…" className={inputCls} />
                  </div>
                </div>

                {/* Title */}
                <div>
                  <label className={labelCls}>Title</label>
                  <input type="text" value={embedTitle} onChange={(e) => setEmbedTitle(e.target.value)}
                    placeholder="Embed title" className={inputCls} />
                </div>

                {/* Title URL */}
                <div>
                  <label className={labelCls}>Title URL <span className="normal-case font-normal text-muted-foreground/60">(optional link)</span></label>
                  <input type="url" value={embedUrl} onChange={(e) => setEmbedUrl(e.target.value)}
                    placeholder="https://…" className={inputCls} />
                </div>

                {/* Description */}
                <div>
                  <label className={labelCls}>Description</label>
                  <textarea value={embedDescription} onChange={(e) => setEmbedDescription(e.target.value)}
                    placeholder="Embed body text… supports **markdown**"
                    rows={3}
                    className="w-full px-3 py-2.5 rounded-md bg-muted border border-transparent text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary resize-y transition scrollbar-thin" />
                </div>

                {/* Thumbnail & Image */}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className={labelCls}>Thumbnail URL</label>
                    <input type="url" value={embedThumbnail} onChange={(e) => setEmbedThumbnail(e.target.value)}
                      placeholder="https://… (small, top-right)" className={inputCls} />
                  </div>
                  <div>
                    <label className={labelCls}>Image URL</label>
                    <input type="url" value={embedImage} onChange={(e) => setEmbedImage(e.target.value)}
                      placeholder="https://… (large, bottom)" className={inputCls} />
                  </div>
                </div>

                {/* Fields */}
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <label className={`${labelCls} mb-0`}>Fields <span className="normal-case font-normal text-muted-foreground/60">({embedFields.length}/25)</span></label>
                    <button onClick={addField}
                      className="flex items-center gap-1 text-xs text-primary hover:underline">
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
                          <input type="text" value={field.name}
                            onChange={(e) => updateField(field.id, "name", e.target.value)}
                            placeholder={`Field ${idx + 1} name`}
                            className="w-full h-8 px-2.5 rounded bg-muted border border-transparent text-sm text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition" />
                          <textarea value={field.value}
                            onChange={(e) => updateField(field.id, "value", e.target.value)}
                            placeholder="Field value"
                            rows={2}
                            className="w-full px-2.5 py-1.5 rounded bg-muted border border-transparent text-sm text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary resize-none transition" />
                          <label className="flex items-center gap-2 cursor-pointer select-none">
                            <input type="checkbox" checked={field.inline}
                              onChange={(e) => updateField(field.id, "inline", e.target.checked)}
                              className="w-3.5 h-3.5 accent-primary rounded" />
                            <span className="text-xs text-muted-foreground">Inline</span>
                          </label>
                        </div>
                        <button onClick={() => removeField(field.id)}
                          className="mt-1 text-muted-foreground/50 hover:text-destructive transition-colors">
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
                      {embedAuthorName && (
                        <p className="text-xs text-[#b5bac1] mb-1 font-medium">{embedAuthorName}</p>
                      )}
                      {embedTitle ? (
                        <p className="text-sm font-semibold text-[#00a8fc] truncate">{embedTitle}</p>
                      ) : (
                        <p className="text-sm text-[#4e5058] italic">Embed title</p>
                      )}
                      {embedDescription ? (
                        <p className="text-xs text-[#dbdee1] mt-1 line-clamp-2">{embedDescription}</p>
                      ) : (
                        <p className="text-xs text-[#4e5058] mt-1 italic">Description…</p>
                      )}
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
                      {embedFooter && (
                        <p className="text-[10px] text-[#4e5058] mt-2">{embedFooter}</p>
                      )}
                    </div>
                    {embedThumbnail && (
                      <img src={embedThumbnail} alt="thumbnail"
                        className="w-16 h-16 rounded object-cover shrink-0"
                        onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }} />
                    )}
                  </div>
                  {embedImage && (
                    <img src={embedImage} alt="embed image"
                      className="w-full max-h-32 object-cover"
                      onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }} />
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Add Webhook Dialog */}
      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent className="sm:max-w-md bg-card border-border">
          <DialogHeader>
            <DialogTitle className="text-foreground">Add Webhook</DialogTitle>
          </DialogHeader>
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

      {/* Delete Confirm Dialog */}
      <Dialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <DialogContent className="sm:max-w-sm bg-card border-border">
          <DialogHeader>
            <DialogTitle className="text-foreground">Remove Webhook</DialogTitle>
          </DialogHeader>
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
