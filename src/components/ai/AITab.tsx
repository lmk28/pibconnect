import ChatSidebar from "./ChatSidebar";
import ChatPanel from "./ChatPanel";
import ChatInput from "./ChatInput";
import { useAIStore } from "../../stores/aiStore";

export default function AITab() {
  const { error, clearError } = useAIStore();

  return (
    <div className="flex h-full bg-[#0a0a0a]">
      <ChatSidebar />

      <div className="flex-1 flex flex-col min-w-0">
        {error && (
          <div className="flex items-center gap-2 px-4 py-2 bg-red-500/10 border-b border-red-500/20 text-red-400 text-xs">
            <span className="flex-1">{error}</span>
            <button onClick={clearError} className="hover:text-red-300">
              Dismiss
            </button>
          </div>
        )}

        <ChatPanel />
        <ChatInput />
      </div>
    </div>
  );
}
