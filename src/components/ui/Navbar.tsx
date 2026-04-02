import React from "react";

export interface NavbarItem<T extends string> {
  id: T;
  label: string;
  icon?: React.ReactNode;
}

interface NavbarProps<T extends string> {
  items: NavbarItem<T>[];
  activeId: T;
  onChange: (id: T) => void;
  className?: string;
  // If we want it perfectly centered and isolated in a position: absolute wrapper
  centered?: boolean;
}

export function Navbar<T extends string>({
  items,
  activeId,
  onChange,
  className = "",
  centered = false,
}: NavbarProps<T>) {
  const content = (
    <div className={`flex gap-0.5 bg-[#1a1a24]/80 backdrop-blur-xl rounded-full p-0.5 border border-white/[0.06] shadow-lg shadow-black/20 ${centered ? "pointer-events-auto" : ""} ${className}`}>
      {items.map((item) => (
        <button
          key={item.id}
          onClick={() => onChange(item.id)}
          className={`min-h-7 px-2.5 py-1 rounded-full text-[10px] font-medium transition-all duration-200 ${
            activeId === item.id
              ? "bg-white/[0.12] text-white/90 shadow-sm"
              : "text-white/35 hover:text-white/55 hover:bg-white/[0.04]"
          }`}
        >
          {item.icon && <span className="mr-1.5 inline-block align-middle">{item.icon}</span>}
          {item.label}
        </button>
      ))}
    </div>
  );

  if (centered) {
    return (
      <div className="absolute left-1/2 -translate-x-1/2 flex items-center justify-center pointer-events-none">
        {content}
      </div>
    );
  }

  return content;
}
