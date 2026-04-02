import Editor from "@monaco-editor/react";
import { useProgramStore } from "../../stores/programStore";

interface PythonEditorProps {
  code?: string;
  onChange?: (code: string) => void;
}

export function PythonEditor({ code, onChange }: PythonEditorProps) {
  const {
    pythonCode,
    setPythonCode,
  } = useProgramStore();

  const displayCode = code ?? pythonCode;

  const handleChange = (value: string | undefined) => {
    const newCode = value || "";
    setPythonCode(newCode);
    onChange?.(newCode);
  };

  return (
    <div className="flex flex-col h-full bg-[#111118]">
      {/* Main content */}
      <div className="flex-1 flex min-h-0">
        {/* Monaco editor */}
        <div className="flex-1 min-w-0">
          <Editor
            height="100%"
            language="python"
            theme="vs-dark"
            value={displayCode}
            onChange={handleChange}
            options={{
              fontSize: 13,
              fontFamily: "'JetBrains Mono', 'Fira Code', monospace",
              minimap: { enabled: false },
              lineNumbers: "on",
              roundedSelection: true,
              scrollBeyondLastLine: false,
              padding: { top: 12 },
              renderLineHighlight: "line",
              cursorBlinking: "smooth",
              smoothScrolling: true,
              tabSize: 4,
              automaticLayout: true,
            }}
            beforeMount={(monaco) => {
              monaco.editor.defineTheme("pib-dark", {
                base: "vs-dark",
                inherit: true,
                rules: [],
                colors: {
                  "editor.background": "#111118",
                  "editor.foreground": "#ffffffcc",
                  "editor.lineHighlightBackground": "#ffffff06",
                  "editorCursor.foreground": "#4a9eff",
                  "editor.selectionBackground": "#4a9eff33",
                  "editorLineNumber.foreground": "#ffffff25",
                  "editorLineNumber.activeForeground": "#ffffff50",
                  "editorWidget.background": "#1a1a24",
                  "editorWidget.border": "#ffffff10",
                  "input.background": "#ffffff08",
                  "input.border": "#ffffff10",
                  "scrollbarSlider.background": "#ffffff10",
                  "scrollbarSlider.hoverBackground": "#ffffff20",
                },
              });
            }}
            onMount={(_editor, monaco) => {
              monaco.editor.setTheme("pib-dark");
            }}
          />
        </div>
      </div>
    </div>
  );
}
