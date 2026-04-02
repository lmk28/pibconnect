import { useAIStore } from "../../stores/aiStore";

export default function ModelSelector() {
  const {
    modelEndpoint,
    setModelEndpoint,
    models,
    selectedModelId,
    setSelectedModel,
    personalities,
    activePersonalityId,
    updatePersonality,
  } = useAIStore();

  const endpointType = modelEndpoint.type;

  const activePersonality = personalities.find(
    (p) => p.id === activePersonalityId
  );

  // When pib-backend is selected, show the model linked to the active personality
  const effectiveModelId =
    endpointType === "pib-backend" && activePersonality
      ? activePersonality.assistantModelId
      : selectedModelId;

  const handleModelChange = (modelId: number) => {
    setSelectedModel(modelId);
    // When using pib-backend, also update the personality's model
    if (endpointType === "pib-backend" && activePersonalityId) {
      updatePersonality(activePersonalityId, { assistantModelId: modelId });
    }
  };

  return (
    <div className="flex flex-col gap-2">
      <span className="text-xs font-medium text-white/60 uppercase tracking-wider">
        AI Endpoint
      </span>

      {/* Endpoint type selector */}
      <div className="flex gap-1">
        {(["tryb", "pib-backend", "custom"] as const).map((t) => (
          <button
            key={t}
            onClick={() => {
              if (t === "tryb")
                setModelEndpoint({
                  type: "tryb",
                  apiKey:
                    endpointType === "tryb" ? modelEndpoint.apiKey : "",
                });
              else if (t === "pib-backend")
                setModelEndpoint({ type: "pib-backend" });
              else
                setModelEndpoint({
                  type: "custom",
                  url: "",
                  apiKey: "",
                  modelName: "",
                });
            }}
            className={`flex-1 px-1.5 py-1 text-[10px] rounded ${
              endpointType === t
                ? "bg-blue-500/20 text-blue-400 border border-blue-500/30"
                : "bg-white/[0.04] text-white/50 border border-white/[0.06]"
            }`}
          >
            {t === "tryb" ? "TRYB" : t === "pib-backend" ? "Backend" : "Custom"}
          </button>
        ))}
      </div>

      {/* Backend model selector - show models from the backend */}
      {endpointType === "pib-backend" && models.length > 0 && (
        <select
          value={effectiveModelId ?? ""}
          onChange={(e) => handleModelChange(Number(e.target.value))}
          className="w-full px-2 py-1 text-[11px] rounded bg-white/[0.06] border border-white/[0.06] text-white/80 outline-none"
        >
          <option value="" disabled className="bg-neutral-800">
            Select model...
          </option>
          {models.map((m) => (
            <option key={m.id} value={m.id} className="bg-neutral-800">
              {m.visualName || m.apiName}
              {m.hasImageSupport ? " (vision)" : ""}
            </option>
          ))}
        </select>
      )}

      {endpointType === "pib-backend" && models.length === 0 && (
        <p className="text-[10px] text-white/40">
          No models found. Check backend connection.
        </p>
      )}

      {/* TRYB: show key status */}
      {endpointType === "tryb" && !modelEndpoint.apiKey && (
        <p className="text-[10px] text-yellow-400/60">
          Add your TRYB API key in Settings
        </p>
      )}
    </div>
  );
}
