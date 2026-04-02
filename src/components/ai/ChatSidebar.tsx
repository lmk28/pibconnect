import { useEffect, useState } from "react";
import { useAIStore } from "../../stores/aiStore";
import type { Personality } from "../../lib/pibApi";
import ModelSelector from "./ModelSelector";

function PersonalityEditor({
  personality,
  models,
  onClose,
}: {
  personality: Personality;
  models: { id: number; visualName: string; apiName: string; hasImageSupport: boolean }[];
  onClose: () => void;
}) {
  const { updatePersonality } = useAIStore();
  const [name, setName] = useState(personality.name || "");
  const [description, setDescription] = useState(personality.description || "");
  const [gender, setGender] = useState(personality.gender);
  const [language, setLanguage] = useState(personality.language);
  const [modelId, setModelId] = useState(personality.assistantModelId);
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    setSaving(true);
    await updatePersonality(personality.id, {
      name,
      description,
      gender,
      language,
      assistantModelId: modelId,
    });
    setSaving(false);
    onClose();
  };

  return (
    <div className="p-3 space-y-2 bg-white/[0.04] rounded-lg border border-white/[0.08]">
      <div className="flex items-center justify-between">
        <span className="text-[10px] font-medium text-white/50 uppercase tracking-wider">
          Edit Personality
        </span>
        <button
          onClick={onClose}
          className="text-white/30 hover:text-white/60 text-xs"
        >
          &times;
        </button>
      </div>

      <div>
        <label className="block text-[10px] text-white/40 mb-0.5">Name</label>
        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Personality name..."
          className="w-full px-2 py-1 text-xs rounded bg-white/[0.06] border border-white/[0.06] text-white/80 placeholder-white/30 outline-none"
        />
      </div>

      <div>
        <label className="block text-[10px] text-white/40 mb-0.5">
          Description / System Prompt
        </label>
        <textarea
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="You are a helpful robot assistant..."
          rows={3}
          className="w-full px-2 py-1 text-xs rounded bg-white/[0.06] border border-white/[0.06] text-white/80 placeholder-white/30 outline-none resize-none"
        />
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className="block text-[10px] text-white/40 mb-0.5">
            Gender
          </label>
          <select
            value={gender}
            onChange={(e) => setGender(e.target.value)}
            className="w-full px-2 py-1 text-xs rounded bg-white/[0.06] border border-white/[0.06] text-white/80 outline-none"
          >
            <option value="Male" className="bg-neutral-800">Male</option>
            <option value="Female" className="bg-neutral-800">Female</option>
            <option value="Unknown" className="bg-neutral-800">Unknown</option>
          </select>
        </div>
        <div>
          <label className="block text-[10px] text-white/40 mb-0.5">
            Language
          </label>
          <select
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
            className="w-full px-2 py-1 text-xs rounded bg-white/[0.06] border border-white/[0.06] text-white/80 outline-none"
          >
            <option value="German" className="bg-neutral-800">German</option>
            <option value="English" className="bg-neutral-800">English</option>
            <option value="French" className="bg-neutral-800">French</option>
            <option value="Spanish" className="bg-neutral-800">Spanish</option>
          </select>
        </div>
      </div>

      {models.length > 0 && (
        <div>
          <label className="block text-[10px] text-white/40 mb-0.5">
            AI Model
          </label>
          <select
            value={modelId}
            onChange={(e) => setModelId(Number(e.target.value))}
            className="w-full px-2 py-1 text-xs rounded bg-white/[0.06] border border-white/[0.06] text-white/80 outline-none"
          >
            {models.map((m) => (
              <option key={m.id} value={m.id} className="bg-neutral-800">
                {m.visualName || m.apiName}
              </option>
            ))}
          </select>
        </div>
      )}

      <button
        onClick={handleSave}
        disabled={saving}
        className="w-full px-2 py-1.5 text-xs rounded bg-blue-500/20 text-blue-400 hover:bg-blue-500/30 disabled:opacity-50"
      >
        {saving ? "Saving..." : "Save"}
      </button>
    </div>
  );
}

