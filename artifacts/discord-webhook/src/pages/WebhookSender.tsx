import { useState, useEffect } from "react";
import { toast } from "sonner";
import { Trash2, Plus, Send, ChevronDown, Webhook, ImageIcon, UserCircle2 } from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";

interface SavedWebhook {
  id: string;
  name: string;
  url: string;
}

const STORAGE_KEY = "discord_webhooks";

function loadWebhooks(): SavedWebhook[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function saveWebhooks(hooks: SavedWebhook[]) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(hooks));
}

export default function WebhookSender() {
  const [webhooks, setWebhooks] = useState<SavedWebhook[]>(loadWebhooks);
  const [selectedId, setSelectedId] = useState<string>("");
  const [username, setUsername] = useState("");
  const [avatarUrl, setAvatarUrl] = useState("");
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [newUrl, setNewUrl] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null);
  const [avatarPreviewError, setAvatarPreviewError] = useState(false);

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
    if (!trimName || !trimUrl) {
      toast.error("Please fill in both name and URL.");
      return;
    }
    if (!trimUrl.startsWith("https://discord.com/api/webhooks/") && !trimUrl.startsWith("https://discordapp.com/api/webhooks/")) {
      toast.error("That doesn't look like a valid Discord webhook URL.");
      return;
    }
    const newHook: SavedWebhook = {
      id: crypto.randomUUID(),
      name: trimName,
      url: trimUrl,
    };
    const updated = [...webhooks, newHook];
    setWebhooks(updated);
    setSelectedId(newHook.id);
    setNewName("");
    setNewUrl("");
    setAddOpen(false);
    toast.success(`Webhook "${trimName}" saved.`);
  };

  const handleDelete = (id: string) => {
    const hook = webhooks.find((w) => w.id === id);
    setWebhooks((prev) => prev.filter((w) => w.id !== id));
    setDeleteTarget(null);
    toast.success(`Webhook "${hook?.name}" removed.`);
  };

  const handleSend = async () => {
    if (!selectedWebhook) {
      toast.error("Select a webhook first.");
      return;
    }
    if (!message.trim()) {
      toast.error("Message cannot be empty.");
      return;
    }
    setSending(true);
    try {
      const payload: Record<string, unknown> = { content: message.trim() };
      if (username.trim()) payload.username = username.trim();
      if (avatarUrl.trim()) payload.avatar_url = avatarUrl.trim();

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
    } catch (err) {
      toast.error("Network error — could not reach Discord.");
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="min-h-screen bg-background flex flex-col items-center justify-center px-4 py-10">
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

      {/* Main card */}
      <div className="w-full max-w-lg bg-card border border-border rounded-2xl shadow-lg overflow-hidden">
        {/* Webhook selector row */}
        <div className="px-5 pt-5 pb-4 border-b border-border">
          <label className="block text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">
            Webhook
          </label>
          <div className="flex gap-2">
            <Select value={selectedId} onValueChange={setSelectedId}>
              <SelectTrigger className="flex-1 bg-muted border-0 h-10 text-sm focus:ring-primary">
                <SelectValue placeholder="Select a webhook…" />
              </SelectTrigger>
              <SelectContent>
                {webhooks.length === 0 && (
                  <div className="px-3 py-4 text-center text-sm text-muted-foreground">
                    No webhooks saved yet
                  </div>
                )}
                {webhooks.map((w) => (
                  <SelectItem key={w.id} value={w.id}>
                    {w.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <button
              onClick={() => setAddOpen(true)}
              className="flex items-center gap-1.5 px-3 h-10 rounded-md bg-primary text-primary-foreground text-sm font-medium hover:opacity-90 transition-opacity"
              title="Add webhook"
            >
              <Plus className="w-4 h-4" />
              Add
            </button>

            {selectedWebhook && (
              <button
                onClick={() => setDeleteTarget(selectedId)}
                className="w-10 h-10 flex items-center justify-center rounded-md text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors"
                title="Remove selected webhook"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
          </div>

          {selectedWebhook && (
            <p className="mt-2 text-xs text-muted-foreground font-mono truncate">
              {selectedWebhook.url}
            </p>
          )}
        </div>

        {/* Form body */}
        <div className="px-5 py-5 space-y-4">
          {/* Username */}
          <div>
            <label className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">
              <UserCircle2 className="w-3.5 h-3.5" />
              Username override
              <span className="normal-case font-normal text-muted-foreground/60">(optional)</span>
            </label>
            <input
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="e.g. AlertBot"
              className="w-full h-10 px-3 rounded-md bg-muted border border-transparent text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition"
            />
          </div>

          {/* Avatar URL */}
          <div>
            <label className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">
              <ImageIcon className="w-3.5 h-3.5" />
              Avatar URL
              <span className="normal-case font-normal text-muted-foreground/60">(optional)</span>
            </label>
            <div className="flex gap-2 items-center">
              {avatarUrl && !avatarPreviewError ? (
                <img
                  src={avatarUrl}
                  alt="avatar preview"
                  className="w-9 h-9 rounded-full object-cover border border-border shrink-0"
                  onError={() => setAvatarPreviewError(true)}
                />
              ) : (
                <div className="w-9 h-9 rounded-full bg-muted border border-border shrink-0 flex items-center justify-center">
                  <UserCircle2 className="w-5 h-5 text-muted-foreground/40" />
                </div>
              )}
              <input
                type="url"
                value={avatarUrl}
                onChange={(e) => {
                  setAvatarUrl(e.target.value);
                  setAvatarPreviewError(false);
                }}
                placeholder="https://i.imgur.com/…"
                className="flex-1 h-10 px-3 rounded-md bg-muted border border-transparent text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition"
              />
            </div>
          </div>

          {/* Message */}
          <div>
            <label className="block text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">
              Message
            </label>
            <textarea
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Write your message here…"
              rows={5}
              className="w-full px-3 py-2.5 rounded-md bg-muted border border-transparent text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary resize-y transition scrollbar-thin"
              onKeyDown={(e) => {
                if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                  handleSend();
                }
              }}
            />
            <div className="flex justify-between items-center mt-1">
              <p className="text-xs text-muted-foreground/50">
                {message.length} / 2000
              </p>
              <p className="text-xs text-muted-foreground/50">
                Ctrl+Enter to send
              </p>
            </div>
          </div>
        </div>

        {/* Footer / Send */}
        <div className="px-5 pb-5">
          <button
            onClick={handleSend}
            disabled={sending || !selectedWebhook || !message.trim() || message.length > 2000}
            className="w-full h-11 flex items-center justify-center gap-2 rounded-md bg-primary text-primary-foreground font-semibold text-sm hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed transition-all"
          >
            {sending ? (
              <>
                <span className="w-4 h-4 border-2 border-primary-foreground/40 border-t-primary-foreground rounded-full animate-spin" />
                Sending…
              </>
            ) : (
              <>
                <Send className="w-4 h-4" />
                Send to Discord
              </>
            )}
          </button>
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
              <label className="block text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">
                Name
              </label>
              <input
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="e.g. #general, Alerts"
                className="w-full h-10 px-3 rounded-md bg-muted border border-transparent text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition"
                onKeyDown={(e) => e.key === "Enter" && handleAddWebhook()}
                autoFocus
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">
                Webhook URL
              </label>
              <input
                type="url"
                value={newUrl}
                onChange={(e) => setNewUrl(e.target.value)}
                placeholder="https://discord.com/api/webhooks/…"
                className="w-full h-10 px-3 rounded-md bg-muted border border-transparent text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition font-mono"
                onKeyDown={(e) => e.key === "Enter" && handleAddWebhook()}
              />
            </div>
          </div>
          <DialogFooter className="gap-2">
            <button
              onClick={() => { setAddOpen(false); setNewName(""); setNewUrl(""); }}
              className="px-4 h-9 rounded-md text-sm text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
            >
              Cancel
            </button>
            <button
              onClick={handleAddWebhook}
              className="px-4 h-9 rounded-md bg-primary text-primary-foreground text-sm font-medium hover:opacity-90 transition-opacity"
            >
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
            <button
              onClick={() => setDeleteTarget(null)}
              className="px-4 h-9 rounded-md text-sm text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
            >
              Cancel
            </button>
            <button
              onClick={() => deleteTarget && handleDelete(deleteTarget)}
              className="px-4 h-9 rounded-md bg-destructive text-destructive-foreground text-sm font-medium hover:opacity-90 transition-opacity"
            >
              Remove
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
