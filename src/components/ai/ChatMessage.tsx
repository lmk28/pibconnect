import { useEffect, useRef } from "react";
import type { ChatMessage as ChatMessageType } from "../../lib/pibApi";
import { processAIResponse } from "../../stores/aiStore";

export default function ChatMessage({ message }: { message: ChatMessageType }) {
  const processedRef = useRef(false);
  const displayContent = useRef(message.content);

  // Process AI responses for robot commands (only once per message)
  useEffect(() => {
    if (!message.isUser && !processedRef.current) {
      processedRef.current = true;
      displayContent.current = processAIResponse(message.content);
    }
  }, [message.content, message.isUser]);

  const content = message.isUser ? message.content : displayContent.current;

  return (
    <div
      className={`flex ${message.isUser ? "justify-end" : "justify-start"}`}
    >
      <div
        className={`max-w-[80%] px-3 py-2 rounded-xl text-sm ${
          message.isUser
            ? "bg-blue-600/80 text-white rounded-br-sm"
            : "bg-white/[0.08] text-white/90 rounded-bl-sm"
        }`}
      >
        <p className="whitespace-pre-wrap break-words">{content}</p>
        <span className="block text-[10px] mt-1 opacity-40">
          {new Date(message.timestamp).toLocaleTimeString([], {
            hour: "2-digit",
            minute: "2-digit",
          })}
        </span>
      </div>
    </div>
  );
}
