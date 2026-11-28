import { create } from "zustand";

import { ChatSearchResult } from "@/lib/chatResult";
import { ChatMessage, ChatQuery, ChatRefusal } from "@/types/chatQuery";

type ChatStoreInterface = {
  /** Turns so far, oldest first; empty while no chat is running. */
  history: ChatMessage[];
  /** The chat API's query from the last turn. */
  chatQuery: ChatQuery | null;
  /** The last turn's refusal: the help card or the closed-chat notice. */
  refusal: ChatRefusal | null;
  /** The language model that answered the last turn (the chat API's `model`), for the note above the chat. */
  model: string | null;
  setChat: (
    history: ChatMessage[],
    chatQuery: ChatQuery,
    refusal?: ChatRefusal | null,
    model?: string | null
  ) => void;
  /**
   * Something the search needs to tell the user, shown inline in the panel
   * rather than as a dialog — "no results" is an ordinary outcome of a search,
   * not an error worth interrupting them for.
   */
  notice: string | null;
  setNotice: (notice: string | null) => void;
  /**
   * What the last search of this chat found (CAP-c15), with the query it ran for
   * (JSON): sent with the next message only while the query is still that one.
   */
  searchResult: { result: ChatSearchResult; forQuery: string } | null;
  setSearchResult: (result: ChatSearchResult, forQuery: string) => void;
  reset: () => void;
};

const useChatStore = create<ChatStoreInterface>((set) => ({
  history: [],
  chatQuery: null,
  refusal: null,
  model: null,
  // the model stays known across turns and new searches: it is a fact about the service
  setChat: (history, chatQuery, refusal = null, model = null) =>
    set((state) => ({ history, chatQuery, refusal, notice: null, model: model ?? state.model })),
  notice: null,
  setNotice: (notice) => set({ notice }),
  searchResult: null,
  setSearchResult: (result, forQuery) => set({ searchResult: { result, forQuery } }),
  reset: () => set({ history: [], chatQuery: null, refusal: null, notice: null, searchResult: null }),
}));

export default useChatStore;
