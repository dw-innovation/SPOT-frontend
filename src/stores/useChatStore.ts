import { create } from "zustand";

import { ChatMessage, ChatQuery, ChatRefusal } from "@/types/chatQuery";

type ChatStoreInterface = {
  /** Turns so far, oldest first; empty while no chat is running. */
  history: ChatMessage[];
  /** The chat API's query from the last turn. */
  chatQuery: ChatQuery | null;
  /** The last turn's refusal: the help card or the closed-chat notice. */
  refusal: ChatRefusal | null;
  setChat: (
    history: ChatMessage[],
    chatQuery: ChatQuery,
    refusal?: ChatRefusal | null
  ) => void;
  /**
   * Something the search needs to tell the user, shown inline in the panel
   * rather than as a dialog — "no results" is an ordinary outcome of a search,
   * not an error worth interrupting them for.
   */
  notice: string | null;
  setNotice: (notice: string | null) => void;
  reset: () => void;
};

const useChatStore = create<ChatStoreInterface>((set) => ({
  history: [],
  chatQuery: null,
  refusal: null,
  setChat: (history, chatQuery, refusal = null) =>
    set({ history, chatQuery, refusal, notice: null }),
  notice: null,
  setNotice: (notice) => set({ notice }),
  reset: () => set({ history: [], chatQuery: null, refusal: null, notice: null }),
}));

export default useChatStore;
