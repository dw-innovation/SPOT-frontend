import React, { useEffect } from "react";

import { AI_NOTE_TEXT } from "@/lib/consent";
import { trackAction } from "@/lib/utils";
import useChatStore from "@/stores/useChatStore";
import useGlobalStore from "@/stores/useGlobalStore";

/**
 * The note above the chat (safeguards P1, EU AI Act Art. 50): short and permanent, on every
 * screen, also before sign-in and while a question is open. It names the language model once the
 * chat has answered (the chat API's `model` field) and links the three draft pages. DRAFT
 * wording for the team's and the DPO's review (lib/consent.ts).
 */
export const AiNoteView = ({
  model,
  onOpen,
}: {
  model: string | null;
  onOpen: (page: string) => void;
}) => (
  <p data-testid="ai-note" lang="en" className="px-2 pb-1 text-xs text-gray-500 shrink-0">
    {AI_NOTE_TEXT.lead}
    {model && <span data-testid="ai-note-model"> Model: {model}.</span>}{" "}
    {AI_NOTE_TEXT.links.map((link, i) => (
      <React.Fragment key={link.page}>
        {i > 0 && " · "}
        <a
          href="#"
          className="underline hover:no-underline"
          onClick={(e) => {
            e.preventDefault();
            onOpen(link.page);
          }}
        >
          {link.label}
        </a>
      </React.Fragment>
    ))}
  </p>
);

const AiNote = () => {
  const model = useChatStore((state) => state.model);
  const setModel = useChatStore((state) => state.setModel);
  const setDialogData = useGlobalStore((state) => state.setDialogData);
  const toggleDialog = useGlobalStore((state) => state.toggleDialog);

  // Before the first answer the page asks for the model's name once, so the note names it from the start.
  useEffect(() => {
    if (model) return;
    let live = true;
    fetch("/api/chatModel")
      .then((response) => (response.ok ? response.json() : null))
      .then((body) => live && typeof body?.model === "string" && setModel(body.model))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [model, setModel]);

  const open = (page: string) => {
    trackAction("click", "ai-note", "page");
    setDialogData("info", page);
    toggleDialog("info", true);
  };

  return <AiNoteView model={model} onOpen={open} />;
};

export default AiNote;