export default function ChatSidebar() {
  const {
    chats,
    activeChatId,
    personalities,
    activePersonalityId,
    models,
    fetchChats,
    fetchPersonalities,
    fetchModels,
    createChat,
    deleteChat,
    selectChat,
    setActivePersonality,
  } = useAIStore();
  const [newChatTopic, setNewChatTopic] = useState("");
  const [editingPersonalityId, setEditingPersonalityId] = useState<
    string | null
  >(null);

  useEffect(() => {
    fetchChats();
    fetchPersonalities();
    fetchModels();
  }, [fetchChats, fetchPersonalities, fetchModels]);

  const handleCreateChat = () => {
    const topic = newChatTopic.trim() || "New Chat";
    createChat(topic);
    setNewChatTopic("");
  };

  const activePersonality = personalities.find(
    (p) => p.id === activePersonalityId
  );
  const editingPersonality = editingPersonalityId
    ? personalities.find((p) => p.id === editingPersonalityId)
    : null;

  return (
    <div className="w-56 shrink-0 flex flex-col border-r border-white/[0.06] bg-white/[0.02] overflow-y-auto">
      {/* Personality selector */}
      <div className="p-3 border-b border-white/[0.06]">
        <div className="flex items-center justify-between mb-1">
          <span className="text-xs font-medium text-white/60 uppercase tracking-wider">
            Personality
          </span>
          {activePersonalityId && (
            <button
              onClick={() =>
                setEditingPersonalityId(
                  editingPersonalityId === activePersonalityId
                    ? null
                    : activePersonalityId
                )
              }
              className="text-[10px] text-white/30 hover:text-white/60"
              title="Edit personality"
            >
              <svg
                className="w-3 h-3"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z"
                />
              </svg>
            </button>
          )}
        </div>
        <select
          value={activePersonalityId || ""}
          onChange={(e) => {
            setActivePersonality(e.target.value);
            setEditingPersonalityId(null);
          }}
          className="w-full px-2 py-1 text-xs rounded bg-white/[0.06] border border-white/[0.06] text-white/80 outline-none"
        >
          <option value="" disabled>
            Select...
          </option>
          {personalities.map((p) => (
            <option key={p.id} value={p.id} className="bg-neutral-800">
              {p.name || p.description || p.id}
            </option>
          ))}
        </select>

        {/* Active personality info */}
        {activePersonality && !editingPersonality && (
          <div className="mt-1.5 text-[10px] text-white/30 space-y-0.5">
            <div className="flex gap-1">
              <span>{activePersonality.gender}</span>
              <span>&middot;</span>
              <span>{activePersonality.language}</span>
            </div>
            {activePersonality.description && (
              <p className="truncate" title={activePersonality.description}>
                {activePersonality.description}
              </p>
            )}
          </div>
        )}

        {/* Inline personality editor */}
        {editingPersonality && (
          <div className="mt-2">
            <PersonalityEditor
              personality={editingPersonality}
              models={models}
              onClose={() => setEditingPersonalityId(null)}
            />
          </div>
        )}
      </div>

      {/* New chat */}
      <div className="p-3 border-b border-white/[0.06]">
        <div className="flex gap-1">
          <input
            type="text"
            placeholder="Chat topic..."
            value={newChatTopic}
            onChange={(e) => setNewChatTopic(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && handleCreateChat()}
            className="flex-1 px-2 py-1 text-xs rounded bg-white/[0.06] border border-white/[0.06] text-white/80 placeholder-white/30 outline-none"
          />
          <button
            onClick={handleCreateChat}
            className="px-2 py-1 text-xs rounded bg-blue-500/20 text-blue-400 hover:bg-blue-500/30"
          >
            +
          </button>
        </div>
      </div>

      {/* Chat list */}
      <div className="flex-1 overflow-y-auto p-2">
        <div className="flex flex-col gap-1">
          {chats.length === 0 && (
            <span className="text-xs text-white/30 text-center py-4">
              No chats yet
            </span>
          )}
          {chats.map((chat) => (
            <div
              key={chat.chatId}
              className={`flex items-center gap-1 px-2 py-1.5 rounded-md cursor-pointer text-xs transition-colors ${
                activeChatId === chat.chatId
                  ? "bg-blue-500/20 text-blue-300"
                  : "text-white/60 hover:bg-white/[0.06]"
              }`}
              onClick={() => selectChat(chat.chatId)}
            >
              <span className="flex-1 truncate">{chat.topic}</span>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  deleteChat(chat.chatId);
                }}
                className="p-0.5 text-white/30 hover:text-red-400 shrink-0"
              >
                <svg
                  className="w-3 h-3"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={2}
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M6 18L18 6M6 6l12 12"
                  />
                </svg>
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* Model selector */}
      <div className="p-3 border-t border-white/[0.06]">
        <ModelSelector />
      </div>
    </div>
  );
}
