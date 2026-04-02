import { create } from "zustand";
import {
  chatApi,
  personalityApi,
  assistantModelApi,
  type Chat,
  type ChatMessage,
  type Personality,
  type AssistantModel,
} from "../lib/pibApi";
import { rosBridgeClient, ROS_TOPICS, ROS_SERVICES } from "../lib/rosApi";
import { parseRobotCommands, executeRobotCommands, getRobotControlSystemPrompt } from "../lib/aiRobotControl";

// ============== Types ==============

export const TRYB_URL_PREFIX = "https://platform.tryb.ai";
export const TRYB_CHAT_URL = `${TRYB_URL_PREFIX}/bff/tt/be/pub/api/voice-assistant/text`;

export type ModelEndpoint =
  | { type: "tryb"; apiKey: string; modelName?: string }
  | { type: "pib-backend" }
  | { type: "custom"; url: string; apiKey?: string; modelName?: string };

const STORAGE_KEYS = {
  MODEL_ENDPOINT: "pib_ai_model_endpoint",
  PERSONALITY_ID: "pib_ai_personality_id",
  VISION_ENABLED: "pib_ai_vision_enabled",
} as const;

type UnknownRecord = Record<string, unknown>;

// ============== Helpers ==============

function isModelEndpoint(value: unknown): value is ModelEndpoint {
  const data = asRecord(value);
  if (!data) return false;

  if (data.type === "pib-backend") return true;

  if (data.type === "tryb") {
    return typeof data.apiKey === "string";
  }

  if (data.type === "custom") {
    return typeof data.url === "string";
  }

  return false;
}

function isLikelyTrybTransportError(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  const msg = error.message.toLowerCase();
  return (
    msg.includes("load failed") ||
    msg.includes("failed to fetch") ||
    msg.includes("networkerror") ||
    msg.includes("network request failed")
  );
}

function loadModelEndpoint(): ModelEndpoint {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.MODEL_ENDPOINT);
    if (raw) {
      const parsed: unknown = JSON.parse(raw);
      if (isModelEndpoint(parsed)) return parsed;
    }
  } catch {}

  // Default to pib-backend to avoid cross-origin issues from desktop webviews.
  return { type: "pib-backend" };
}

function saveModelEndpoint(endpoint: ModelEndpoint) {
  localStorage.setItem(STORAGE_KEYS.MODEL_ENDPOINT, JSON.stringify(endpoint));
}

function loadVisionEnabled(): boolean {
  return localStorage.getItem(STORAGE_KEYS.VISION_ENABLED) === "true";
}

function asRecord(value: unknown): UnknownRecord | null {
  if (!value || typeof value !== "object") return null;
  return value as UnknownRecord;
}

function pickArray(payload: unknown, ...keys: string[]): unknown[] {
  const data = asRecord(payload);
  if (!data) return [];
  for (const key of keys) {
    const candidate = data[key];
    if (Array.isArray(candidate)) return candidate;
  }
  return [];
}

