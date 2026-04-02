import { create } from "zustand";

interface ConnectionState {
  isConnected: boolean;
  portName: string | null;
  availablePorts: Array<{ name: string; port_type: string }>;
  isMockMode: boolean;
  error: string | null;

  setConnected: (connected: boolean, portName?: string) => void;
  setAvailablePorts: (
    ports: Array<{ name: string; port_type: string }>,
  ) => void;
  setMockMode: (mock: boolean) => void;
  setError: (error: string | null) => void;
}

export const useConnectionStore = create<ConnectionState>((set) => ({
  isConnected: false,
  portName: null,
  availablePorts: [],
  isMockMode: false,
  error: null,

  setConnected: (connected, portName) =>
    set({
      isConnected: connected,
      portName: portName ?? null,
      error: null,
    }),

  setAvailablePorts: (ports) => set({ availablePorts: ports }),

  setMockMode: (mock) => set({ isMockMode: mock }),

  setError: (error) => set({ error }),
}));