function toStringValue(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

function toNumberValue(value: unknown, fallback = 0): number {
  const num = typeof value === "number" ? value : Number(value);
  return Number.isFinite(num) ? num : fallback;
}

function normalizeChat(value: unknown): Chat | null {
  const raw = asRecord(value);
  if (!raw) return null;

  const chatId = toStringValue(raw.chatId || raw.chat_id);
  if (!chatId) return null;

  return {
    chatId,
    topic: toStringValue(raw.topic, "New Chat"),
    personalityId: toStringValue(raw.personalityId || raw.personality_id),
  };
}

function normalizeChats(payload: unknown): Chat[] {
  return pickArray(payload, "chats", "voiceAssistantChats")
    .map(normalizeChat)
    .filter((chat): chat is Chat => chat !== null);
}

function normalizeMessage(value: unknown): ChatMessage | null {
  const raw = asRecord(value);
  if (!raw) return null;

  const messageId = toStringValue(raw.messageId || raw.message_id);
  if (!messageId) return null;

  return {
    messageId,
    timestamp: toStringValue(raw.timestamp, new Date().toISOString()),
    isUser: Boolean(raw.isUser ?? raw.is_user),
    content: toStringValue(raw.content),
  };
}

function normalizeMessages(payload: unknown): ChatMessage[] {
  const data = asRecord(payload);
  if (!data) return [];

  const list = Array.isArray(data.messages)
    ? data.messages
    : Array.isArray(data.chatMessages)
      ? data.chatMessages
      : [];

  return list
    .map(normalizeMessage)
    .filter((message): message is ChatMessage => message !== null);
}

function normalizePersonality(value: unknown): Personality | null {
  const raw = asRecord(value);
  if (!raw) return null;

  const id = toStringValue(raw.id || raw.personalityId || raw.personality_id);
  if (!id) return null;

  return {
    id,
    name: typeof raw.name === "string" ? raw.name : undefined,
    gender: toStringValue(raw.gender, "Unknown"),
    language: toStringValue(raw.language, "German"),
    pauseThreshold: toNumberValue(
      raw.pauseThreshold ?? raw.pause_threshold,
      1
    ),
    messageHistory: toNumberValue(
      raw.messageHistory ?? raw.message_history,
      10
    ),
    description:
      typeof raw.description === "string" ? raw.description : undefined,
    assistantModelId: toNumberValue(
      raw.assistantModelId ?? raw.assistant_model_id,
      0
    ),
  };
}

function normalizePersonalities(payload: unknown): Personality[] {
  return pickArray(payload, "personalities", "voiceAssistantPersonalities")
    .map(normalizePersonality)
    .filter((personality): personality is Personality => personality !== null);
}

function normalizeModel(value: unknown): AssistantModel | null {
  const raw = asRecord(value);
  if (!raw) return null;

  const id = toNumberValue(raw.id, NaN);
  if (!Number.isFinite(id)) return null;

  return {
    id,
    apiName: toStringValue(raw.apiName || raw.api_name),
    visualName: toStringValue(raw.visualName || raw.visual_name),
    hasImageSupport: Boolean(raw.hasImageSupport ?? raw.has_image_support),
  };
}

function normalizeModels(payload: unknown): AssistantModel[] {
  return pickArray(payload, "models", "assistantModels")
    .map(normalizeModel)
    .filter((model): model is AssistantModel => model !== null);
}

// ============== Store ==============

interface AIState {
  chats: Chat[];
  activeChatId: string | null;
  messages: ChatMessage[];
  personalities: Personality[];
  activePersonalityId: string | null;
  models: AssistantModel[];
  selectedModelId: number | null;
  modelEndpoint: ModelEndpoint;
  isThinking: boolean;
  isListening: boolean;
  isSpeaking: boolean;
  visionEnabled: boolean;
  robotControlEnabled: boolean;
  sttText: string;
  error: string | null;

  // Internal
  _sttSubId: string | null;
  _listeningSubId: string | null;
  _chatMsgSubId: string | null;

  fetchChats: () => Promise<void>;
  createChat: (topic: string) => Promise<void>;
  deleteChat: (chatId: string) => Promise<void>;
  selectChat: (chatId: string) => Promise<void>;
  fetchMessages: (chatId: string) => Promise<void>;
  sendMessage: (content: string, imageBase64?: string) => Promise<void>;
  fetchPersonalities: () => Promise<void>;
  setActivePersonality: (id: string) => void;
  fetchModels: () => Promise<void>;
  setSelectedModel: (id: number) => void;
  setModelEndpoint: (endpoint: ModelEndpoint) => void;
  updatePersonality: (id: string, updates: Partial<Personality>) => Promise<void>;
  toggleListening: () => void;
  toggleVision: () => void;
  toggleRobotControl: () => void;
  clearSttText: () => void;
  clearError: () => void;
}

export const useAIStore = create<AIState>((set, get) => ({
  chats: [],
  activeChatId: null,
  messages: [],
  personalities: [],
  activePersonalityId: localStorage.getItem(STORAGE_KEYS.PERSONALITY_ID),
  models: [],
  selectedModelId: null,
  modelEndpoint: loadModelEndpoint(),
  isThinking: false,
  isListening: false,
  isSpeaking: false,
  visionEnabled: loadVisionEnabled(),
  robotControlEnabled: localStorage.getItem("pib_ai_robot_control") === "true",
  sttText: "",
  error: null,
  _sttSubId: null,
  _listeningSubId: null,
  _chatMsgSubId: null,

  fetchChats: async () => {
    const result = await chatApi.getAllChats();
    if (result.success && result.data) {
      set({ chats: normalizeChats(result.data), error: null });
    } else {
      set({ error: result.error || "Failed to fetch chats" });
    }
  },

  createChat: async (topic: string) => {
    const personalityId =
      get().activePersonalityId || get().personalities[0]?.id || "default";
    const result = await chatApi.createChat({ topic, personalityId });
    if (result.success && result.data) {
      const createdChat = normalizeChat(result.data);
      if (!createdChat) {
        set({ error: "Failed to parse created chat" });
        return;
      }
      set({ chats: [...get().chats, createdChat], error: null });
      await get().selectChat(createdChat.chatId);
    } else {
      // If backend not available, create a local-only chat
      const localChat: Chat = {
        chatId: crypto.randomUUID(),
        topic,
        personalityId,
      };
      set({ chats: [...get().chats, localChat] });
      set({ activeChatId: localChat.chatId, messages: [] });
    }
  },

  deleteChat: async (chatId: string) => {
    const result = await chatApi.deleteChat(chatId);
    if (result.success) {
      const chats = get().chats.filter((c) => c.chatId !== chatId);
      set({ chats });
      if (get().activeChatId === chatId) {
        set({ activeChatId: null, messages: [] });
      }
    } else {
      set({ error: result.error || "Failed to delete chat" });
    }
  },

  selectChat: async (chatId: string) => {
    set({ activeChatId: chatId, messages: [], error: null });
    await get().fetchMessages(chatId);
  },

  fetchMessages: async (chatId: string) => {
    const result = await chatApi.getMessages(chatId);
    if (result.success && result.data) {
      set({ messages: normalizeMessages(result.data), error: null });
    } else {
      set({ error: result.error || "Failed to fetch messages" });
    }
  },

  sendMessage: async (content: string, imageBase64?: string) => {
    const { activeChatId, modelEndpoint } = get();
    if (!activeChatId) {
      set({ error: "No active chat" });
      return;
    }

    set({ isThinking: true, error: null });

    const sendViaPibBackend = async (
      options: {
        optimisticMessageId?: string;
        fallbackPrefix?: string;
      } = {}
    ): Promise<boolean> => {
      if (options.optimisticMessageId) {
        set({
          messages: get().messages.filter(
            (m) => m.messageId !== options.optimisticMessageId
          ),
        });
      }

      // 1. Store user message via REST API (persistence)
      const msgPayload: { isUser: boolean; content: string } = {
        isUser: true,
        content,
      };

      const sendResult = await chatApi.createMessage(activeChatId, msgPayload);
      if (!sendResult.success) {
        const baseError = sendResult.error || "Failed to send message";
        const prefixedError = options.fallbackPrefix
          ? `${options.fallbackPrefix} ${baseError}`
          : baseError;
        set({ isThinking: false, error: prefixedError });
        return false;
      }

      // Add user message from backend response
      if (sendResult.data) {
        const userMessage = normalizeMessage(sendResult.data);
        if (userMessage) {
          set({ messages: [...get().messages, userMessage] });
        }
      }

      // 2. Subscribe to chat_messages ROS topic for real-time AI response
      let gotResponse = false;
      let chatMsgSubId: string | null = null;

      chatMsgSubId = rosBridgeClient.subscribe(
        ROS_TOPICS.CHAT_MESSAGES,
        "datatypes/ChatMessage",
        (msg: unknown) => {
          const m = msg as {
            chat_id?: string;
            content?: string;
            is_user?: boolean;
            message_id?: string;
            timestamp?: string;
          };
          // Only handle AI responses for our active chat
          if (m?.chat_id !== activeChatId || m?.is_user) return;
          if (!m?.content) return;

          gotResponse = true;
          const aiMsg: ChatMessage = {
            messageId: m.message_id || crypto.randomUUID(),
            timestamp: m.timestamp || new Date().toISOString(),
            isUser: false,
            content: m.content,
          };

          // Update or append the AI message (it may stream updates)
          const messages = get().messages;
          const existingIdx = messages.findIndex(
            (msg) => msg.messageId === aiMsg.messageId
          );
          if (existingIdx >= 0) {
            const updated = [...messages];
            updated[existingIdx] = aiMsg;
            set({ messages: updated });
          } else {
            set({ messages: [...messages, aiMsg] });
          }
        }
      );

      // 3. Trigger voice assistant to process via ROS send_chat_message service
      try {
        await rosBridgeClient.callService(
          ROS_SERVICES.SEND_CHAT_MESSAGE,
          "datatypes/srv/SendChatMessage",
          { chat_id: activeChatId, content }
        );
      } catch {
        // Service call failed, fall back to polling
        console.warn("[AI] send_chat_message ROS service failed, falling back to polling");
      }

      // 4. Wait for response via ROS topic, with polling fallback
      const startTime = Date.now();
      const currentMsgCount = get().messages.length;

      while (Date.now() - startTime < 45000) {
        if (gotResponse) break;

        // Also poll REST API as fallback (every 2s)
        await new Promise((r) => setTimeout(r, 2000));
        const pollResult = await chatApi.getMessages(activeChatId);
        if (pollResult.success && pollResult.data) {
          const newMessages = normalizeMessages(pollResult.data);
          if (newMessages.length > currentMsgCount) {
            set({ messages: newMessages, isThinking: false, error: null });
            if (chatMsgSubId) rosBridgeClient.unsubscribe(chatMsgSubId);
            return true;
          }
        }
      }

      // Cleanup subscription
      if (chatMsgSubId) rosBridgeClient.unsubscribe(chatMsgSubId);

      if (gotResponse) {
        set({ isThinking: false, error: null });
        return true;
      }

      const timeoutError = options.fallbackPrefix
        ? `${options.fallbackPrefix} AI response timed out`
        : "AI response timed out. Make sure the voice assistant is running on the robot.";
      set({ isThinking: false, error: timeoutError });
      return false;
    };

    if (modelEndpoint.type === "tryb") {
      // Send directly to TRYB public API
      if (!modelEndpoint.apiKey) {
        set({ isThinking: false, error: "TRYB API key not set. Go to Settings → AI to add your key." });
        return;
      }

      // Add user message locally
      const userMsg: ChatMessage = {
        messageId: crypto.randomUUID(),
        timestamp: new Date().toISOString(),
        isUser: true,
        content,
      };
      set({ messages: [...get().messages, userMsg] });

      try {
        // Build message history from current messages
        const messageHistory = get().messages.map((m) => ({
          content: m.content,
          isUser: m.isUser,
        }));

        // Get personality description if available
        const personality = get().personalities.find((p) => p.id === get().activePersonalityId);
        const description = personality?.description || "You are a helpful robot assistant.";
        const model = modelEndpoint.modelName || "gpt-3.5-turbo";

        const body: Record<string, unknown> = {
          data: content,
          messageHistory,
          personality: { description, model },
        };
        if (imageBase64) {
          body.imageBase64 = imageBase64;
        }

        const response = await fetch(TRYB_CHAT_URL, {
          method: "POST",
          headers: {
            "Accept": "text/event-stream",
            "Content-Type": "application/json",
            "Authorization": `Bearer ${modelEndpoint.apiKey}`,
          },
          body: JSON.stringify(body),
        });

        if (!response.ok) {
          const statusError =
            response.status === 401 || response.status === 403
              ? "TRYB API authentication failed. Check your API key in Settings → AI."
              : `TRYB API error: ${response.status} ${response.statusText}`;
          set({
            isThinking: false,
            error: statusError,
          });
          return;
        }

        // Read SSE stream
        let fullResponse = "";
        const reader = response.body?.getReader();
        const decoder = new TextDecoder();

        if (reader) {
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            const chunk = decoder.decode(value, { stream: true });
            // Parse SSE lines: "data: ..." format
            const lines = chunk.split("\n");
            for (const line of lines) {
              if (line.startsWith("data:")) {
                try {
                  // TRYB format: data: ...json string at position 21, ending before last char
                  const dataStr = line.slice(5).trim();
                  if (dataStr) {
                    // Try to parse as JSON first, fall back to raw text
                    try {
                      const parsed = JSON.parse(dataStr);
                      fullResponse += typeof parsed === "string" ? parsed : (parsed.content || parsed.text || JSON.stringify(parsed));
                    } catch {
                      fullResponse += dataStr;
                    }
                  }
                } catch {
                  // Skip malformed lines
                }
              }
            }
          }
        }

        const aiMsg: ChatMessage = {
          messageId: crypto.randomUUID(),
          timestamp: new Date().toISOString(),
          isUser: false,
          content: fullResponse || "(No response)",
        };
        set({ messages: [...get().messages, aiMsg], isThinking: false, error: null });
      } catch (err) {
        if (isLikelyTrybTransportError(err)) {
          const fallbackEndpoint: ModelEndpoint = { type: "pib-backend" };
          set({ modelEndpoint: fallbackEndpoint });
          saveModelEndpoint(fallbackEndpoint);

          await sendViaPibBackend({
            optimisticMessageId: userMsg.messageId,
            fallbackPrefix:
              "TRYB request failed in this runtime (likely CORS/network). Switched to pib-backend automatically.",
          });
          return;
        }

        set({
          isThinking: false,
          error: `TRYB error: ${err instanceof Error ? err.message : "Unknown error"}`,
        });
      }
    } else if (modelEndpoint.type === "pib-backend") {
      await sendViaPibBackend();
    } else {
      // Custom endpoint
      try {
        const body: Record<string, unknown> = { message: content };
        if (imageBase64) body.image = imageBase64;
        if (modelEndpoint.modelName) body.model = modelEndpoint.modelName;

        const headers: Record<string, string> = {
          "Content-Type": "application/json",
        };
        if (modelEndpoint.apiKey) {
          headers["Authorization"] = `Bearer ${modelEndpoint.apiKey}`;
        }

        // Add user message locally
        const userMsg: ChatMessage = {
          messageId: crypto.randomUUID(),
          timestamp: new Date().toISOString(),
          isUser: true,
          content,
        };
        set({ messages: [...get().messages, userMsg] });

        const response = await fetch(modelEndpoint.url, {
          method: "POST",
          headers,
          body: JSON.stringify(body),
        });

        if (!response.ok) {
          set({
            isThinking: false,
            error: `Custom endpoint error: ${response.status} ${response.statusText}`,
          });
          return;
        }

        const data = await response.json();
        const aiMsg: ChatMessage = {
          messageId: crypto.randomUUID(),
          timestamp: new Date().toISOString(),
          isUser: false,
          content: data.response || data.message || data.content || JSON.stringify(data),
        };
        set({ messages: [...get().messages, aiMsg], isThinking: false, error: null });
      } catch (err) {
        set({
          isThinking: false,
          error: `Custom endpoint error: ${err instanceof Error ? err.message : "Unknown error"}`,
        });
      }
    }
  },

  fetchPersonalities: async () => {
    const result = await personalityApi.getAllPersonalities();
    if (result.success && result.data) {
      const personalities = normalizePersonalities(result.data);
      set({ personalities, error: null });
      // Auto-select first personality if none selected
      const activePersonalityId = get().activePersonalityId;
      const hasActive =
        !!activePersonalityId &&
        personalities.some((p) => p.id === activePersonalityId);
      if (!hasActive && personalities.length > 0) {
        get().setActivePersonality(personalities[0].id);
      }
    } else {
      set({ error: result.error || "Failed to fetch personalities" });
    }
  },

  setActivePersonality: (id: string) => {
    set({ activePersonalityId: id });
    localStorage.setItem(STORAGE_KEYS.PERSONALITY_ID, id);
  },

  fetchModels: async () => {
    const result = await assistantModelApi.getAllModels();
    if (result.success && result.data) {
      set({ models: normalizeModels(result.data), error: null });
    } else {
      set({ error: result.error || "Failed to fetch models" });
    }
  },

  setSelectedModel: (id: number) => set({ selectedModelId: id }),

  setModelEndpoint: (endpoint: ModelEndpoint) => {
    set({ modelEndpoint: endpoint });
    saveModelEndpoint(endpoint);
  },

  updatePersonality: async (id: string, updates: Partial<Personality>) => {
    const result = await personalityApi.updatePersonality(id, updates);
    if (result.success) {
      // Refresh personalities from backend
      await get().fetchPersonalities();
    } else {
      set({ error: result.error || "Failed to update personality" });
    }
  },

  toggleListening: () => {
    const { isListening, _sttSubId, _listeningSubId, _chatMsgSubId, activeChatId } = get();

    if (isListening) {
      // Turn OFF voice assistant
      if (_sttSubId) rosBridgeClient.unsubscribe(_sttSubId);
      if (_listeningSubId) rosBridgeClient.unsubscribe(_listeningSubId);
      if (_chatMsgSubId) rosBridgeClient.unsubscribe(_chatMsgSubId);
      set({ isListening: false, isSpeaking: false, _sttSubId: null, _listeningSubId: null, _chatMsgSubId: null });

      // Call ROS service to turn off the voice assistant
      rosBridgeClient.callService(
        ROS_SERVICES.SET_VOICE_ASSISTANT_STATE,
        "datatypes/srv/SetVoiceAssistantState",
        {
          voice_assistant_state: {
            turned_on: false,
            chat_id: activeChatId || "",
          },
        }
      ).catch(() => {
        // Fallback: also publish on topic for older backends
        rosBridgeClient.publish(
          ROS_TOPICS.VOICE_ASSISTANT_STATE,
          "datatypes/VoiceAssistantState",
          { turned_on: false, chat_id: activeChatId || "" }
        );
      });
    } else {
      if (!activeChatId) {
        set({ error: "Select or create a chat first" });
        return;
      }

      // Subscribe to chat_is_listening topic to track listening state
      const listeningSubId = rosBridgeClient.subscribe(
        ROS_TOPICS.CHAT_IS_LISTENING,
        "datatypes/ChatIsListening",
        (msg: unknown) => {
          const m = msg as { chat_id?: string; listening?: boolean };
          if (m?.chat_id === get().activeChatId) {
            set({ isListening: !!m.listening });
          }
        }
      );

      // Subscribe to chat_messages for real-time AI responses
      const chatMsgSubId = rosBridgeClient.subscribe(
        ROS_TOPICS.CHAT_MESSAGES,
        "datatypes/ChatMessage",
        (msg: unknown) => {
          const m = msg as {
            chat_id?: string;
            content?: string;
            is_user?: boolean;
            message_id?: string;
            timestamp?: string;
          };
          if (m?.chat_id !== get().activeChatId || !m?.content) return;

          const chatMsg: ChatMessage = {
            messageId: m.message_id || crypto.randomUUID(),
            timestamp: m.timestamp || new Date().toISOString(),
            isUser: !!m.is_user,
            content: m.content,
          };

          // If user message via STT, clear sttText
          if (chatMsg.isUser) {
            set({ sttText: "" });
          } else {
            set({ isSpeaking: true });
          }

          const messages = get().messages;
          const existingIdx = messages.findIndex(
            (msg) => msg.messageId === chatMsg.messageId
          );
          if (existingIdx >= 0) {
            const updated = [...messages];
            updated[existingIdx] = chatMsg;
            set({ messages: updated });
          } else {
            set({ messages: [...messages, chatMsg], isThinking: false });
          }
        }
      );

      // Subscribe to STT text for live transcription display
      const sttSubId = rosBridgeClient.subscribe(
        ROS_TOPICS.STT_TEXT,
        "std_msgs/String",
        (msg: unknown) => {
          const m = msg as { data?: string };
          if (m?.data) {
            set({ sttText: m.data });
          }
        }
      );

      set({
        isListening: true,
        _sttSubId: sttSubId,
        _listeningSubId: listeningSubId,
        _chatMsgSubId: chatMsgSubId,
      });

      // Call ROS service to turn ON the voice assistant with active chat
      rosBridgeClient.callService(
        ROS_SERVICES.SET_VOICE_ASSISTANT_STATE,
        "datatypes/srv/SetVoiceAssistantState",
        {
          voice_assistant_state: {
            turned_on: true,
            chat_id: activeChatId,
          },
        }
      ).catch(() => {
        // Fallback: publish on topic for older backends
        rosBridgeClient.publish(
          ROS_TOPICS.VOICE_ASSISTANT_STATE,
          "datatypes/VoiceAssistantState",
          { turned_on: true, chat_id: activeChatId }
        );
      });
    }
  },

  toggleVision: () => {
    const next = !get().visionEnabled;
    set({ visionEnabled: next });
    localStorage.setItem(STORAGE_KEYS.VISION_ENABLED, String(next));
  },

  toggleRobotControl: () => {
    const next = !get().robotControlEnabled;
    set({ robotControlEnabled: next });
    localStorage.setItem("pib_ai_robot_control", String(next));
  },

  clearSttText: () => set({ sttText: "" }),
  clearError: () => set({ error: null }),
}));

/**
 * Process an AI response for embedded robot commands.
 * Call this after receiving an AI message to execute any commands.
 */
export function processAIResponse(content: string): string {
  const { robotControlEnabled } = useAIStore.getState();
  if (!robotControlEnabled) return content;

  const { cleanText, commands } = parseRobotCommands(content);
  if (commands.length > 0) {
    executeRobotCommands(commands).catch(console.error);
  }
  return cleanText;
}

/** Get system prompt with robot control instructions if enabled. */
export function getAISystemPrompt(): string | undefined {
  const { robotControlEnabled } = useAIStore.getState();
  if (!robotControlEnabled) return undefined;
  return getRobotControlSystemPrompt();
}
